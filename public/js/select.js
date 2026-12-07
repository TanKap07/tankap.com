// Selecting several desktop icons at once (mouse only): hold the right (or left) mouse button
// on an empty part of the desktop and drag a box over them. Then drag any one of them and the
// rest come along: onto another spot, into a folder or into the bin (icons.js). Right-click one
// for "move N items to bin". Click the empty desktop to let go of the selection.
// A right-click that doesn't drag still opens the desktop's menu (contextmenu.js).
(function () {
  "use strict";

  var phone = window.matchMedia("(max-width: 640px)");
  var grid = TanOS.desktop.querySelector(".icons");
  var box = document.createElement("div");
  box.className = "select-box";
  box.hidden = true;
  box.setAttribute("aria-hidden", "true");
  TanOS.desktop.appendChild(box);

  var drag = null;              // { x, y, button, moved }
  var blockMenu = false;        // the browser's right-click menu, while a right-drag might start

  function selectedItems() {
    return Array.prototype.filter.call(grid.children, function (it) {
      return it.classList.contains("selected") && !it.hidden && it.isConnected;
    });
  }
  function clear() { selectedItems().forEach(function (it) { it.classList.remove("selected"); }); }

  // Is this the empty desktop (not an icon, a window, a note...)?
  function emptyDesktop(el) { return el === TanOS.desktop || el === grid; }

  function update(e) {
    var d = TanOS.desktop.getBoundingClientRect();
    var x1 = Math.min(drag.x, e.clientX), y1 = Math.min(drag.y, e.clientY);
    var x2 = Math.max(drag.x, e.clientX), y2 = Math.max(drag.y, e.clientY);
    box.style.left = (x1 - d.left) + "px";
    box.style.top = (y1 - d.top) + "px";
    box.style.width = (x2 - x1) + "px";
    box.style.height = (y2 - y1) + "px";
    Array.prototype.forEach.call(grid.children, function (it) {
      if (it.hidden) return;
      var r = it.querySelector(".icon").getBoundingClientRect();
      var hit = r.right > x1 && r.left < x2 && r.bottom > y1 && r.top < y2;
      it.classList.toggle("selected", hit);
    });
  }

  TanOS.desktop.addEventListener("pointerdown", function (e) {
    if (phone.matches || e.pointerType === "touch" || TanOS.locked) return;
    if (TanOS.gravity && TanOS.gravity.isOn()) return;    // (everything's falling: nothing to box)
    if (!emptyDesktop(e.target)) {
      // Pressing an icon that isn't selected lets go of the selection.
      var item = e.target.closest(".icons > div");
      if (item && !item.classList.contains("selected")) clear();
      return;
    }
    if (e.button !== 0 && e.button !== 2) return;
    clear();
    drag = { x: e.clientX, y: e.clientY, button: e.button, moved: false, target: e.target };
    if (e.button === 2) blockMenu = true;
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
  });

  function move(e) {
    if (!drag) return;
    if (!drag.moved) {
      if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 6) return;
      drag.moved = true;
      box.hidden = false;
    }
    update(e);
  }

  function up(e) {
    window.removeEventListener("pointermove", move, true);
    window.removeEventListener("pointerup", up, true);
    window.removeEventListener("pointercancel", up, true);
    var d = drag;
    drag = null;
    box.hidden = true;
    if (!d) return;
    // A right-click that didn't drag: the desktop's own menu, as usual.
    if (d.button === 2 && !d.moved && e.type === "pointerup" && TanOS.openContextMenu) {
      TanOS.openContextMenu(d.target, e.clientX, e.clientY);
    }
    // (The browser's menu comes after the button is let go on some systems: still blocked.)
    setTimeout(function () { blockMenu = false; }, 200);
  }

  // The browser's own right-click menu (and TanOS's, which listens for it) waits until we know
  // whether this is a click or a drag.
  window.addEventListener("contextmenu", function (e) {
    if (!blockMenu) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  // Things that move into a folder or the bin aren't selected any more.
  TanOS.fs.onChange(function () { setTimeout(function () { selectedItems(); }, 0); });

  TanOS.selection = {
    items: selectedItems,
    clear: clear,
    // The other selected icons that would come along when this one is dragged.
    others: function (item) {
      if (!item.classList.contains("selected")) return [];
      return selectedItems().filter(function (it) { return it !== item; });
    }
  };
})();
