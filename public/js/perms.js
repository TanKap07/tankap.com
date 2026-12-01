// Permissions: `chmod -x <thing>` in the terminal stops a file, folder or app from opening,
// and `chmod +x <thing>` allows it again. Nothing is saved: a reload allows everything again.
// A blocked folder blocks everything inside it too. Things are named by their path in the
// file system ("~/projects", "~/piano") or, for apps that aren't files, by name ("terminal").
(function () {
  "use strict";

  var fs = TanOS.fs;
  var blocked = new Set();

  // The file-system path of an app that is also a file (like ~/piano), if any.
  function appPath(name) {
    var found = null;
    (function walk(dir) {
      dir.children.forEach(function (n) {
        if (found) return;
        if (n.app === name) found = fs.pathOf(n);
        else if (n.type === "dir") walk(n);
      });
    })(fs.root);
    return found;
  }

  // Blocked itself, or inside a blocked folder?
  function isBlocked(key) {
    if (!key) return false;
    var hit = false;
    blocked.forEach(function (b) {
      if (key === b) hit = true;
      else if (b.charAt(0) === "~" && key.charAt(0) === "~" && (b === "~" || key.indexOf(b + "/") === 0)) hit = true;
    });
    return hit;
  }

  function nameOf(key) { return key.replace(/^~\/?/, "").split("/").pop() || "~"; }

  // Show the "permission denied" warning (one at a time).
  function deny(key) {
    var name = nameOf(key);
    TanOS.alert({
      id: "noexec",
      title: "permission denied",
      heading: "“" + name + "” can’t be opened.",
      text: "Its permission to open was taken away with chmod -x.",
      note: "To allow it again: chmod +x " + name
    });
  }

  // Desktop icons of blocked things are greyed out with a "no" sign.
  function markIcons() {
    document.querySelectorAll(".icon[data-target]").forEach(function (b) {
      var t = b.dataset.target;
      b.classList.toggle("noexec", isBlocked(t) || isBlocked(appPath(t)));
    });
  }

  TanOS.perms = {
    // What `chmod` calls a thing: its path, or an app's name.
    keyFor: function (node, appName) { return node ? fs.pathOf(node) : appName; },
    isBlocked: isBlocked,
    block: function (key) { blocked.add(key); markIcons(); },
    allow: function (key) { blocked.delete(key); markIcons(); },
    // Can this path be opened? If not, explain why and return false.
    checkPath: function (path) {
      if (!isBlocked(path)) return true;
      deny(path);
      return false;
    },
    // Can this app be opened? (By its name, or by its path if it's also a file.)
    checkApp: function (name) {
      var p = appPath(name);
      if (blocked.has(name)) { deny(name); return false; }
      if (p && isBlocked(p)) { deny(p); return false; }
      return true;
    },
    // Special handling for particular files (ransom.exe has its own +x / -x).
    hooks: {}
  };
})();
