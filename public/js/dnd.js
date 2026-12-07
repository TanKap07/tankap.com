// Drag and drop between the desktop, folder windows and the bin (mouse only; phones use the
// long-press menu's "move to…" instead, see contextmenu.js).
//   - onto a folder's icon, or into a folder's window: moves it into that folder
//   - onto the bin, or into the bin's window: moves it to the bin
//   - onto the empty desktop: moves it to ~ (on the desktop), right where it was dropped
//   - out of the bin onto the desktop or into a folder: restores it there
(function () {
  "use strict";

  var fs = TanOS.fs;
  var phone = window.matchMedia("(max-width: 640px)");

  // What's under a point on the screen, as a place things can be dropped.
  function targetAt(x, y) {
    var el = document.elementFromPoint(x, y);
    if (!el) return { type: "none" };
    var bin = el.closest(".icon-bin, .window-bin");
    if (bin && !(TanOS.bin && TanOS.bin.isGone())) return { type: "bin", el: bin };
    var icon = el.closest(".mini-icon, .icon");
    if (icon && icon._node && icon._node.type === "dir") return { type: "dir", node: icon._node, el: icon };
    var fw = el.closest(".window-folder");
    if (fw) {
      var w = (TanOS.folderWindows ? TanOS.folderWindows() : []).filter(function (x) { return x.el === fw; })[0];
      return w ? { type: "dir", node: w.folder, el: fw } : { type: "none" };
    }
    if (el.closest(".window, .topbar, .sticky, .ctx-menu, .menu, .screensaver")) return { type: "none" };
    return { type: "desktop" };
  }

  // Do it. Returns true if something happened.
  function perform(p, t, x, y) {
    if (p.node) {
      if (t.type === "bin") return TanOS.bin.add({ node: p.node });
      if (t.type === "dir") return t.node !== p.node && t.node !== p.node.parent && fs.canMove(p.node, t.node) && fs.move(p.node, t.node);
      if (t.type === "desktop" && p.node.parent !== fs.root) {
        if (!fs.move(p.node, fs.root)) return false;
        TanOS.desktopGrid.placeAt("n" + p.node.uid, x, y);
        return true;
      }
      return false;
    }
    if (p.app) return t.type === "bin" ? TanOS.bin.add({ app: p.app }) : false;   // apps stay on the desktop
    if (p.binItem) {
      var it = p.binItem;
      if (t.type === "dir" && it.node) return TanOS.bin.restore(it, { dir: t.node });
      if (t.type === "desktop") return TanOS.bin.restore(it, { x: x, y: y });
      return false;
    }
    return false;
  }

  // While dragging: light up whatever it would land on.
  var lit = null;
  function light(t, p) {
    var el = t && t.el && (t.type === "bin" || t.type === "dir") ? t.el : null;
    if (el && p && p.node && t.node === p.node) el = null;
    if (el === lit) return;
    if (lit) lit.classList.remove("drop-target");
    lit = el;
    if (lit) lit.classList.add("drop-target");
  }

  // A desktop icon was dragged and let go at (x, y): if it landed on a folder, a folder window or
  // the bin, deal with it and return true (otherwise the desktop just moves it to another spot).
  function dropFromDesktop(btn, x, y) {
    light(null);
    if (btn.classList.contains("icon-bin")) return false;
    var item = btn.parentNode;
    item.style.pointerEvents = "none";          // look underneath the icon being dragged
    var t = targetAt(x, y);
    item.style.pointerEvents = "";
    if (t.type === "desktop" || t.type === "none") return false;
    var p = btn._node ? { node: btn._node } : { app: btn.dataset.key };
    return perform(p, t, x, y);
  }

  // Desktop icons call this while they're being dragged, to light up targets.
  function hoverFromDesktop(btn, x, y) {
    var item = btn.parentNode;
    item.style.pointerEvents = "none";
    var t = targetAt(x, y);
    item.style.pointerEvents = "";
    light(t, btn._node ? { node: btn._node } : null);
  }

  // Icons inside windows (folders, the bin): drag a little copy of the icon around.
  function makeDraggable(el, payload) {
    el.addEventListener("pointerdown", function (e) {
      if (phone.matches || e.button > 0 || e.pointerType === "touch") return;
      var start = { x: e.clientX, y: e.clientY }, ghost = null;
      function move(ev) {
        if (!ghost) {
          if (Math.abs(ev.clientX - start.x) + Math.abs(ev.clientY - start.y) < 6) return;
          ghost = el.cloneNode(true);
          ghost.classList.add("drag-ghost");
          ghost.style.width = el.offsetWidth + "px";
          document.body.appendChild(ghost);
          el.classList.add("drag-src");
        }
        ghost.style.left = ev.clientX - el.offsetWidth / 2 + "px";
        ghost.style.top = ev.clientY - 24 + "px";
        light(targetAt(ev.clientX, ev.clientY), payload);
      }
      function up(ev) {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        light(null);
        if (!ghost) return;
        ghost.remove();
        el.classList.remove("drag-src");
        el._dragged = true;                     // that was a drag, not a click
        setTimeout(function () { el._dragged = false; }, 0);
        perform(payload, targetAt(ev.clientX, ev.clientY), ev.clientX, ev.clientY);
      }
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    });
  }

  TanOS.dnd = {
    makeDraggable: makeDraggable,
    dropFromDesktop: dropFromDesktop,
    hoverFromDesktop: hoverFromDesktop,
    targetAt: targetAt,
    light: light,
    perform: perform
  };
})();
