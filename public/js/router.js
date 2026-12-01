// Shareable links: tankap.com/#projects/holorepository opens that file, #projects opens the
// folder. The address bar follows whichever window is focused, so any view can be copied.
(function () {
  "use strict";

  var fs = TanOS.fs;
  var home = fs.resolve("about_me.md");   // the default view, so it gets a clean URL

  // "~/projects/holorepository.md" -> "projects/holorepository"
  function slugOf(node) {
    return fs.pathOf(node).replace(/^~\/?/, "").replace(/\.(md|txt)$/, "");
  }

  // Every node in the tree, for matching section ids like #holorepository.
  function walk(dir, out) {
    dir.children.forEach(function (n) {
      out.push(n);
      if (n.type === "dir") walk(n, out);
    });
    return out;
  }

  // Find what a hash points to. Accepts "#projects/holorepository", the same with ".md",
  // folders like "#projects", and the plain section ids used by the no-JavaScript page.
  function find(hash) {
    var h = decodeURIComponent(String(hash || "").replace(/^#\/?/, "")).replace(/\/+$/, "");
    if (!h) return null;
    // Hidden things stay hidden: they can't be opened from a link.
    if (h.split("/").some(function (part) { return part.charAt(0) === "."; })) return null;
    var tries = [h, h + ".md", h + ".txt"];
    // Old names: about.md is now about_me.md, and contact details moved into it too.
    if (/^(about|contact)(\.md|\.txt)?$/.test(h)) tries.push("about_me.md");
    for (var i = 0; i < tries.length; i++) {
      // (Things in the bin are found too, so opening them can say they're in the bin.)
      var node = fs.resolveAny(tries[i]);
      if (node && node !== fs.root) return node;
    }
    var all = walk(fs.root, []);
    for (var j = 0; j < all.length; j++) {
      if (all[j].el && all[j].el.id === h) return all[j];
    }
    return null;
  }

  // Called by the window manager whenever focus changes (null = just the desktop).
  TanOS.syncUrl = function (win) {
    var base = location.pathname + location.search;
    var url = base;
    if (win && win.path) {
      var node = fs.resolve(win.path);
      // Hidden files never show up in the address bar.
      var hidden = /(^|\/)\./.test(fs.pathOf(node || fs.root).replace(/^~\/?/, ""));
      if (node && node !== home && node !== fs.root && !hidden) url += "#" + slugOf(node);
    }
    if (url !== base + location.hash) history.replaceState(history.state, "", url);
  };

  // Open whatever a hash (default: the current URL's) points to. Returns true if it opened something.
  TanOS.openFromUrl = function (hash) {
    var h = decodeURIComponent(String(hash == null ? location.hash : hash).replace(/^#\/?/, "")).replace(/\/+$/, "");
    // Links an app claims for itself (like the Piano's old #piano/repertoire) come first.
    var routes = TanOS.routes || [];
    for (var i = 0; h && i < routes.length; i++) if (routes[i](h)) return true;
    var node = find(hash == null ? location.hash : hash);
    if (!node) return false;
    return !!TanOS.openPath(fs.pathOf(node));
  };

  // Someone edits the URL or follows a link to another file while TanOS is open.
  window.addEventListener("hashchange", function () {
    if (TanOS.historyBusy) return;   // TanOS stepping back through its own windows
    TanOS.openFromUrl();
  });
})();
