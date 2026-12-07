// Bin: delete any file, folder or app by dragging it onto the bin (or into the bin's window),
// right-clicking it and choosing "move to bin", or `rm <name>` in the terminal.
// The bin's window is a little desktop of what's inside. Right-click something there to restore
// it or delete it forever, or drag it back out onto the desktop or into a folder to restore it.
// (On phones each item has restore and delete forever buttons instead.)
// Things in the bin can't be opened until they're restored. Nothing is saved: a reload puts
// everything back, with ransom in the bin, where it starts.
// Paint's deleted drawings and ransom's dropped coins land here too.
(function () {
  "use strict";

  var fs = TanOS.fs;
  var phone = window.matchMedia("(max-width: 640px)");
  var items = [];            // { id, name, glyph, node?, app?, restore?, forget?, tag? }
  var binnedApps = new Set();
  var win = null, n = 0;

  // Settings and the terminal can't go in the bin (only `rm` can delete them); nor can the bin.
  var KEEP = { settings: true, terminal: true };

  // What a thing is: { node } or { app }, from a node, an app's name or a path.
  function target(t, viaRm) {
    var app = typeof t === "string" ? (t.charAt(0) === "~" ? null : t) : t && t.app;
    if (app) return TanOS.apps[app] && app !== "bin" && (viaRm || !KEEP[app]) ? { app: app } : null;
    if (typeof t === "string") { var node = fs.resolve(t); return node && node !== fs.root ? { node: node } : null; }
    if (t && t.node && t.node !== fs.root && !t.node.binned) return { node: t.node };
    return null;
  }

  function appIcon(name) { var b = document.querySelector('.icon[data-key="' + CSS.escape(name) + '"]'); return b ? b.parentNode : null; }
  function isInside(node, dir) { for (var x = node; x; x = x.parent) if (x === dir) return true; return false; }

  // Close any window showing this thing (or something inside it).
  function closeWindowsOf(t) {
    var path = t.node ? fs.pathOf(t.node) : null;
    (TanOS.openWindows ? TanOS.openWindows() : []).forEach(function (w) {
      var hit = t.app ? w.id === t.app :
        (w.folder && isInside(w.folder, t.node)) ||
        (w.path && (w.path === path || w.path.indexOf(path + "/") === 0));
      if (hit) { w.noClose = false; TanOS.closeWindow(w); }
    });
  }

  // ---------- moving things in and out ----------
  // (opts: { quiet: don't close its windows, rm: it came from `rm` in the terminal })
  function add(what, opts) {
    opts = opts === true ? { quiet: true } : (opts || {});
    var quiet = opts.quiet;
    var t = target(what, opts.rm);
    if (!t) return false;
    // Taking something out of a folder (apps live in ~) needs that folder's w (perms.js).
    if (TanOS.perms && !TanOS.perms.checkChange(t.node ? t.node.parent : fs.root)) return false;
    if (!quiet) closeWindowsOf(t);
    if (t.node) {
      t.node.binned = true;
      items.unshift({ id: ++n, name: t.node.name + (t.node.type === "dir" ? "/" : ""), glyph: t.node.glyph || t.node.type, node: t.node });
      fs.changed();                      // the desktop and folder windows update themselves
    } else {
      binnedApps.add(t.app);
      items.unshift({ id: ++n, name: t.app, glyph: t.app, app: t.app });
      var icon = appIcon(t.app);
      if (icon) { icon.hidden = true; TanOS.desktopGrid.forget(t.app); TanOS.desktopGrid.relayout(); }
    }
    changed();
    return true;
  }

  // `rm` in the terminal: gone straight away, without going through the bin (until the page is
  // reloaded). It can delete anything, even settings, the terminal and the bin itself.
  var binGone = false;
  function destroy(what) {
    if (what === "bin") {
      binGone = true;
      closeWindowsOf({ app: "bin" });
      var b = appIcon("bin");
      if (b) { b.hidden = true; TanOS.desktopGrid.forget("bin"); TanOS.desktopGrid.relayout(); }
      binnedApps.add("bin");
      return true;
    }
    var t = target(what, true);
    if (!t) return false;
    closeWindowsOf(t);
    if (t.node) { t.node.binned = true; fs.changed(); }        // (hidden for good, not listed in the bin)
    else {
      binnedApps.add(t.app);
      var icon = appIcon(t.app);
      if (icon) { icon.hidden = true; TanOS.desktopGrid.forget(t.app); TanOS.desktopGrid.relayout(); }
    }
    return true;
  }

  // Anything else (a drawing, a coin): { name, glyph, restore?, forget?, tag? }.
  function addItem(it) {
    it.id = ++n;
    items.unshift(it);
    changed();
  }

  function canRestore(it) { return !!(it.restore || it.node || it.app); }

  // Restore: back where it was, or into a folder ({ dir }), or onto the desktop at a point
  // ({ x, y }). Restored icons otherwise take the first free spot on the desktop.
  function restore(it, where) {
    if (!canRestore(it) || items.indexOf(it) === -1) return false;
    where = where || {};
    // Where it goes back to: that folder has to allow changes (perms.js).
    var home = it.node && it.node.parent;
    var dest = it.node ? where.dir || (where.x != null || !home || fs.inBin(home) ? fs.root : home)   // (its folder may be in the bin too)
                       : it.app ? fs.root : null;
    if (dest && TanOS.perms && !TanOS.perms.checkChange(dest)) return false;
    items.splice(items.indexOf(it), 1);
    if (it.node) {
      it.node.binned = false;
      if (dest !== home) fs.move(it.node, dest, true);
      if (where.x != null && it.node.parent === fs.root) TanOS.desktopGrid.placeAt("n" + it.node.uid, where.x, where.y);
      fs.changed();
    } else if (it.app) {
      binnedApps.delete(it.app);
      var icon = appIcon(it.app);
      if (icon) {
        icon.hidden = false;
        if (where.x != null) TanOS.desktopGrid.placeAt(it.app, where.x, where.y);
        TanOS.desktopGrid.relayout();
      }
    } else it.restore();
    changed();
    return true;
  }

  // Gone until the page is reloaded.
  function forget(it) {
    if (items.indexOf(it) === -1) return;
    if (it.forget) it.forget();
    items.splice(items.indexOf(it), 1);
    changed();
  }

  function empty() { items.slice().forEach(forget); }
  // Everything that can go back does (oldest first, so the desktop fills up in order).
  function restoreAll() { items.slice().reverse().forEach(function (it) { if (canRestore(it)) restore(it); }); }

  function changed() {
    document.querySelectorAll(".icon-bin").forEach(function (b) { b.classList.toggle("full", items.length > 0); });
    if (win) render();
  }

  // ---------- trying to open something in the bin ----------
  function refuse(it) {
    return TanOS.alert({
      id: "binned",
      title: "bin",
      heading: "“" + it.name.replace(/\/$/, "") + "” is in the bin.",
      text: "Things in the bin can’t be opened. Restore it first?",
      actions: canRestore(it) ? [
        { label: "restore", run: function () { restore(it); } },
        { label: "cancel" }
      ] : null
    });
  }

  function itemForNode(node) {
    for (var x = node; x; x = x.parent) {
      var hit = items.filter(function (it) { return it.node === x; })[0];
      if (hit) return hit;
    }
    return null;
  }
  function itemForApp(name) {
    return items.filter(function (it) { return it.app === name || (it.node && it.node.app === name); })[0] || null;
  }

  // ---------- the window: a little desktop of what's in the bin ----------
  var body = document.createElement("div");
  body.className = "bin mini-desktop";

  function render() {
    body.innerHTML = "";
    var head = document.createElement("div");
    head.className = "mini-bar";
    head.innerHTML = '<span class="mini-path">bin</span><span class="mini-count"></span>' +
      '<button type="button" class="mini-btn bin-restore-all">restore everything</button>' +
      '<button type="button" class="mini-btn mini-danger bin-empty">empty bin</button>';
    head.querySelector(".mini-count").textContent = items.length ? items.length + (items.length === 1 ? " item" : " items") : "";
    head.querySelector(".bin-restore-all").hidden = !items.some(canRestore);
    head.querySelector(".bin-restore-all").addEventListener("click", restoreAll);
    head.querySelector(".bin-empty").hidden = !items.length;
    head.querySelector(".bin-empty").addEventListener("click", empty);
    body.appendChild(head);
    var gridEl = document.createElement("div");
    gridEl.className = "mini-grid";
    if (!items.length) gridEl.innerHTML = '<p class="mini-none">The bin is empty.</p>';
    items.forEach(function (it) {
      var cell = document.createElement("div");
      cell.className = "mini-cell";
      var b = document.createElement("button");
      b.type = "button";
      b.className = "mini-icon icon-" + it.glyph;
      b._binItem = it;
      b.innerHTML = TanOS.glyph(it.glyph) + '<span class="mini-label"></span>';
      b.querySelector(".mini-label").textContent = it.name;
      b.setAttribute("aria-label", it.name + " (in the bin)");
      b.addEventListener("click", function () { if (!b._dragged) refuse(it); });
      if (TanOS.dnd) TanOS.dnd.makeDraggable(b, { binItem: it });
      cell.appendChild(b);
      // Phones can't right-click or drag: buttons instead.
      if (phone.matches) {
        var acts = document.createElement("div");
        acts.className = "mini-acts";
        if (canRestore(it)) {
          var r = document.createElement("button");
          r.type = "button"; r.className = "mini-btn"; r.textContent = "restore";
          r.addEventListener("click", function () { restore(it); });
          acts.appendChild(r);
        }
        var f = document.createElement("button");
        f.type = "button"; f.className = "mini-btn mini-danger"; f.textContent = "delete forever";
        f.addEventListener("click", function () { forget(it); });
        acts.appendChild(f);
        cell.appendChild(acts);
      }
      gridEl.appendChild(cell);
    });
    body.appendChild(gridEl);
  }
  if (phone.addEventListener) phone.addEventListener("change", function () { if (win) render(); });

  function open(opener) {
    render();
    win = TanOS.openWindow({ id: "bin", title: "bin", body: body, width: 460, opener: opener, onclose: function () { win = null; } });
    if (win) win.el.classList.add("window-bin", "window-mini");
    return win;
  }

  TanOS.register("bin", { title: "Bin", open: open });

  TanOS.bin = {
    add: function (what, opts) { return binGone ? false : add(what, opts); },
    destroy: destroy,
    // After `rm bin`, there's no bin to put things in (until the page is reloaded).
    isGone: function () { return binGone; },
    addItem: addItem,
    restore: restore,
    forget: forget,
    empty: empty,
    restoreAll: restoreAll,
    canRestore: canRestore,
    open: refuse,
    // Remove things added with a tag (like ransom's coins when its game ends).
    clearTag: function (tag) { items.filter(function (it) { return it.tag === tag; }).forEach(forget); },
    // If this path or app is in the bin, say so (and offer to restore it): returns true.
    refusesPath: function (path) {
      var node = fs.resolveAny(path);
      if (!node || !fs.inBin(node)) return false;
      var it = itemForNode(node);
      if (it) refuse(it);
      return true;
    },
    refusesApp: function (name) {
      var it = itemForApp(name);
      if (it) { refuse(it); return true; }
      return binnedApps.has(name);
    },
    has: function (key) {
      if (key.charAt(0) === "~") { var node = fs.resolveAny(key); return !!node && fs.inBin(node); }
      return binnedApps.has(key);
    }
  };

  if (TanOS.addCommand) {
    TanOS.addCommand("bin", { help: "open the bin", run: function () { TanOS.apps.bin.open(); } });
  }
})();
