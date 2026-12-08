// Desktop icons, plus the small file / folder / app glyphs shared with the Files app.
(function () {
  "use strict";

  // The ransom skull (a neon line skull): one drawing, used inside its file icon, in the
  // skull's windows and on the fake coins.
  // Colours come from CSS variables on .skull (wm.css), so each place can tint it.
  var SKULL = '<path class="k-bone" d="M17.6 44.0 L15.8 38.7 L12.3 32.9 L11.7 25.0 L14.4 12.1 L22.2 3.8 L31.5 1.8 L41.8 3.8 L49.6 12.1 L52.3 25.0 L51.7 32.9 L48.2 38.7 L46.4 44.0"/><path class="k-bone" d="M17.6 44.0 L16.4 47.6 L20.9 56.8 L26.4 62.3 L37.6 62.3 L43.1 56.8 L47.6 47.6 L46.4 44.0"/><path class="k-line" d="M19.4 46.0 L22.9 54.4 L27.4 58.9 L36.6 58.9 L41.1 54.4 L44.6 46.0zM16.8 17.2 L19.0 23.7 L16.0 28.2 L18.8 32.7M47.2 17.2 L45.0 23.7 L48.0 28.2 L45.2 32.7"/><path class="k-tooth" d="M22.5 48.2 Q22.5 47.6 23.1 47.6 L23.9 47.6 Q24.5 47.6 24.5 48.2 L24.5 50.5 Q24.5 51.1 23.9 51.1 L23.1 51.1 Q22.5 51.1 22.5 50.5zM22.5 52.3 Q22.5 51.7 23.1 51.7 L23.9 51.7 Q24.5 51.7 24.5 52.3 L24.5 54.4 Q24.5 55.0 23.9 55.0 L23.1 55.0 Q22.5 55.0 22.5 54.4zM25.0 48.8 Q25.0 48.2 25.6 48.2 L26.3 48.2 Q26.9 48.2 26.9 48.8 L26.9 51.2 Q26.9 51.8 26.3 51.8 L25.6 51.8 Q25.0 51.8 25.0 51.2zM25.0 53.0 Q25.0 52.4 25.6 52.4 L26.3 52.4 Q26.9 52.4 26.9 53.0 L26.9 55.1 Q26.9 55.7 26.3 55.7 L25.6 55.7 Q25.0 55.7 25.0 55.1zM27.4 49.3 Q27.4 48.7 28.0 48.7 L28.7 48.7 Q29.3 48.7 29.3 49.3 L29.3 51.6 Q29.3 52.2 28.7 52.2 L28.0 52.2 Q27.4 52.2 27.4 51.6zM27.4 53.4 Q27.4 52.8 28.0 52.8 L28.7 52.8 Q29.3 52.8 29.3 53.4 L29.3 55.5 Q29.3 56.1 28.7 56.1 L28.0 56.1 Q27.4 56.1 27.4 55.5zM29.8 49.5 Q29.8 48.9 30.4 48.9 L31.2 48.9 Q31.8 48.9 31.8 49.5 L31.8 51.9 Q31.8 52.4 31.2 52.4 L30.4 52.4 Q29.8 52.4 29.8 51.9zM29.8 53.6 Q29.8 53.0 30.4 53.0 L31.2 53.0 Q31.8 53.0 31.8 53.6 L31.8 55.8 Q31.8 56.4 31.2 56.4 L30.4 56.4 Q29.8 56.4 29.8 55.8zM32.2 49.5 Q32.2 48.9 32.8 48.9 L33.6 48.9 Q34.2 48.9 34.2 49.5 L34.2 51.9 Q34.2 52.4 33.6 52.4 L32.8 52.4 Q32.2 52.4 32.2 51.9zM32.2 53.6 Q32.2 53.0 32.8 53.0 L33.6 53.0 Q34.2 53.0 34.2 53.6 L34.2 55.8 Q34.2 56.4 33.6 56.4 L32.8 56.4 Q32.2 56.4 32.2 55.8zM34.7 49.3 Q34.7 48.7 35.3 48.7 L36.0 48.7 Q36.6 48.7 36.6 49.3 L36.6 51.6 Q36.6 52.2 36.0 52.2 L35.3 52.2 Q34.7 52.2 34.7 51.6zM34.7 53.4 Q34.7 52.8 35.3 52.8 L36.0 52.8 Q36.6 52.8 36.6 53.4 L36.6 55.5 Q36.6 56.1 36.0 56.1 L35.3 56.1 Q34.7 56.1 34.7 55.5zM37.1 48.8 Q37.1 48.2 37.7 48.2 L38.4 48.2 Q39.0 48.2 39.0 48.8 L39.0 51.2 Q39.0 51.8 38.4 51.8 L37.7 51.8 Q37.1 51.8 37.1 51.2zM37.1 53.0 Q37.1 52.4 37.7 52.4 L38.4 52.4 Q39.0 52.4 39.0 53.0 L39.0 55.1 Q39.0 55.7 38.4 55.7 L37.7 55.7 Q37.1 55.7 37.1 55.1zM39.5 48.2 Q39.5 47.6 40.1 47.6 L40.9 47.6 Q41.5 47.6 41.5 48.2 L41.5 50.5 Q41.5 51.1 40.9 51.1 L40.1 51.1 Q39.5 51.1 39.5 50.5zM39.5 52.3 Q39.5 51.7 40.1 51.7 L40.9 51.7 Q41.5 51.7 41.5 52.3 L41.5 54.4 Q41.5 55.0 40.9 55.0 L40.1 55.0 Q39.5 55.0 39.5 54.4z"/><path class="k-hole" d="M30.0 38.4 L31.5 39.7 L30.6 44.2 L28.7 43.4zM34.0 38.4 L32.5 39.7 L33.4 44.2 L35.3 43.4z"/><path class="k-eye" d="M18.0 28.2 L25.6 29.3 L28.4 32.3 L27.2 35.0 L21.3 35.2 L18.6 32.3zM46.0 28.2 L38.4 29.3 L35.6 32.3 L36.8 35.0 L42.7 35.2 L45.4 32.3z"/>';
  TanOS.skull = function (cls) {
    return '<svg class="skull' + (cls ? " " + cls : "") + '" viewBox="0 0 64 64" aria-hidden="true">' + SKULL + "</svg>";
  };

  var GLYPHS = {
    terminal:
      '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<path class="g-body" d="M4 6h24v20H4z"/>' +
        '<path class="g-fold" d="M9 13l4 3-4 3M15 20h7"/>' +
      "</svg>",
    settings:
      '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<path class="g-body" d="M4 6h24v20H4z"/>' +
        '<path class="g-fold" d="M9 12.5h14M9 19.5h14"/>' +
        '<path class="g-knob" d="M17 10h3v5h-3zM11 17h3v5h-3z"/>' +
      "</svg>",
    // ransom: a file with the skull inside it, and a warning sign until it's allowed to run.
    ransom:
      '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<path class="g-body" d="M8 3h11l6 6v20H8z"/>' +
        '<path class="g-fold" d="M19 3v6h6"/>' +
        '<g class="skull" transform="translate(8.5 10.8) scale(.25)">' + SKULL + "</g>" +
        '<path class="g-warn" d="M3.2 10.5l4.3-7.6 4.3 7.6z"/>' +
      "</svg>",
    // The bin; with paper in it when it isn't empty (.icon-bin.full).
    bin:
      '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<path class="g-paper" d="M11 9l3-4 3 3 3-4 2 5z"/>' +
        '<path class="g-fold" d="M6 9h20M13 9V6.5h6V9"/>' +
        '<path class="g-body" d="M8 9h16l-1.6 18H9.6z"/>' +
        '<path class="g-lines" d="M13 13v10M16 13v10M19 13v10"/>' +
      "</svg>",
    // A coin, and a fake one (in the bin, when dropped there during ransom's game).
    coin:
      '<svg viewBox="0 0 32 32" aria-hidden="true"><circle class="g-coin" cx="16" cy="16" r="11"/><path class="g-coin-mark" d="M19.5 12.5a5 5 0 1 0 0 7"/></svg>',
    fakecoin:
      '<svg viewBox="0 0 32 32" aria-hidden="true"><circle class="g-coin" cx="16" cy="16" r="11"/>' +
        '<g class="skull skull-coin" transform="translate(9.5 9.5) scale(.2)">' + SKULL + "</g></svg>",
    calculator:
      '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<path class="g-body" d="M7 3h18v26H7z"/>' +
        '<path class="g-fold" d="M10 6h12v6H10z"/>' +
        '<path class="g-keys" d="M10 15h3v3h-3zM14.5 15h3v3h-3zM19 15h3v3h-3zM10 20h3v3h-3zM14.5 20h3v3h-3zM19 20h3v7h-3zM10 25h7.5v2H10z"/>' +
      "</svg>",
    paint:
      '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<path class="g-body" d="M4 6h24v20H4z"/>' +
        '<path class="g-fold" d="M8 20c3-7 6-1 8-5s5-5 8-3"/>' +
        '<path class="g-dab" d="M20 19.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0"/>' +
      "</svg>",
    // Physics: a box tumbling through the air, and a ball that's already landed.
    physics:
      '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<path class="g-fold" d="M4 27.5h24"/>' +
        '<path class="g-body" d="M6.4 8.6l6.9-2.1 2.1 6.9-6.9 2.1z"/>' +
        '<path class="g-trail" d="M17.6 8.8c4.6.7 7.2 4.6 7.5 9.6"/>' +
        '<circle class="g-ball" cx="22.4" cy="23.3" r="3.6"/>' +
      "</svg>",
    notes:
      '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<path class="g-body" d="M6 6h20v14l-6 6H6z"/>' +
        '<path class="g-fold" d="M20 26v-6h6"/>' +
        '<path class="g-lines" d="M10 12h12M10 16h8"/>' +
      "</svg>",
    files:
      '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<path class="g-fold" d="M8 5h7l2 2h9v13"/>' +
        '<path class="g-body" d="M4 10h9l3 3h10v14H4z"/>' +
        '<path class="g-fold" d="M4 15h22"/>' +
      "</svg>",
    file:
      '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<path class="g-body" d="M8 3h11l6 6v20H8z"/>' +
        '<path class="g-fold" d="M19 3v6h6"/>' +
        '<path class="g-lines" d="M12 15h9M12 19h9M12 23h6"/>' +
      "</svg>",
    // A PDF: a page with a red band.
    pdf:
      '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<path class="g-body" d="M8 3h11l6 6v20H8z"/>' +
        '<path class="g-fold" d="M19 3v6h6"/>' +
        '<path class="g-pdf" d="M5 16h17v7H5z"/>' +
        '<text class="g-pdf-text" x="13.5" y="21.6" text-anchor="middle">PDF</text>' +
      "</svg>",
    dir:
      '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<path class="g-body" d="M4 8h9l3 3h12v15H4z"/>' +
        '<path class="g-fold" d="M4 13h24"/>' +
      "</svg>",
    app:
      '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<path class="g-body" d="M4 7h24v18H4z"/>' +
        '<path class="g-fold" d="M10 7v18M16 7v18M22 7v18"/>' +
        '<path class="g-keys" d="M8.5 7h3v10h-3zM14.5 7h3v10h-3zM20.5 7h3v10h-3z"/>' +
      "</svg>"
  };

  // Glyph markup for a file-system node type: "file", "dir" or "app".
  TanOS.glyph = function (type) { return GLYPHS[type] || GLYPHS.file; };

  var grid = document.createElement("div");
  grid.className = "icons";
  grid.setAttribute("role", "list");
  grid.setAttribute("aria-label", "Desktop files");
  TanOS.desktop.appendChild(grid);

  // options: { name, kind: "file" | "dir" | "app" | "terminal", target (its path, or the
  //            window id it opens, so windows can grow out of their icon), open }
  // options: { name, kind (its glyph), node (a file-system node) or target (an app's name), open }
  // Icons for files and folders follow the node, wherever it's moved or whatever it's called.
  TanOS.addIcon = function (options) {
    var item = document.createElement("div");
    item.setAttribute("role", "listitem");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "icon icon-" + (options.kind || "file");
    btn.innerHTML = TanOS.glyph(options.kind);
    var label = document.createElement("span");
    label.className = "icon-label";
    btn.appendChild(label);
    if (options.fixed) btn.dataset.fixed = "1";          // can't be dragged or deleted
    if (options.node) {
      btn._node = options.node;
      btn.dataset.key = "n" + options.node.uid;
    } else {
      btn.dataset.key = options.target;
      btn.dataset.target = options.target;
    }
    setLabel(btn, options.name);
    btn.addEventListener("click", function (e) {
      if (dragged) { dragged = false; e.preventDefault(); return; }   // that was a move, not a click
      if (btn._node) TanOS.openPath(TanOS.fs.pathOf(btn._node), btn);
      else options.open(btn);
    });
    item.appendChild(btn);
    grid.appendChild(item);
    makeMovable(item, btn);
    scheduleLayout();
    return btn;
  };

  function setLabel(btn, name) {
    btn.querySelector(".icon-label").textContent = name;
    btn.setAttribute("aria-label", "Open " + name);
    if (btn._node) btn.dataset.target = TanOS.fs.pathOf(btn._node);
  }
  function nodeLabel(node) { return node.name + (node.type === "dir" ? "/" : ""); }

  // Keep the file and folder icons in step with what's in ~ (things get moved in and out, put
  // in the bin and restored). App icons (terminal, settings...) aren't files and just stay.
  TanOS.syncDesktop = function () {
    var fs = TanOS.fs, present = fs.list(fs.root);
    Array.prototype.slice.call(grid.querySelectorAll(".icon")).forEach(function (btn) {
      if (!btn._node) return;
      if (present.indexOf(btn._node) === -1) {
        delete places[btn.dataset.key];        // its spot is free for others now
        btn.parentNode.remove();
      } else setLabel(btn, nodeLabel(btn._node));
    });
    present.forEach(function (node) {
      if (!grid.querySelector('.icon[data-key="n' + node.uid + '"]')) {
        TanOS.addIcon({ node: node, name: nodeLabel(node), kind: node.glyph || node.type });
      }
    });
    scheduleLayout();
  };

  // ---------- a grid you can rearrange (big screens) ----------
  // Like a Windows desktop: icons sit in an invisible grid of cells, and dragging one drops it
  // into the nearest free cell. Every icon keeps its cell; a new or restored one takes the first
  // free cell (down the first column, then the next...), so nothing else moves. A reload puts
  // everything back in its original place. Phones keep their home-screen grid instead.
  var phone = window.matchMedia("(max-width: 640px)");
  var CELL_W = 106, CELL_H = 110, PAD_X = 12, PAD_Y = 16;
  var places = {};                  // key -> [column, row] (forgotten on reload)
  var dragged = false, layoutQueued = false;

  function keyOf(item) { var b = item.querySelector(".icon"); return b ? b.dataset.key : ""; }
  function size() {
    var d = TanOS.desktop;
    return {
      cols: Math.max(1, Math.floor((d.clientWidth - PAD_X * 2) / CELL_W)),
      rows: Math.max(1, Math.floor((d.clientHeight - PAD_Y * 2) / CELL_H))
    };
  }
  function cellRect(c, r) { return { x: PAD_X + c * CELL_W, y: PAD_Y + r * CELL_H, w: CELL_W, h: CELL_H }; }
  function put(item, c, r) {
    item._cell = [c, r];
    var p = cellRect(c, r);
    item.style.left = p.x + "px";
    item.style.top = p.y + "px";
  }

  function layout() {
    layoutQueued = false;
    var items = Array.prototype.slice.call(grid.children);
    if (phone.matches) {
      grid.classList.remove("free");
      items.forEach(function (it) { it.style.left = it.style.top = ""; it._cell = null; });
      return;
    }
    grid.classList.add("free");
    var g = size(), taken = {}, rest = [];
    items.forEach(function (it) {
      if (it.hidden) { it._cell = null; delete places[keyOf(it)]; return; }   // (in the bin)
      var p = places[keyOf(it)];
      if (p && p[0] < g.cols && p[1] < g.rows && !taken[p]) { taken[p] = true; put(it, p[0], p[1]); }
      else rest.push(it);
    });
    // Everything else: the first free cells, down each column in turn. They keep them.
    rest.forEach(function (it) {
      var c = 0, r = 0;
      while (taken[[c, r]] && c < g.cols) { r++; if (r >= g.rows) { r = 0; c++; } }
      taken[[c, r]] = true;
      places[keyOf(it)] = [c, r];
      put(it, c, r);
    });
  }
  function scheduleLayout() {
    if (layoutQueued) return;
    layoutQueued = true;
    requestAnimationFrame(layout);
  }
  window.addEventListener("resize", scheduleLayout);
  phone.addEventListener && phone.addEventListener("change", scheduleLayout);

  // The free cell closest to a point (desktop coordinates). `except`: an icon (or a list of
  // them) whose cells count as free.
  function nearestFree(x, y, except) {
    var g = size(), taken = {};
    var skip = function (it) { return Array.isArray(except) ? except.indexOf(it) !== -1 : it === except; };
    Array.prototype.forEach.call(grid.children, function (it) { if (!skip(it) && it._cell) taken[it._cell] = true; });
    var best = null, bestD = Infinity;
    for (var c = 0; c < g.cols; c++) for (var r = 0; r < g.rows; r++) {
      if (taken[[c, r]]) continue;
      var p = cellRect(c, r), dx = p.x + p.w / 2 - x, dy = p.y + p.h / 2 - y, d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = [c, r]; }
    }
    return best;
  }

  function makeMovable(item, btn) {
    var start = null;
    btn.addEventListener("pointerdown", function (e) {
      if (phone.matches || e.button > 0 || e.pointerType === "touch" || btn.dataset.fixed) return;
      start = { x: e.clientX, y: e.clientY, left: item.offsetLeft, top: item.offsetTop, moving: false };
      // Other selected icons come along (select.js); settings and the terminal stay put.
      start.group = (TanOS.selection ? TanOS.selection.others(item) : []).filter(function (it) {
        return !it.querySelector(".icon").dataset.fixed;
      }).map(function (it) { return { it: it, left: it.offsetLeft, top: it.offsetTop }; });
      // Follow the pointer anywhere on the page until it's let go, even if it moves fast.
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
    });
    function move(e) {
      if (!start) return;
      start.lx = e.clientX; start.ly = e.clientY;
      var dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!start.moving) {
        if (Math.abs(dx) + Math.abs(dy) < 6) return;
        start.moving = true;
        item.classList.add("moving");
        start.group.forEach(function (g) { g.it.classList.add("moving"); });
      }
      item.style.left = start.left + dx + "px";
      item.style.top = start.top + dy + "px";
      start.group.forEach(function (g) {
        g.it.style.left = g.left + dx + "px";
        g.it.style.top = g.top + dy + "px";
      });
      if (TanOS.dnd) TanOS.dnd.hoverFromDesktop(btn, e.clientX, e.clientY);
    }
    function end() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (!start) return;
      var s = start;
      start = null;
      if (!s.moving) return;
      dragged = true;                     // swallow the click that follows
      setTimeout(function () { dragged = false; }, 0);
      item.classList.remove("moving");
      if (s.group.length) return dropGroup(item, s);
      // Dropped on a folder, a folder's window or the bin: it goes there (dnd.js).
      if (TanOS.dnd && TanOS.dnd.dropFromDesktop(btn, s.lx, s.ly)) {
        if (item.isConnected && item._cell) put(item, item._cell[0], item._cell[1]);
        return;
      }
      var cell = nearestFree(item.offsetLeft + CELL_W / 2, item.offsetTop + CELL_H / 2, item) || item._cell;
      put(item, cell[0], cell[1]);
      places[keyOf(item)] = cell;
    }
  }

  // Several selected icons let go together: all into a folder or the bin, or each into the free
  // cell nearest where it was dropped.
  function dropGroup(item, s) {
    var all = [item].concat(s.group.map(function (g) { return g.it; }));
    all.forEach(function (it) { it.classList.remove("moving"); it.style.pointerEvents = "none"; });
    var t = TanOS.dnd ? TanOS.dnd.targetAt(s.lx, s.ly) : { type: "desktop" };
    all.forEach(function (it) { it.style.pointerEvents = ""; });
    if (t.type === "dir" || t.type === "bin") {
      all.forEach(function (it) {
        var b = it.querySelector(".icon");
        TanOS.dnd.perform(b._node ? { node: b._node } : { app: b.dataset.key }, t, s.lx, s.ly);
        if (it.isConnected && !it.hidden && it._cell) put(it, it._cell[0], it._cell[1]);   // (it stayed)
      });
      if (TanOS.dnd.light) TanOS.dnd.light(null);
      return;
    }
    var free = all.slice();
    all.forEach(function (it) {
      var cell = nearestFree(it.offsetLeft + CELL_W / 2, it.offsetTop + CELL_H / 2, free) || it._cell;
      put(it, cell[0], cell[1]);
      places[keyOf(it)] = cell;
      free.splice(free.indexOf(it), 1);
    });
    if (TanOS.dnd && TanOS.dnd.light) TanOS.dnd.light(null);
  }

  // For things that use the desktop grid too: coins, and things dropped onto the desktop.
  TanOS.desktopGrid = {
    relayout: scheduleLayout,
    cell: cellRect,
    size: size,
    freeCells: function () {
      var g = size(), taken = {}, out = [];
      Array.prototype.forEach.call(grid.children, function (it) { if (it._cell) taken[it._cell] = true; });
      for (var c = 0; c < g.cols; c++) for (var r = 0; r < g.rows; r++) if (!taken[[c, r]]) out.push([c, r]);
      return out;
    },
    // Put the icon with this key in the free cell nearest a point on the screen.
    placeAt: function (key, x, y) {
      var d = TanOS.desktop.getBoundingClientRect();
      var cell = nearestFree(x - d.left, y - d.top, null);
      if (cell) places[key] = cell;
      scheduleLayout();
    },
    // Forget an icon's cell (so it takes the first free one when it comes back).
    forget: function (key) { delete places[key]; }
  };

  // Is a point over the bin's icon?
  TanOS.overBin = function (x, y) {
    var bin = document.querySelector(".icon-bin");
    if (!bin || bin.parentNode.hidden) return false;
    var r = bin.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };

  // A soft ripple where you click the empty desktop.
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  TanOS.desktop.addEventListener("pointerdown", function (e) {
    if (reduce.matches || (e.target !== TanOS.desktop && e.target !== grid)) return;
    var r = TanOS.desktop.getBoundingClientRect();
    var dot = document.createElement("span");
    dot.className = "ripple";
    dot.setAttribute("aria-hidden", "true");
    dot.style.left = (e.clientX - r.left) + "px";
    dot.style.top = (e.clientY - r.top) + "px";
    TanOS.desktop.appendChild(dot);
    dot.addEventListener("animationend", function () { dot.remove(); });
  });
})();
