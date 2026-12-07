// Right-click menus, depending on what's under the pointer: the desktop, an icon (on the
// desktop, in a folder or in the bin), a folder window, a window's title bar, a sticky note,
// Paint's canvas, the terminal. Anywhere else (like the text of a document) keeps the
// browser's own menu, so copying still works.
// On touch screens, press and hold instead. "move to…" is there for phones, which can't drag.
// Keyboard: the menu key or Shift+F10 opens it for what's focused; ↑ ↓ move, Enter chooses, Esc closes.
(function () {
  "use strict";

  var fs = TanOS.fs;
  var S = TanOS.settings;

  var menu = document.createElement("ul");
  menu.className = "ctx-menu";
  menu.setAttribute("role", "menu");
  menu.tabIndex = -1;
  menu.hidden = true;
  document.body.appendChild(menu);

  var items = [], active = -1, returnFocus = null, lastPoint = { x: 0, y: 0 };

  function nextWallpaper() {
    var list = S.wallpapers, i = list.map(function (w) { return w[0]; }).indexOf(S.get("wallpaper"));
    return list[(i + 1) % list.length];
  }

  // A link to a file or folder, for "copy link".
  function linkTo(node) {
    var slug = fs.pathOf(node).replace(/^~\/?/, "").replace(/\.md$/, "");
    return location.origin + location.pathname + (slug ? "#" + slug : "");
  }
  function copy(text) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).catch(function () {});
  }

  // Every folder something could be moved into ("move to…").
  function folders(except) {
    var out = [];
    (function walk(dir) {
      if (dir.binned || dir.hidden) return;
      if (fs.canMove(except, dir) && dir !== except.parent) out.push(dir);
      dir.children.forEach(function (c) { if (c.type === "dir") walk(c); });
    })(fs.root);
    return out;
  }
  function moveToMenu(node) {
    return function () {
      var list = folders(node).map(function (dir) {
        return { label: dir === fs.root ? "~ (desktop)" : fs.pathOf(dir), run: function () { fs.move(node, dir); } };
      });
      if (!list.length) list = [{ label: "nowhere else to go", run: function () {} }];
      open(lastPoint.x, lastPoint.y, [{ label: "move " + node.name + " to:", heading: true }].concat(list));
    };
  }

  // Common entries for a file or folder (wherever its icon is).
  function nodeEntries(node, openIt) {
    var list = [{ label: "open", run: openIt }];
    if (node.type === "dir") list.push({ label: "open in new window", run: function () { TanOS.openers.dir(node); } });
    list.push({ label: "move to…", run: moveToMenu(node) });
    if (node.parent !== fs.root) list.push({ label: "move to desktop", run: function () { fs.move(node, fs.root); } });
    list.push({ label: "copy link", run: function () { copy(linkTo(node)); } });
    if (!TanOS.bin.isGone()) list.push(null, { label: "move to bin", danger: true, run: function () { TanOS.bin.add({ node: node }); } });
    return list;
  }

  // What to offer for this element, or null for the browser's own menu.
  function contextFor(el) {
    if (TanOS.locked) return [];                       // nothing while ransom has things locked

    // An icon in the bin's window.
    var mi = el.closest(".mini-icon");
    if (mi && mi._binItem) {
      var it = mi._binItem;
      var list = [{ label: "open", run: function () { TanOS.bin.open(it); } }];
      if (TanOS.bin.canRestore(it)) list.push({ label: "restore", run: function () { TanOS.bin.restore(it); } });
      list.push(null, { label: "delete forever", danger: true, run: function () { TanOS.bin.forget(it); } });
      return list;
    }
    // An icon in a folder window.
    if (mi && mi._node) return nodeEntries(mi._node, function () { mi.click(); });

    // An icon on the desktop.
    var icon = el.closest(".icon");
    if (icon) {
      if (icon.classList.contains("icon-bin")) {
        return [{ label: "open", run: function () { icon.click(); } },
                { label: "restore everything", run: function () { TanOS.bin.restoreAll(); } },
                null, { label: "empty bin", danger: true, run: function () { TanOS.bin.empty(); } }];
      }
      // One of several selected icons (select.js): for all of them at once.
      var group = TanOS.selection && icon.parentNode.classList.contains("selected") ? TanOS.selection.items() : [];
      if (group.length > 1 && !TanOS.bin.isGone()) {
        var movable = group.filter(function (it) { var b = it.querySelector(".icon"); return !b.dataset.fixed && !b.classList.contains("icon-bin"); });
        return [{ label: "move " + movable.length + " items to bin", danger: true, run: function () {
          movable.forEach(function (it) { var b = it.querySelector(".icon"); TanOS.bin.add(b._node ? { node: b._node } : { app: b.dataset.key }); });
        } }, { label: "deselect", run: function () { TanOS.selection.clear(); } }];
      }
      if (icon._node) return nodeEntries(icon._node, function () { icon.click(); });
      if (icon.dataset.fixed || TanOS.bin.isGone()) return [{ label: "open", run: function () { icon.click(); } }];   // settings, terminal
      return [{ label: "open", run: function () { icon.click(); } },
              null, { label: "move to bin", danger: true, run: function () { TanOS.bin.add({ app: icon.dataset.key }); } }];
    }

    // A window's title bar.
    var bar = el.closest(".titlebar");
    if (bar) {
      var w = bar.closest(".window");
      var acts = [];
      ["win-min", "win-max", "win-close"].forEach(function (cls) {
        var b = w.querySelector("." + cls);
        if (b && getComputedStyle(b).display !== "none") {
          acts.push({ label: cls === "win-min" ? "minimise" : cls === "win-close" ? "close" : (w.classList.contains("maximized") ? "restore size" : "maximise"), run: function () { b.click(); } });
        }
      });
      return acts.length ? acts : [];
    }

    // The background of a folder window.
    var fw = el.closest(".window-folder");
    if (fw) {
      var win = (TanOS.folderWindows() || []).filter(function (x) { return x.el === fw; })[0];
      if (!win) return null;
      var dir = win.folder, up = fw.querySelector(".mini-up");
      var fl = [{ label: "new folder", run: function () { fs.mkdir(dir); } }];
      if (dir.parent) fl.push({ label: "up to " + (dir.parent === fs.root ? "~" : dir.parent.name), run: function () { up.click(); } });
      fl.push({ label: "open in terminal", run: function () {
        TanOS.apps.terminal.open();
        if (TanOS.runCommand) TanOS.runCommand("cd " + fs.pathOf(dir));
      } });
      fl.push({ label: "copy link", run: function () { copy(linkTo(dir)); } });
      return fl;
    }

    // The background of the bin's window.
    if (el.closest(".window-bin")) return [{ label: "restore everything", run: function () { TanOS.bin.restoreAll(); } },
      null, { label: "empty bin", danger: true, run: function () { TanOS.bin.empty(); } }];

    // A sticky note.
    var note = el.closest(".sticky");
    if (note) {
      if (el.closest("textarea") && window.getSelection && String(window.getSelection())) return null;   // copying text
      return [{ label: "change colour", run: function () { note.querySelector(".sticky-color").click(); } },
              null, { label: "delete note", danger: true, run: function () { note.querySelector(".sticky-del").click(); } }];
    }

    // Paint's canvas.
    var paint = el.closest(".paint-canvas") && el.closest(".paint");
    if (paint) {
      var act = function (name) { return function () { paint.querySelector('[data-act="' + name + '"]').click(); }; };
      return [{ label: "undo", run: act("undo") }, { label: "clear", run: act("clear") },
              { label: "new drawing", run: act("new") }, { label: "save", run: act("save") }];
    }

    // The terminal (but not while selecting text in it).
    if (el.closest(".window-terminal .win-body")) {
      if (window.getSelection && String(window.getSelection())) return null;
      return [{ label: "clear", run: function () { TanOS.runCommand("clear"); } },
              { label: "help", run: function () { TanOS.runCommand("help"); } }];
    }

    // Anything else inside a window or in the top bar: the browser's own menu.
    if (el.closest(".window, .topbar, .menu, .ctx-menu, .screensaver")) return null;

    // The empty desktop.
    if (el.closest(".desktop")) {
      var wp = nextWallpaper();
      return [
        { label: "new folder", run: function () {
          var d = fs.mkdir(fs.root);
          if (d) TanOS.desktopGrid.placeAt("n" + d.uid, lastPoint.x, lastPoint.y);
        } },
        { label: "new sticky note", run: function () { TanOS.apps.notes.open(); } },
        { label: "open terminal", run: function () { TanOS.apps.terminal.open(); } },
        { label: "open anything…", hint: "/", run: function () { TanOS.openMenu(); } },
        null,
        { label: "next wallpaper", hint: wp[1], run: function () { S.set("wallpaper", wp[0]); } },
        { label: "start screensaver", run: function () { TanOS.showScreensaver(); } },
        null,
        { label: "settings", run: function () { TanOS.apps.settings.open(); } }
      ];
    }
    return null;
  }

  // ---------- the menu itself ----------
  function render(list) {
    menu.innerHTML = "";
    items = [];
    list.forEach(function (it) {
      var li = document.createElement("li");
      if (!it) {
        li.className = "ctx-sep";
        li.setAttribute("role", "separator");
      } else if (it.heading) {
        li.className = "ctx-heading";
        li.textContent = it.label;
      } else {
        li.className = "ctx-item" + (it.danger ? " ctx-danger" : "");
        li.setAttribute("role", "menuitem");
        li.tabIndex = -1;
        li.innerHTML = '<span class="ctx-label"></span><span class="ctx-hint"></span>';
        li.querySelector(".ctx-label").textContent = it.label;
        li.querySelector(".ctx-hint").textContent = it.hint || "";
        li.addEventListener("click", function () { choose(it); });
        li.addEventListener("pointermove", function () { highlight(items.indexOf(li)); });
        items.push(li);
        li._run = it;
      }
      menu.appendChild(li);
    });
  }

  function highlight(i) {
    active = i;
    items.forEach(function (li, n) { li.classList.toggle("active", n === i); });
    if (items[i]) items[i].focus({ preventScroll: true });
  }

  function choose(it) {
    close(false);
    it.run();
  }

  function open(x, y, list) {
    render(list);
    menu.hidden = false;
    // Keep it on screen.
    var w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.max(4, Math.min(x, TanOS.viewport().w - w - 4)) + "px";
    menu.style.top = Math.max(4, Math.min(y, TanOS.viewport().h - h - 4)) + "px";
    returnFocus = returnFocus && !menu.contains(document.activeElement) ? returnFocus : document.activeElement;
    active = -1;
    menu.focus({ preventScroll: true });
  }

  function close(restore) {
    if (menu.hidden) return;
    menu.hidden = true;
    if (restore !== false && returnFocus && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  }

  // Open the right menu for an element at a point. Returns true if there was one.
  function openFor(el, x, y) {
    var list = contextFor(el);
    if (list === null) return false;
    if (!list.length) return true;          // (locked: nothing, but no browser menu either)
    lastPoint = { x: x, y: y };
    open(x, y, list);
    return true;
  }

  TanOS.openContextMenu = openFor;

  // Right-click (or the menu key).
  document.addEventListener("contextmenu", function (e) {
    if (menu.contains(e.target)) { e.preventDefault(); return; }
    var x = e.clientX, y = e.clientY;
    if (!x && !y) {                             // from the keyboard: next to what's focused
      var r = e.target.getBoundingClientRect();
      x = r.left + Math.min(40, r.width / 2);
      y = r.top + Math.min(40, r.height / 2);
    }
    if (openFor(e.target, x, y)) e.preventDefault();
  });

  // Touch screens: press and hold (without moving) opens the same menu, and the tap that
  // would have followed doesn't count.
  var hold = null, swallowClick = false;
  document.addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "touch") return;
    var el = e.target, x = e.clientX, y = e.clientY;
    if (el.closest(".paint-canvas")) return;    // that's for drawing
    clearTimeout(hold);
    hold = setTimeout(function () {
      if (openFor(el, x, y)) {
        swallowClick = true;
        if (navigator.vibrate) navigator.vibrate(10);
      }
    }, 550);
    var cancel = function (ev) {
      if (ev.type === "pointermove" && Math.abs(ev.clientX - x) + Math.abs(ev.clientY - y) < 10) return;
      clearTimeout(hold);
      document.removeEventListener("pointermove", cancel, true);
      document.removeEventListener("pointerup", cancel, true);
      document.removeEventListener("pointercancel", cancel, true);
    };
    document.addEventListener("pointermove", cancel, true);
    document.addEventListener("pointerup", cancel, true);
    document.addEventListener("pointercancel", cancel, true);
  }, true);
  document.addEventListener("click", function (e) {
    if (!swallowClick) return;
    swallowClick = false;
    if (!menu.contains(e.target)) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  menu.addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      var n = items.length, d = e.key === "ArrowDown" ? 1 : -1;
      highlight(active < 0 ? (d > 0 ? 0 : n - 1) : (active + d + n) % n);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (items[active]) choose(items[active]._run);
    } else if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  });

  // Clicking anywhere else, scrolling, resizing or leaving the page closes it.
  document.addEventListener("pointerdown", function (e) { if (!menu.contains(e.target)) close(false); }, true);
  window.addEventListener("resize", function () { close(false); });
  window.addEventListener("blur", function () { close(false); });
  document.addEventListener("wheel", function (e) { if (!menu.contains(e.target)) close(false); }, { passive: true });
})();
