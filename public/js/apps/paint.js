// Paint: a small drawing app whose palette is the current theme's. Catppuccin Mocha uses its
// own official 26 colours, and Matrix swaps them all for greens and blacks.
// Every stroke remembers which palette slot it used, so changing the theme repaints the
// whole drawing in the new theme's colours. "save" keeps the drawing in the app's saved
// drawings (in the visitor's own browser, never uploaded or downloaded), where it can be
// opened again later.
(function () {
  "use strict";

  // The 26 Catppuccin colour names, in their usual order.
  var NAMES = ["rosewater", "flamingo", "pink", "mauve", "red", "maroon", "peach", "yellow", "green",
    "teal", "sky", "sapphire", "blue", "lavender", "text", "subtext1", "subtext0", "overlay2",
    "overlay1", "overlay0", "surface2", "surface1", "surface0", "base", "mantle", "crust"];

  var PALETTES = {
    dark: ["#f5e0dc", "#f2cdcd", "#f5c2e7", "#cba6f7", "#f38ba8", "#eba0ac", "#fab387", "#f9e2af", "#a6e3a1",
      "#94e2d5", "#89dceb", "#74c7ec", "#89b4fa", "#b4befe", "#cdd6f4", "#bac2de", "#a6adc8", "#9399b2",
      "#7f849c", "#6c7086", "#585b70", "#45475a", "#313244", "#1e1e2e", "#181825", "#11111b"],
    // Matrix: the colours become greens, from pale to phosphor bright, and the greys become
    // deeper and deeper greens down to black.
    matrix: ["#e0ffe6", "#c2ffcf", "#8cffa6", "#00ff41", "#00c832", "#1aff5c", "#9dff57", "#d0ff8a", "#39ff14",
      "#00ff9c", "#5cffb0", "#00d97e", "#00b32c", "#4dff7a", "#b8ffc8", "#7fe89a", "#5fcf7c", "#3fae5e",
      "#2f8f4a", "#217038", "#1a5a2c", "#124a1f", "#0b2a12", "#000000", "#020a04", "#010301"]
  };
  var BASE = NAMES.indexOf("base");
  var SIZES = [2, 5, 10, 20];
  var KEY = "tanos-paint";             // the drawing on the canvas right now
  var SAVED = "tanos-paintings";        // saved drawings: [{ id, at, w, h, strokes }]
  var MAX_SAVED = 24;

  var strokes = [];            // { c: palette slot, w: width, e: eraser?, p: [x, y, x, y, ...] }
  var currentId = null;        // which saved drawing is open, if any
  var saved = [];
  try {
    strokes = JSON.parse(localStorage.getItem(KEY)) || [];
    currentId = localStorage.getItem(KEY + "-id") || null;
    saved = JSON.parse(localStorage.getItem(SAVED)) || [];
  } catch (e) {}
  var color = NAMES.indexOf("mauve"), size = 1, eraser = false;
  var win = null;

  function palette() { return PALETTES[TanOS.getTheme()] || PALETTES.dark; }

  // ---------- the window ----------
  var body = document.createElement("div");
  body.className = "paint";
  body.innerHTML =
    '<div class="paint-bar">' +
      '<div class="paint-tools" role="group" aria-label="Tool">' +
        '<button type="button" class="paint-btn" data-tool="brush" aria-pressed="true">brush</button>' +
        '<button type="button" class="paint-btn" data-tool="eraser" aria-pressed="false">eraser</button>' +
      "</div>" +
      '<div class="paint-sizes" role="group" aria-label="Brush size">' +
        SIZES.map(function (s, i) {
          return '<button type="button" class="paint-size" data-size="' + i + '" aria-label="Size ' + (i + 1) + '">' +
            '<span style="width:' + Math.min(16, s + 2) + "px;height:" + Math.min(16, s + 2) + 'px"></span></button>';
        }).join("") +
      "</div>" +
      '<div class="paint-actions">' +
        '<button type="button" class="paint-btn" data-act="undo">undo</button>' +
        '<button type="button" class="paint-btn" data-act="clear">clear</button>' +
        '<button type="button" class="paint-btn" data-act="new">new</button>' +
        '<button type="button" class="paint-btn" data-act="save">save</button>' +
        '<button type="button" class="paint-btn" data-act="gallery" aria-pressed="false">saved</button>' +
      "</div>" +
    "</div>" +
    '<div class="paint-palette" role="group" aria-label="Colours"></div>' +
    '<div class="paint-stage"><canvas class="paint-canvas" aria-label="Drawing canvas"></canvas>' +
      '<div class="paint-gallery" hidden></div>' +
    "</div>";

  var canvas = body.querySelector("canvas"), ctx = canvas.getContext("2d");
  var stage = body.querySelector(".paint-stage");
  var swatches = body.querySelector(".paint-palette");
  var gallery = body.querySelector(".paint-gallery");
  var galleryBtn = body.querySelector('[data-act="gallery"]');
  var saveBtn = body.querySelector('[data-act="save"]');

  swatches.innerHTML = NAMES.map(function (n, i) {
    return '<button type="button" class="paint-swatch" data-c="' + i + '" aria-label="' + n + '" title="' + n + '"></button>';
  }).join("");

  function renderUI() {
    var pal = palette();
    swatches.querySelectorAll(".paint-swatch").forEach(function (b) {
      b.style.background = pal[+b.dataset.c];
      b.setAttribute("aria-pressed", !eraser && +b.dataset.c === color ? "true" : "false");
    });
    body.querySelectorAll("[data-tool]").forEach(function (b) {
      b.setAttribute("aria-pressed", (b.dataset.tool === "eraser") === eraser ? "true" : "false");
    });
    body.querySelectorAll("[data-size]").forEach(function (b) {
      b.setAttribute("aria-pressed", +b.dataset.size === size ? "true" : "false");
    });
    galleryBtn.textContent = "saved (" + saved.filter(function (d) { return !inBin.has(d.id); }).length + ")";
  }

  // ---------- drawing ----------
  var dpr = 1, W = 0, H = 0;

  function fit() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = stage.clientWidth;
    H = stage.clientHeight;
    if (!W || !H) return;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    redraw();
  }

  function line(s, ctx) {
    var pal = palette(), p = s.p;
    ctx.strokeStyle = ctx.fillStyle = pal[s.e ? BASE : s.c];
    ctx.lineWidth = s.w;
    if (p.length === 2) {              // a single dot
      ctx.beginPath();
      ctx.arc(p[0], p[1], s.w / 2, 0, 6.283);
      ctx.fill();
      return;
    }
    // Smooth curves through the midpoints of the points.
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (var i = 2; i < p.length - 2; i += 2) {
      ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
    }
    ctx.lineTo(p[p.length - 2], p[p.length - 1]);
    ctx.stroke();
  }

  function redraw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.fillStyle = palette()[BASE];
    ctx.fillRect(0, 0, W, H);
    strokes.forEach(function (s) { line(s, ctx); });
    if (current) line(current, ctx);
  }

  // Remember the drawing on the canvas, so it's still there next time.
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(strokes));
      if (currentId) localStorage.setItem(KEY + "-id", currentId);
      else localStorage.removeItem(KEY + "-id");
    } catch (e) { /* full: the drawing still works, it just won't be remembered */ }
  }

  // ---------- saved drawings ----------
  function storeSaved() {
    try { localStorage.setItem(SAVED, JSON.stringify(saved)); return true; }
    catch (e) { return false; }
  }

  function flash(btn, text) {
    var before = btn.dataset.label || btn.textContent;
    btn.dataset.label = before;
    btn.textContent = text;
    clearTimeout(btn._t);
    btn._t = setTimeout(function () { btn.textContent = before; delete btn.dataset.label; }, 1400);
  }

  // Save into the open saved drawing, or as a new one.
  function keep() {
    if (!strokes.length) { flash(saveBtn, "nothing to save"); return; }
    var copy = JSON.parse(JSON.stringify(strokes));
    var entry = currentId && saved.filter(function (d) { return d.id === currentId; })[0];
    var isNew = !entry;
    if (entry) { entry.strokes = copy; entry.at = Date.now(); entry.w = W; entry.h = H; }
    else {
      if (saved.length >= MAX_SAVED) { flash(saveBtn, "full: delete one first"); return; }
      entry = { id: Date.now().toString(36), at: Date.now(), w: W, h: H, strokes: copy };
      saved.unshift(entry);
      currentId = entry.id;
    }
    if (!storeSaved()) {
      if (isNew) { saved.shift(); currentId = null; }
      flash(saveBtn, "no space left");
      return;
    }
    save();
    flash(saveBtn, "saved ✓");
    renderUI();
  }

  // A small picture of a saved drawing, in the current theme's colours.
  function thumb(d) {
    var c = document.createElement("canvas");
    var tw = 200, th = Math.round(200 * (d.h || 300) / (d.w || 400));
    c.width = tw * dpr;
    c.height = th * dpr;
    var t = c.getContext("2d"), k = tw / (d.w || 400);
    t.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
    t.lineCap = t.lineJoin = "round";
    t.fillStyle = palette()[BASE];
    t.fillRect(0, 0, d.w || 400, d.h || 300);
    d.strokes.forEach(function (s) { line(s, t); });
    return c;
  }

  function showGallery(on) {
    gallery.hidden = !on;
    canvas.hidden = on;
    galleryBtn.setAttribute("aria-pressed", on ? "true" : "false");
    if (on) renderGallery();
  }

  function renderGallery() {
    gallery.innerHTML = "";
    var shown = saved.filter(function (d) { return !inBin.has(d.id); });
    if (!shown.length) {
      gallery.innerHTML = '<p class="paint-empty">Nothing saved yet. Draw something and press <strong>save</strong>.</p>';
      return;
    }
    shown.forEach(function (d, i) {
      var card = document.createElement("div");
      card.className = "paint-card" + (d.id === currentId ? " current" : "");
      var openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "paint-open";
      openBtn.dataset.open = d.id;
      var name = "drawing " + (shown.length - i);
      openBtn.setAttribute("aria-label", "Open " + name);
      openBtn.appendChild(thumb(d));
      var when = new Date(d.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
      card.appendChild(openBtn);
      card.insertAdjacentHTML("beforeend",
        '<div class="paint-card-meta"><span>' + name + " · " + when + "</span>" +
        '<button type="button" class="paint-del" data-del="' + d.id + '" aria-label="Delete ' + name + '">[x]</button></div>');
      gallery.appendChild(card);
    });
  }

  var current = null, cleared = null;
  var inBin = new Set();       // ids of saved drawings that are in the bin
  canvas.addEventListener("pointerdown", function (e) {
    if (e.button > 0) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    var r = canvas.getBoundingClientRect();
    current = { c: color, w: SIZES[size] * (eraser ? 2 : 1), p: [Math.round(e.clientX - r.left), Math.round(e.clientY - r.top)] };
    if (eraser) current.e = 1;
    redraw();
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!current) return;
    var r = canvas.getBoundingClientRect();
    var x = Math.round(e.clientX - r.left), y = Math.round(e.clientY - r.top);
    var p = current.p;
    if (Math.abs(x - p[p.length - 2]) + Math.abs(y - p[p.length - 1]) < 2) return;
    p.push(x, y);
    redraw();
  });
  function finish() {
    if (!current) return;
    cleared = null;
    strokes.push(current);
    current = null;
    save();
  }
  canvas.addEventListener("pointerup", finish);
  canvas.addEventListener("pointercancel", finish);

  body.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.c) { color = +b.dataset.c; eraser = false; }
    else if (b.dataset.tool) eraser = b.dataset.tool === "eraser";
    else if (b.dataset.size) size = +b.dataset.size;
    else if (b.dataset.act === "undo") {
      // Undo right after clearing brings the whole drawing back.
      if (cleared) { strokes = cleared; cleared = null; }
      else strokes.pop();
      save(); redraw();
    }
    else if (b.dataset.act === "clear" && strokes.length) {
      cleared = strokes; strokes = []; save(); redraw();
    }
    else if (b.dataset.act === "new") {
      // A fresh canvas; undo brings back what was there.
      if (strokes.length) cleared = strokes;
      strokes = []; currentId = null; save(); showGallery(false); redraw();
    }
    else if (b.dataset.act === "save") keep();
    else if (b.dataset.act === "gallery") showGallery(gallery.hidden);
    else if (b.dataset.open) {
      var d = saved.filter(function (x) { return x.id === b.dataset.open; })[0];
      if (d) {
        if (strokes.length) cleared = strokes;   // undo goes back to what you had
        strokes = JSON.parse(JSON.stringify(d.strokes));
        currentId = d.id;
        save();
        showGallery(false);
        redraw();
      }
    }
    else if (b.dataset.del) {
      // Into the bin: hidden from the saved drawings until it's restored. "Delete forever" in
      // the bin really deletes it; a reload brings back anything still in the bin.
      var gone = saved.filter(function (x) { return x.id === b.dataset.del; })[0];
      var label = b.getAttribute("aria-label").replace(/^Delete /, "");
      if (gone && TanOS.bin) {
        inBin.add(gone.id);
        if (currentId === gone.id) { currentId = null; save(); }
        TanOS.bin.addItem({
          name: label + " (paint)",
          glyph: "paint",
          restore: function () { inBin.delete(gone.id); if (!gallery.hidden) renderGallery(); renderUI(); },
          forget: function () {
            inBin.delete(gone.id);
            saved = saved.filter(function (x) { return x !== gone; });
            storeSaved();
            renderUI();
          }
        });
      }
      renderGallery();
    }
    renderUI();
  });

  // A new theme repaints everything in its own palette.
  new MutationObserver(function () { renderUI(); redraw(); if (!gallery.hidden) renderGallery(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  if (window.ResizeObserver) new ResizeObserver(fit).observe(stage);

  function open(opener) {
    renderUI();
    win = TanOS.openWindow({
      id: "paint",
      title: "paint",
      body: body,
      width: Math.min(720, Math.max(420, TanOS.desktop.clientWidth - 80)),
      opener: opener,
      onclose: function () { win = null; }
    });
    win.el.classList.add("window-paint");
    requestAnimationFrame(fit);
    return win;
  }

  TanOS.register("paint", { title: "Paint", open: open });

  if (TanOS.addCommand) {
    TanOS.addCommand("paint", {
      help: "draw something in the theme's colours (and save it in the app)",
      run: function () { TanOS.apps.paint.open(); }
    });
  }
})();
