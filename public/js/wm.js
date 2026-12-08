// Window manager: open, focus, drag, resize, snap, minimise, maximise and close windows.
(function () {
  "use strict";

  var desktop = TanOS.desktop;
  var windows = [];                       // open windows, oldest first
  var zTop = 10;
  var MIN_W = 280, MIN_H = 160;           // smallest a window can be resized to
  var EDGE = 8;                           // how close to an edge a drag has to get to snap
  var phone = window.matchMedia("(max-width: 640px)");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Open windows that aren't minimised, oldest first.
  function shown() { return windows.filter(function (w) { return !w.minimized; }); }
  function topmost() { var v = shown(); return v[v.length - 1] || null; }

  function renderTray() {
    if (TanOS.renderTray) TanOS.renderTray(windows.filter(function (w) { return w.minimized; }));
  }

  // ---------- animations ----------
  // Windows grow out of whatever opened them (a desktop icon, a link, the menu) and shrink
  // back into it when closed, or into the top bar when minimised.

  // The element a window came from, if it's on screen: its opener, else its desktop icon.
  function sourceOf(win) {
    var cands = [win.opener, document.querySelector('.icon[data-target="' + (win.path || win.id) + '"]'),
                 document.querySelector('.icon[data-target="' + win.id + '"]')];
    for (var i = 0; i < cands.length; i++) {
      var el = cands[i];
      if (!el || !el.isConnected || win.el.contains(el)) continue;
      var r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return r;
    }
    return null;
  }

  function canAnimate(el) { return !reduceMotion.matches && !phone.matches && !!el.animate; }

  // The transform that squeezes the window onto rectangle r.
  function squeeze(el, r) {
    var f = el.getBoundingClientRect();
    return "translate(" + (r.left - f.left) + "px," + (r.top - f.top) + "px) scale(" +
      Math.max(.02, r.width / f.width) + "," + Math.max(.02, r.height / f.height) + ")";
  }

  function grow(el, r) {
    return el.animate([
      { transformOrigin: "0 0", transform: squeeze(el, r), opacity: 0.15 },
      { transformOrigin: "0 0", transform: "none", opacity: 1 }
    ], { duration: 230, easing: "cubic-bezier(.2,.8,.25,1)" });
  }

  function shrink(el, r) {
    // Thrown about by the physics app (physics.js): it fades out where it is instead.
    var thrown = el.style.transform;
    if (thrown) {
      return el.animate([
        { transformOrigin: "50% 50%", transform: thrown, opacity: 1 },
        { transformOrigin: "50% 50%", transform: thrown + " scale(.92)", opacity: 0 }
      ], { duration: 170, easing: "ease-in", fill: "forwards" });
    }
    return el.animate([
      { transformOrigin: "0 0", transform: "none", opacity: 1 },
      { transformOrigin: "0 0", transform: squeeze(el, r), opacity: 0 }
    ], { duration: 190, easing: "cubic-bezier(.5,0,.75,.4)", fill: "forwards" });
  }

  function focus(win) {
    if (win && win.minimized) { restore(win); return; }
    windows.forEach(function (w) { w.el.classList.toggle("focused", w === win); });
    if (TanOS.syncUrl) TanOS.syncUrl(win);
    if (!win) { TanOS.setTitle(); return; }
    windows.splice(windows.indexOf(win), 1);
    windows.push(win);
    win.el.style.zIndex = ++zTop;
    TanOS.setTitle(win.title);
  }

  // Keep at least part of the title bar on screen so a window can always be dragged back.
  function clamp(win) {
    var dw = desktop.clientWidth, dh = desktop.clientHeight;
    var w = win.el.offsetWidth;
    win.x = Math.min(Math.max(win.x, 80 - w), dw - 80);
    win.y = Math.min(Math.max(win.y, 0), dh - 32);
    win.el.style.left = win.x + "px";
    win.el.style.top = win.y + "px";
  }

  var ignorePop = false;

  function close(win, fromHistory) {
    var i = windows.indexOf(win);
    if (i === -1) return;
    if (win.noClose) return;          // some windows (like ransom's) can't be closed
    windows.splice(i, 1);
    if (win.pushed && !fromHistory) {
      ignorePop = true;
      TanOS.historyBusy = true;      // tells the router not to treat this as a new link
      history.back();
    }
    if (win.onclose) win.onclose();
    var el = win.el;
    var target = !win.minimized && canAnimate(el) ? sourceOf(win) : null;
    if (win.minimized || reduceMotion.matches) { el.remove(); }
    else if (target) {
      el.style.pointerEvents = "none";
      shrink(el, target).onfinish = function () { el.remove(); };
    } else {
      el.classList.add("closing");
      setTimeout(function () { el.remove(); }, 110);
    }
    var next = topmost();
    focus(next);
    renderTray();
    // Move keyboard focus somewhere sensible: the next window, or whatever opened this one.
    if (next) next.el.focus({ preventScroll: true });
    else if (win.opener && win.opener.isConnected) win.opener.focus({ preventScroll: true });
  }

  // ---------- minimise ----------
  function minimize(win) {
    if (win.minimized || phone.matches) return;
    win.minimized = true;
    renderTray();
    var el = win.el;
    var slot = document.querySelector('.tray-item[data-id="' + CSS.escape(win.id) + '"]');
    function hide() { el.classList.add("minimized"); el.style.pointerEvents = ""; }
    if (slot && canAnimate(el)) {
      el.style.pointerEvents = "none";
      var anim = shrink(el, slot.getBoundingClientRect());
      anim.onfinish = function () { hide(); anim.cancel(); };
    } else hide();
    el.classList.remove("focused");
    var next = topmost();
    focus(next);
    if (next) next.el.focus({ preventScroll: true });
  }

  function restore(win) {
    var slot = document.querySelector('.tray-item[data-id="' + CSS.escape(win.id) + '"]');
    var from = slot ? slot.getBoundingClientRect() : null;
    win.minimized = false;
    win.el.classList.remove("minimized");
    renderTray();
    focus(win);
    win.el.focus({ preventScroll: true });
    if (from && canAnimate(win.el)) grow(win.el, from);
  }

  // ---------- maximise and snapping ----------
  function setMaxLabel(win) {
    var max = win.el.classList.contains("maximized");
    win.maxBtn.setAttribute("aria-label", max ? "Restore window" : "Maximise window");
  }

  function toggleMax(win) {
    if (win.fixed) return;
    unsnap(win, false);
    win.el.classList.toggle("maximized");
    setMaxLabel(win);
    if (!win.el.classList.contains("maximized")) clamp(win);
  }

  // Snap a window to the left or right half of the desktop, or maximise it ("max").
  function snap(win, zone) {
    if (zone === "max") {
      win.el.classList.add("maximized");
      setMaxLabel(win);
      return;
    }
    if (!win.snap) win.restore = { width: win.el.style.width, height: win.el.style.height };
    var W = desktop.clientWidth, H = desktop.clientHeight;
    var half = Math.floor(W / 2);
    win.snap = zone;
    win.x = zone === "left" ? 0 : W - half;
    win.y = 0;
    win.el.classList.add("snapped");
    win.el.style.left = win.x + "px";
    win.el.style.top = "0px";
    win.el.style.width = half + "px";
    win.el.style.height = H + "px";
  }

  // Undo a snap; keepSize leaves the current size (after a resize, say).
  function unsnap(win, keepSize) {
    if (!win.snap) return;
    win.snap = null;
    win.el.classList.remove("snapped");
    if (!keepSize && win.restore) {
      win.el.style.width = win.restore.width;
      win.el.style.height = win.restore.height;
    }
    win.restore = null;
  }

  // The outline that shows where a window will snap when you let go.
  var preview = document.createElement("div");
  preview.className = "snap-preview";
  preview.setAttribute("aria-hidden", "true");
  desktop.appendChild(preview);

  function zoneAt(x, y) {
    var r = desktop.getBoundingClientRect();
    if (y <= r.top + 2) return "max";
    if (x <= r.left + EDGE) return "left";
    if (x >= r.right - EDGE) return "right";
    return null;
  }

  function showPreview(zone) {
    if (!zone) { preview.classList.remove("on"); return; }
    var W = desktop.clientWidth, H = desktop.clientHeight, half = Math.floor(W / 2);
    preview.style.left = (zone === "right" ? W - half : 0) + "px";
    preview.style.width = (zone === "max" ? W : half) + "px";
    preview.style.height = H + "px";
    preview.style.zIndex = zTop + 1;
    preview.classList.add("on");
  }

  // ---------- dragging ----------
  function makeDraggable(win) {
    var bar = win.el.querySelector(".titlebar");
    bar.addEventListener("pointerdown", function (e) {
      if (e.button !== 0 || e.target.closest("button")) return;
      if (phone.matches) return;
      if (TanOS.physics && TanOS.physics.owns(win.el)) return;   // (physics.js is moving it)
      e.preventDefault();
      var el = win.el;
      var downX = e.clientX, downY = e.clientY;
      var startX = e.clientX - win.x, startY = e.clientY - win.y;
      var moved = false;
      var zone = null;
      bar.setPointerCapture(e.pointerId);
      function move(ev) {
        if (!moved) {
          if (Math.abs(ev.clientX - downX) + Math.abs(ev.clientY - downY) < 4) return;
          moved = true;
          el.classList.add("dragging");
          // Dragging a maximised or snapped window pulls it back to its normal size,
          // keeping the same spot of the title bar under the pointer.
          if (el.classList.contains("maximized") || win.snap) {
            var before = el.getBoundingClientRect();
            var frac = (downX - before.left) / before.width;
            el.classList.remove("maximized");
            setMaxLabel(win);
            unsnap(win, false);
            var dr = desktop.getBoundingClientRect();
            win.x = downX - dr.left - frac * el.offsetWidth;
            win.y = 0;
            startX = downX - win.x;
            startY = downY - win.y;
          }
        }
        win.x = ev.clientX - startX;
        win.y = ev.clientY - startY;
        clamp(win);
        zone = zoneAt(ev.clientX, ev.clientY);
        showPreview(zone);
      }
      function up() {
        el.classList.remove("dragging");
        showPreview(null);
        if (moved && zone) snap(win, zone);
        bar.removeEventListener("pointermove", move);
        bar.removeEventListener("pointerup", up);
        bar.removeEventListener("pointercancel", up);
      }
      bar.addEventListener("pointermove", move);
      bar.addEventListener("pointerup", up);
      bar.addEventListener("pointercancel", up);
    });
    // Double-clicking the title bar maximises / restores, like most desktops.
    bar.addEventListener("dblclick", function (e) {
      if (e.target.closest("button") || phone.matches) return;
      if (!(TanOS.physics && TanOS.physics.owns(win.el))) toggleMax(win);
    });
  }

  // ---------- resizing ----------
  // Invisible handles on every edge and corner (big screens only).
  var EDGES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

  function makeResizable(win) {
    var el = win.el;
    EDGES.forEach(function (dir) {
      var h = document.createElement("div");
      h.className = "rz rz-" + dir;
      h.setAttribute("aria-hidden", "true");
      el.appendChild(h);
      h.addEventListener("pointerdown", function (e) {
        if (e.button !== 0 || phone.matches) return;
        if (el.classList.contains("maximized")) return;
        e.preventDefault();
        e.stopPropagation();
        focus(win);
        unsnap(win, true);
        var start = { x: e.clientX, y: e.clientY, left: win.x, top: win.y, w: el.offsetWidth, h: el.offsetHeight };
        var maxW = desktop.clientWidth, maxH = desktop.clientHeight;
        h.setPointerCapture(e.pointerId);
        el.classList.add("resizing");
        function move(ev) {
          var dx = ev.clientX - start.x, dy = ev.clientY - start.y;
          var w = start.w, hh = start.h, x = start.left, y = start.top;
          if (dir.indexOf("e") !== -1) w = start.w + dx;
          if (dir.indexOf("s") !== -1) hh = start.h + dy;
          if (dir.indexOf("w") !== -1) { w = start.w - dx; }
          if (dir.indexOf("n") !== -1) { hh = start.h - dy; }
          w = Math.min(Math.max(w, MIN_W), maxW);
          hh = Math.min(Math.max(hh, MIN_H), maxH);
          if (dir.indexOf("w") !== -1) x = start.left + start.w - w;
          if (dir.indexOf("n") !== -1) { y = Math.max(0, start.top + start.h - hh); hh = start.top + start.h - y; }
          win.x = x;
          win.y = y;
          el.style.width = w + "px";
          el.style.height = hh + "px";
          el.style.left = x + "px";
          el.style.top = y + "px";
        }
        function up() {
          el.classList.remove("resizing");
          h.removeEventListener("pointermove", move);
          h.removeEventListener("pointerup", up);
          h.removeEventListener("pointercancel", up);
        }
        h.addEventListener("pointermove", move);
        h.addEventListener("pointerup", up);
        h.addEventListener("pointercancel", up);
      });
    });
  }

  // ---------- opening ----------
  // Open a window, or focus it if one with the same id is already open.
  // options: { id, title, body (a DOM node), width, path (file shown, for links),
  //            opener (element to refocus on close, and to grow out of), onclose }
  TanOS.openWindow = function (options) {
    // While ransom has things locked, nothing opens (except warnings and its own windows).
    // TanOS.locked says why: { heading, text }.
    if (TanOS.locked && !options.system) {
      TanOS.alert({ id: "locked", title: TanOS.locked.title || "locked", heading: TanOS.locked.heading || "Your files are locked.",
        text: TanOS.locked.text || "" });
      return null;
    }
    for (var i = 0; i < windows.length; i++) {
      if (windows[i].id === options.id) {
        focus(windows[i]);
        windows[i].el.focus({ preventScroll: true });
        return windows[i];
      }
    }

    var el = document.createElement("section");
    el.className = "window";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", options.title);
    el.tabIndex = -1;
    el.innerHTML =
      '<div class="titlebar">' +
        '<button type="button" class="win-btn win-back" aria-label="Back">‹ back</button>' +
        '<span class="win-title"></span>' +
        '<span class="win-btns">' +
          '<button type="button" class="win-btn win-min" aria-label="Minimise window">[_]</button>' +
          '<button type="button" class="win-btn win-max" aria-label="Maximise window">[□]</button>' +
          '<button type="button" class="win-btn win-close" aria-label="Close window">[x]</button>' +
        "</span>" +
      "</div>" +
      '<div class="win-body"></div>';
    el.querySelector(".win-title").textContent = options.title;
    el.querySelector(".win-body").appendChild(options.body);
    el.style.width = (options.width || 520) + "px";

    var win = {
      id: options.id,
      title: options.title,
      el: el,
      maxBtn: el.querySelector(".win-max"),
      onclose: options.onclose,
      noClose: !!options.noClose,
      opener: options.opener,
      path: options.path,
      x: 0,
      y: 0
    };

    // Apps can rename their window, e.g. Files when it moves to another folder.
    win.setTitle = function (title) {
      win.title = title;
      el.querySelector(".win-title").textContent = title;
      el.setAttribute("aria-label", title);
      if (topmost() === win) TanOS.setTitle(title);
      renderTray();
    };
    // The file or folder this window shows, so the address bar can link to it.
    win.setPath = function (path) {
      win.path = path;
      if (topmost() === win && TanOS.syncUrl) TanOS.syncUrl(win);
    };

    desktop.appendChild(el);

    // Start centred (a little above the middle), offset slightly for each extra window.
    var offset = shown().length * 28;
    win.x = Math.round((desktop.clientWidth - el.offsetWidth) / 2) + offset;
    win.y = Math.max(16, Math.round((desktop.clientHeight - el.offsetHeight) / 2.6)) + offset;
    clamp(win);

    el.addEventListener("pointerdown", function () { focus(win); });
    el.addEventListener("focusin", function () { if (topmost() !== win) focus(win); });
    win.maxBtn.addEventListener("click", function () { toggleMax(win); });
    el.querySelector(".win-min").addEventListener("click", function () { minimize(win); });
    el.querySelector(".win-close").addEventListener("click", function () { close(win); });
    el.querySelector(".win-back").addEventListener("click", function () { close(win); });
    // Fixed windows (like ransom's) stay exactly where they are: no dragging, resizing,
    // snapping or maximising.
    if (options.fixed) {
      win.fixed = true;
      el.classList.add("fixed");
      el.querySelector(".titlebar").style.cursor = "default";
    } else {
      makeDraggable(win);
      makeResizable(win);
    }

    // On phones, add a history entry first (before the address bar changes), so the back
    // gesture closes this window and lands on the previous view's own address.
    if (phone.matches) {
      history.pushState({ tanos: win.id }, "", location.href);
      win.pushed = true;
    }
    windows.push(win);
    focus(win);
    el.focus({ preventScroll: true });

    // Grow out of whatever opened it; otherwise a quick fade-in. (Reading offsetWidth applies
    // the starting style first, so it never gets stuck half-transparent in a background tab.)
    var from = canAnimate(el) ? sourceOf(win) : null;
    if (from) grow(el, from);
    else if (!reduceMotion.matches) {
      el.classList.add("opening");
      void el.offsetWidth;
      el.classList.remove("opening");
    }
    return win;
  };

  TanOS.closeWindow = function (win) { close(win || topmost()); };
  // Close every open window except the one with the given id.
  TanOS.closeAllExcept = function (keepId) {
    // (Closed without stepping back through history, so the phone back gesture stays sane.)
    windows.slice().forEach(function (w) { if (w.id !== keepId) close(w, true); });
  };
  // A system warning: a small window with a message and an OK button.
  // TanOS.alert({ title, heading, text, note, id }) -> the window.
  var alerts = 0;
  TanOS.alert = function (o) {
    var body = document.createElement("div");
    body.className = "alert";
    body.innerHTML =
      '<div class="alert-icon" aria-hidden="true">⚠</div>' +
      '<div class="alert-text"><p class="alert-heading"></p><p class="alert-body"></p><p class="alert-note"></p></div>' +
      '<div class="alert-actions"></div>';
    body.querySelector(".alert-heading").textContent = o.heading || "";
    body.querySelector(".alert-body").textContent = o.text || "";
    var note = body.querySelector(".alert-note");
    if (o.note) note.textContent = o.note; else note.remove();
    // (An alert with an id is only shown once at a time; asking again brings it to the front.)
    var id = "alert:" + (o.id || ++alerts);
    var existing = document.querySelector('.window-alert[data-alert="' + id + '"]');
    var win = TanOS.openWindow({ id: id, title: o.title || "warning", body: body, width: 400, system: true });
    if (!win || existing) return win;
    win.el.dataset.alert = id;
    win.el.classList.add("window-alert");
    // Buttons: o.actions = [{ label, run }], the first one is the main one; just OK by default.
    var bar = body.querySelector(".alert-actions");
    (o.actions || [{ label: "OK" }]).forEach(function (a, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "alert-ok" + (i ? " alert-other" : "");
      b.textContent = a.label;
      b.addEventListener("click", function () { TanOS.closeWindow(win); if (a.run) a.run(); });
      bar.appendChild(b);
    });
    bar.firstChild.focus({ preventScroll: true });
    return win;
  };

  // The next layer up, shared with sticky notes so they stack with windows like windows do.
  TanOS.raise = function () { return ++zTop; };
  TanOS.focusedWindow = topmost;
  TanOS.openWindows = function () { return windows.slice(); };
  TanOS.focusWindow = function (win) { focus(win); win.el.focus({ preventScroll: true }); };

  // Phone back gesture / button: close the window on top instead of leaving the site.
  window.addEventListener("popstate", function () {
    setTimeout(function () { TanOS.historyBusy = false; }, 0);
    if (ignorePop) { ignorePop = false; return; }
    TanOS.historyBusy = true;
    var top = topmost();
    if (top && top.pushed) close(top, true);
  });

  // If the screen gets smaller, pull windows back into view (snapped ones re-snap).
  window.addEventListener("resize", function () {
    windows.forEach(function (w) {
      if (w.snap) snap(w, w.snap); else clamp(w);
    });
  });
})();
