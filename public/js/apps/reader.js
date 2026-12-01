// Reader app: shows .md and .txt files from the file system, nicely formatted.
// One window per file; opening a file that's already open brings its window to the front.
(function () {
  "use strict";

  // Plain-text files that only exist in TanOS (no HTML article) as a document.
  function textView(file) {
    var art = document.createElement("article");
    art.className = "doc doc-plain";
    var pre = document.createElement("pre");
    pre.textContent = file.text;
    file.pre = pre;            // so files whose text changes can refresh
    art.appendChild(pre);
    return art;
  }

  function open(path, opener) {
    var file = TanOS.fs.resolve(path);
    if (!file || file.type !== "file") return null;
    var full = TanOS.fs.pathOf(file);
    if (file.onread) file.onread();
    if (file.pre) file.pre.textContent = file.text;

    // The window body: a faint path line, then the file's own content.
    var body = file.readerBody;
    if (!body) {
      body = document.createElement("div");
      body.className = "reader";
      var crumb = document.createElement("div");
      crumb.className = "reader-path";
      crumb.textContent = full;
      body.appendChild(crumb);
      body.appendChild(file.el || textView(file));
      // A file with a download button (the resume) gets it in the path bar, on the right.
      var dl = file.el && file.el.querySelector(".pdf-download");
      if (dl) { crumb.classList.add("has-download"); crumb.appendChild(dl); }
      file.readerBody = body;
    }

    return TanOS.openWindow({
      id: "reader:" + full,
      title: file.name,
      path: full,
      body: body,
      width: file.glyph === "pdf" ? 760 : 580,      // (the resume's pages need the room)
      opener: opener
    });
  }

  TanOS.register("reader", { title: "Reader", open: open });

  // Open whatever a path points to. Files go to the Reader; folders and apps get their own
  // handlers as those apps arrive.
  // Apps can also claim paths of their own first (see TanOS.routes, e.g. the Piano's old "piano/repertoire").
  TanOS.routes = TanOS.routes || [];
  TanOS.openPath = function (path, opener) {
    for (var i = 0; i < TanOS.routes.length; i++) {
      var won = TanOS.routes[i](String(path).replace(/^~\/?/, "").replace(/\/+$/, ""), opener);
      if (won) return won;
    }
    // In the bin? Say so (and offer to restore it) before anything else.
    if (TanOS.bin && TanOS.bin.refusesPath(path)) return null;
    var node = TanOS.fs.resolve(path);
    if (!node) return null;
    // Taken away with chmod -x (perms.js)? A blocked folder blocks everything inside it.
    if (TanOS.perms && !TanOS.perms.checkPath(TanOS.fs.pathOf(node))) return null;
    if (node.type === "file") return open(path, opener);
    var handler = TanOS.openers && TanOS.openers[node.type];
    return handler ? handler(node, opener) : null;
  };

  // Links between files: <a data-open="projects/holorepository.md"> opens that file in TanOS.
  // Without JavaScript the same link just jumps to that section of the page.
  document.addEventListener("click", function (e) {
    var link = e.target.closest("a[data-open]");
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    if (TanOS.openPath(link.getAttribute("data-open"), link)) e.preventDefault();
  });
})();
