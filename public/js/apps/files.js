// Folders: each folder opens in its own window as a little desktop of icons (like a Mac).
// Click an icon to open it (a folder opens right there, in the same window; [..] goes back up).
// Drag icons between folder windows, onto folder icons, onto the desktop or into the bin
// (dnd.js); right-click for more (contextmenu.js). On phones, long-press for the same menu.
(function () {
  "use strict";

  var fs = TanOS.fs;
  var windows = [];          // open folder windows

  function nodeLabel(node) { return node.name + (node.type === "dir" ? "/" : ""); }

  function render(win) {
    var dir = win.folder, body = win.body;
    var path = fs.pathOf(dir);
    win.setTitle(path === "~" ? "~ (home)" : dir.name + "/");
    win.setPath(path);
    body.innerHTML = "";
    var bar = document.createElement("div");
    bar.className = "mini-bar";
    bar.innerHTML = '<button type="button" class="mini-btn mini-up" aria-label="Up one folder">[..]</button>' +
      '<span class="mini-path"></span><span class="mini-count"></span>';
    bar.querySelector(".mini-path").textContent = path;
    var up = bar.querySelector(".mini-up");
    up.disabled = !dir.parent;
    up.addEventListener("click", function () { if (dir.parent && TanOS.perms.checkOpen(dir.parent)) go(win, dir.parent); });
    var items = fs.list(dir);
    bar.querySelector(".mini-count").textContent = items.length + (items.length === 1 ? " item" : " items");
    body.appendChild(bar);

    var grid = document.createElement("div");
    grid.className = "mini-grid";
    grid.setAttribute("role", "list");
    if (!items.length) grid.innerHTML = '<p class="mini-none">This folder is empty. Drag things in here.</p>';
    items.forEach(function (node) {
      var cell = document.createElement("div");
      cell.className = "mini-cell";
      cell.setAttribute("role", "listitem");
      var b = document.createElement("button");
      b.type = "button";
      b.className = "mini-icon icon-" + (node.glyph || node.type);
      b._node = node;
      b.innerHTML = TanOS.glyph(node.glyph || node.type) + '<span class="mini-label"></span>';
      b.querySelector(".mini-label").textContent = nodeLabel(node);
      b.setAttribute("aria-label", "Open " + nodeLabel(node));
      b.addEventListener("click", function () {
        if (b._dragged) return;
        if (node.type === "dir") { if (TanOS.perms.checkOpen(node)) go(win, node); }
        else TanOS.openPath(fs.pathOf(node), b);
      });
      if (TanOS.dnd) TanOS.dnd.makeDraggable(b, { node: node });
      cell.appendChild(b);
      grid.appendChild(cell);
    });
    body.appendChild(grid);
  }

  function go(win, dir) {
    win.folder = dir;
    render(win);
  }

  // Open a folder (or bring its window to the front if it's already open somewhere).
  function open(dir, opener) {
    dir = dir && dir.type === "dir" ? dir : fs.root;
    var already = windows.filter(function (w) { return w.folder === dir; })[0];
    if (already) { TanOS.focusWindow(already); return already; }
    var body = document.createElement("div");
    body.className = "files mini-desktop";
    var win = TanOS.openWindow({
      id: "folder:" + dir.uid + ":" + Date.now(),
      title: dir.name,
      path: fs.pathOf(dir),
      body: body,
      width: 480,
      opener: opener,
      onclose: function () { windows.splice(windows.indexOf(win), 1); }
    });
    if (!win) return null;
    win.el.classList.add("window-folder", "window-mini");
    win.folder = dir;
    win.body = body;
    windows.push(win);
    render(win);
    return win;
  }

  // Whenever something moves, is binned or restored, every folder window catches up. A window
  // whose folder went into the bin (or vanished) closes.
  fs.onChange(function () {
    windows.slice().forEach(function (w) {
      if (fs.inBin(w.folder) || (w.folder !== fs.root && !w.folder.parent)) TanOS.closeWindow(w);
      else render(w);
    });
  });

  TanOS.register("files", { title: "Files", open: function (opener) { return TanOS.perms.checkOpen(fs.root) ? open(fs.root, opener) : null; } });
  TanOS.folderWindows = function () { return windows.slice(); };

  // Folders open like this.
  TanOS.openers = TanOS.openers || {};
  TanOS.openers.dir = open;
})();
