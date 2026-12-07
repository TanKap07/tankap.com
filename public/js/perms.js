// Permissions, like Linux: read (r), write (w) and execute (x), changed with `chmod` in the
// terminal. What each one allows:
//            r                    w                                x
//   file     read it (cat, open)  change it (without it, rm asks)  run it (./name)
//   folder   list it (ls, open)   add, move or delete things in it go into it (cd, anything inside)
//   app      read it (cat)        change it (without it, rm asks)  run it (open it)
// Files start as rw-, folders and apps as rwx (ransom starts as rw-: it has to be allowed to
// run). Permissions stay with a thing when it's moved. Nothing is saved: a reload resets them.
(function () {
  "use strict";

  var fs = TanOS.fs;
  var modes = new Map();     // a node, or a desktop app's name (terminal, paint...) -> "rwx"

  // A "thing" is a file-system node, or the name of an app that isn't a file.
  function kind(t) { return typeof t === "string" ? "app" : t.type; }
  function mode(t) {
    if (modes.has(t)) return modes.get(t);
    if (typeof t !== "string" && t.mode0) return t.mode0;
    return kind(t) === "file" ? "rw-" : "rwx";
  }
  function has(t, bit) { return mode(t).indexOf(bit) !== -1; }

  // The node of an app that's also a file (piano, ransom), or just its name.
  function appThing(name) {
    var found = null;
    (function walk(dir) {
      dir.children.forEach(function (n) {
        if (found) return;
        if (n.app === name) found = n;
        else if (n.type === "dir") walk(n);
      });
    })(fs.root);
    return found || name;
  }

  // The outermost folder on the way to a thing that can't be gone into (no x), if any.
  // Apps that aren't files live in ~.
  function closedDir(t) {
    var hit = null;
    var d = typeof t === "string" ? fs.root : t.parent;
    if (typeof t === "string" && !has(fs.root, "x")) return fs.root;
    for (; d; d = d.parent) if (!has(d, "x")) hit = d;
    return hit;
  }

  // What a thing needs to be opened: a file to be read, a folder to be listed and gone into,
  // an app to be run.
  function needs(t) { var k = kind(t); return k === "file" ? "r" : k === "dir" ? "rx" : "x"; }
  function missing(t, bits) { return bits.split("").filter(function (b) { return !has(t, b); }).join(""); }
  function canOpen(t) { return !closedDir(t) && !missing(t, needs(t)); }
  function canRead(t) { return !closedDir(t) && has(t, "r"); }
  // Can things be added to, moved out of or deleted from this folder?
  function canChange(dir) { return !closedDir(dir) && has(dir, "x") && has(dir, "w"); }

  // How chmod would name it from ~.
  function nameOf(t) {
    if (typeof t === "string") return t;
    if (t === fs.root) return "~";
    return t.parent === fs.root ? t.name : fs.pathOf(t);
  }
  var WORD = { r: "read", w: "write", x: "execute" };
  function bitsText(bits) { return bits.split("").map(function (b) { return b + " (" + WORD[b] + ")"; }).join(" and "); }

  // The "permission denied" warning (one at a time).
  function denyOpen(t) {
    var dir = closedDir(t), name = typeof t === "string" ? t : t.name;
    if (!dir && t.denyOpen) return t.denyOpen();          // (ransom explains itself)
    var bits = dir ? "x" : missing(t, needs(t)), who = dir || t;
    TanOS.alert({
      id: "noexec",
      title: "permission denied",
      heading: "“" + name + "” can’t be opened.",
      text: dir ? "It’s inside “" + nameOf(dir) + "”, which can’t be gone into: its x (execute) permission is off."
                : "Its " + bitsText(bits) + " permission" + (bits.length > 1 ? "s are" : " is") + " off.",
      note: "To allow it again: chmod +" + bits + " " + nameOf(who)
    });
  }
  function denyChange(dir) {
    var closed = closedDir(dir), bits = closed ? "x" : missing(dir, "wx"), who = closed || dir;
    TanOS.alert({
      id: "noexec",
      title: "permission denied",
      heading: "Nothing in “" + nameOf(dir) + "” can change.",
      text: closed ? "It’s inside “" + nameOf(closed) + "”, which can’t be gone into: its x (execute) permission is off."
                   : "Its " + bitsText(bits) + " permission" + (bits.length > 1 ? "s are" : " is") + " off, so nothing can be added, moved or deleted in it.",
      note: "To allow it again: chmod +" + bits + " " + nameOf(who)
    });
  }

  // Desktop icons of things that can't be opened get a yellow warning sign.
  function markIcons() {
    document.querySelectorAll(".icon").forEach(function (b) {
      var t = b._node || (b.dataset.target && TanOS.apps[b.dataset.target] ? appThing(b.dataset.target) : null);
      b.classList.toggle("noexec", !!t && !t.ownMark && !canOpen(t));
    });
  }
  // (After the desktop has caught up with a move.)
  fs.onChange(function () { setTimeout(markIcons, 0); });

  TanOS.perms = {
    appThing: appThing,
    mode: mode,
    has: has,
    setMode: function (t, m) { modes.set(t, m); markIcons(); },
    closedDir: closedDir,
    canOpen: canOpen,
    canRead: canRead,
    canChange: canChange,
    nameOf: nameOf,
    markIcons: markIcons,
    // Can this be opened? If not, explain why and return false.
    checkOpen: function (t) { if (canOpen(t)) return true; denyOpen(t); return false; },
    checkApp: function (name) { return TanOS.perms.checkOpen(appThing(name)); },
    // Can these folders change? If not, explain why and return false.
    checkChange: function () {
      for (var i = 0; i < arguments.length; i++) {
        var dir = arguments[i];
        if (dir && !canChange(dir)) { denyChange(dir); return false; }
      }
      return true;
    }
  };
})();
