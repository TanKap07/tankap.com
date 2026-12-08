// Start-up: runs last, once the core and all apps have loaded.
(function () {
  "use strict";

  function iconFor(node) {
    TanOS.addIcon({ node: node, name: node.name + (node.type === "dir" ? "/" : ""), kind: node.glyph || node.type });
  }

  // Desktop icons, filling each column from the top: settings, the bin, the terminal and
  // about_me.md first, then every other visible file and folder in ~ (hidden ones stay hidden), then the
  // other apps. (Files opens on its own when you click a folder.)
  var apps = {
    terminal: function (btn) { TanOS.apps.terminal.open(btn); },
    settings: function (btn) { TanOS.apps.settings.open(btn); },
    calculator: function (btn) { TanOS.apps.calculator.open(btn); },
    paint: function (btn) { TanOS.apps.paint.open(btn); },
    bin: function (btn) { TanOS.apps.bin.open(btn); },
    notes: function (btn) { TanOS.apps.notes.open(btn); },
    physics: function (btn) { TanOS.apps.physics.open(btn); }
  };
  // Settings, the bin and the terminal are fixed: they can't be dragged anywhere or deleted
  // (only `rm` in the terminal can bin settings or the terminal).
  var FIXED = { settings: true, bin: true, terminal: true };
  function appIcon(name) { TanOS.addIcon({ name: name, kind: name, target: name, open: apps[name], fixed: FIXED[name] }); }

  var about = TanOS.fs.resolve("about_me.md");
  appIcon("settings");
  appIcon("bin");
  appIcon("terminal");
  if (about) iconFor(about);
  var ransom = null;
  TanOS.fs.list(TanOS.fs.root).forEach(function (n) {
    if (n.app === "ransom") ransom = n;
    else if (n !== about) iconFor(n);
  });
  appIcon("calculator");
  appIcon("paint");
  appIcon("notes");
  appIcon("physics");
  // ransom looks suspicious until it's allowed to run (see apps/ransom.js), and it starts
  // in the bin, so nobody stumbles on it by accident.
  if (ransom) iconFor(ransom);
  // From now on the file and folder icons follow whatever is in ~ (set up before anything goes
  // in the bin, so the desktop always agrees with it).
  TanOS.fs.onChange(TanOS.syncDesktop);
  if (ransom && TanOS.bin) TanOS.bin.add({ node: ransom }, true);
  TanOS.syncDesktop();

  // Anything that wants to run once the desktop is ready.
  (TanOS.whenBooted || []).forEach(function (fn) { fn(); });

  // Remember the link the visitor arrived with before any window changes the address bar.
  // A reload is a fresh start, though: the address bar only holds whatever window was last
  // focused, so it shouldn't reopen it. Real shared links (new visits) still open their file.
  var nav = window.performance && performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
  var reloaded = nav ? nav.type === "reload" : false;
  var startHash = reloaded ? "" : location.hash;

  // Visitors land on about_me.md so they see who this is straight away. If they followed a
  // link to a specific file or folder, that opens on top.
  TanOS.openPath("about_me.md");
  TanOS.openFromUrl(startHash);
})();
