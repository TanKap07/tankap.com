// Pretend file system shared by the desktop, Files, Reader and the terminal.
// Files come from the <article data-path="..."> elements in index.html; apps and hidden
// folders are added here.
(function () {
  "use strict";

  function makeDir(name, parent, hidden) {
    return { type: "dir", name: name, parent: parent || null, children: [], hidden: !!hidden };
  }

  var root = makeDir("~", null);

  function child(dir, name) {
    for (var i = 0; i < dir.children.length; i++) {
      if (dir.children[i].name === name) return dir.children[i];
    }
    return null;
  }

  // Create (or find) every folder along a path like "projects/sub".
  function ensureDir(parts) {
    var dir = root;
    parts.forEach(function (part) {
      var next = child(dir, part);
      if (!next) {
        next = makeDir(part, dir, part.charAt(0) === ".");
        dir.children.push(next);
      }
      dir = next;
    });
    return dir;
  }

  function addNode(path, node) {
    var parts = path.split("/");
    node.name = parts.pop();
    node.parent = ensureDir(parts);
    node.hidden = node.name.charAt(0) === ".";
    node.parent.children.push(node);
    return node;
  }

  // Full path of a node, e.g. "~/projects/holorepository.md".
  function pathOf(node) {
    var parts = [];
    for (var n = node; n && n.parent; n = n.parent) parts.unshift(n.name);
    return parts.length ? "~/" + parts.join("/") : "~";
  }

  // Resolve a path relative to a folder. Understands ~, /, ., .. and trailing slashes.
  // "/" is treated as home, since home is the whole world in TanOS.
  // Things in the bin (node.binned, see bin.js) don't exist as far as paths are concerned.
  function inBin(node) {
    for (var n = node; n; n = n.parent) if (n.binned) return true;
    return false;
  }

  function resolve(path, cwd) {
    var found = resolveRaw(path, cwd);
    if (found && inBin(found)) return null;
    return wiped && found !== root ? null : found;
  }

  function resolveRaw(path, cwd) {
    path = String(path || "").trim();
    var node = cwd || root;
    if (path === "" ) return node;
    if (path.charAt(0) === "~" || path.charAt(0) === "/") {
      node = root;
      path = path.replace(/^~?\/*/, "");
    }
    var parts = path.split("/");
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (part === "" || part === ".") continue;
      if (part === "..") { node = node.parent || root; continue; }
      if (node.type !== "dir") return null;
      node = child(node, part);
      if (!node) return null;
    }
    return node;
  }

  function squash(s) { return s.replace(/\s+/g, " ").trim(); }

  // Plain-text contents of a file (what `cat` prints), built block by block so it reads
  // well even while the article is hidden.
  function read(node) {
    if (!node || node.type !== "file") return null;
    if (node.onread) node.onread();
    if (node.text != null) return node.text;
    var blocks = [];
    Array.prototype.forEach.call(node.el.children, function (el) {
      var tag = el.tagName;
      if (tag === "IMG" || el.getAttribute("aria-hidden") === "true") return;   // photo and decorations
      var heading = el.classList.contains("doc-intro") && el.querySelector("h1, h2");
      if (heading) { blocks.push("# " + squash(heading.textContent)); return; }
      if (tag === "UL" || tag === "OL") {
        blocks.push(Array.prototype.map.call(el.children, function (li) { return "- " + squash(li.textContent); }).join("\n"));
      } else if (tag === "PRE") {
        blocks.push(el.textContent.replace(/\s+$/, ""));
      } else if (tag === "NAV") {
        blocks.push(Array.prototype.map.call(el.querySelectorAll("a"), function (a) {
          return squash(a.textContent) + ": " + a.href.replace(/^mailto:/, "");
        }).join("\n"));
      } else {
        var text = squash(el.textContent);
        if (text) blocks.push(tag === "H1" || tag === "H2" ? "# " + text : text);
      }
    });
    return blocks.join("\n\n");
  }

  // After rm -rf / everything is gone until the page is reloaded.
  var wiped = false;

  function list(dir, showHidden) {
    if (wiped || !dir || dir.type !== "dir") return [];
    return dir.children.filter(function (n) { return !n.binned && (showHidden || !n.hidden); });
  }

  // Build the tree from the page's articles.
  document.querySelectorAll("#content > article[data-path]").forEach(function (el) {
    addNode(el.getAttribute("data-path"), { type: "file", el: el });
  });

  // Apps and extra folders that don't have an article of their own.
  // Order matters: this is the order `ls` and the Files app show.
  // The Piano app (its repertoire is shown inside it, not a file).
  root.children.push({ type: "app", name: "piano", app: "piano", parent: root, hidden: false });
  // The resume: a PDF, so `cat` doesn't print the page's text, and it gets a PDF icon.
  var resume = child(root, "Tan_Kap_Resume.pdf");
  if (resume) {
    resume.glyph = "pdf";
    resume.text = "%PDF-1.5\n%\u00e2\u00e3\u00cf\u00d3\n(binary file, 1 page)\n\n" +
      "open Tan_Kap_Resume.pdf to read it, or download it from tankap.com/Tan_Kap_Resume.pdf";
  }
  // Order in ~: about_me.md first, then the resume under it, then the folders, then the other files.
  function group(n) { return n.name === "about_me.md" ? 0 : n === resume ? 1 : n.type === "dir" ? 2 : 3; }
  root.children.sort(function (a, b) { return group(a) - group(b); });

  // Every node gets an id, so things can keep track of it even when it's moved or renamed.
  var uids = 0;
  (function tag(dir) {
    dir.uid = ++uids;
    dir.children.forEach(function (n) { if (n.type === "dir") tag(n); else n.uid = ++uids; });
  })(root);

  // A name that's free in a folder: "name", then "name 2", "name 3"...
  function freeName(dir, name, except) {
    var taken = function (nm) { return dir.children.some(function (c) { return c !== except && c.name === nm; }); };
    if (!taken(name)) return name;
    var dot = name.lastIndexOf("."), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : "";
    for (var i = 2; ; i++) if (!taken(base + " " + i + ext)) return base + " " + i + ext;
  }

  // Can this node go into that folder? (Not into itself, or anything inside it.)
  function canMove(node, dir) {
    if (!node || !dir || dir.type !== "dir" || node === root) return false;
    for (var d = dir; d; d = d.parent) if (d === node) return false;
    return true;
  }

  // Move a node into a folder (nothing is saved: a reload puts everything back). Both folders
  // have to allow changes (perms.js), unless the caller already checked (`checked`).
  function move(node, dir, checked) {
    if (!canMove(node, dir)) return false;
    if (node.parent === dir) return true;
    if (!checked && TanOS.perms && !TanOS.perms.checkChange(node.parent, dir)) return false;
    var from = node.parent.children;
    from.splice(from.indexOf(node), 1);
    node.name = freeName(dir, node.name, node);
    node.parent = dir;
    dir.children.push(node);
    changed();
    return true;
  }

  // A new, empty folder (or null if that folder can't change, see perms.js).
  function mkdir(dir, name) {
    if (TanOS.perms && !TanOS.perms.checkChange(dir)) return null;
    var d = makeDir(freeName(dir, name || "untitled folder"), dir);
    d.uid = ++uids;
    dir.children.push(d);
    changed();
    return d;
  }

  // Anyone who shows the file system (the desktop, folder windows, the bin) hears about changes.
  var listeners = [];
  function changed() { listeners.forEach(function (fn) { fn(); }); }

  TanOS.fs = {
    root: root,
    move: move,
    canMove: canMove,
    mkdir: mkdir,
    // Add a ready-made node (like an app file) to a folder.
    attach: function (dir, node) { node.parent = dir; node.uid = ++uids; dir.children.push(node); return node; },
    changed: changed,
    onChange: function (fn) { listeners.push(fn); },
    wipe: function () { wiped = true; },
    isWiped: function () { return wiped; },
    add: addNode,
    resolve: resolve,
    resolveAny: resolveRaw,        // including things in the bin
    inBin: inBin,
    read: read,
    list: list,
    pathOf: pathOf
  };
})();
