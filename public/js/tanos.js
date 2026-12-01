// TanOS core: shared state and start-up. Apps live in /js/apps/ and register themselves here.
(function () {
  "use strict";

  var TanOS = {
    desktop: document.getElementById("desktop"),
    apps: {},

    // Apps call TanOS.register("name", { ... }) from their own file.
    register: function (name, app) {
      // While ransom.exe has locked things (during its game, or for good after losing it),
      // opening an app only shows the "locked" warning (wm.js). An app can say it still works
      // while locked (app.whileLocked), like ransom.exe during its own game.
      var open = app.open;
      app.open = function () {
        if (TanOS.locked && !(app.whileLocked && app.whileLocked())) { TanOS.openWindow({ id: "locked" }); return null; }
        // In the bin? That comes first (bin.js offers to restore it).
        if (TanOS.bin && TanOS.bin.refusesApp(name)) return null;
        // Taken away with chmod -x in the terminal (perms.js)?
        if (TanOS.perms && !TanOS.perms.checkApp(name)) return null;
        return open.apply(app, arguments);
      };
      TanOS.apps[name] = app;
    },

    // Theme: always "dark" (Catppuccin Mocha), or "matrix" (from the terminal) until it's exited
    // or the page is reloaded.
    getTheme: function () {
      return document.documentElement.dataset.theme === "matrix" ? "matrix" : "dark";
    },
    setTheme: function (theme) {
      theme = theme === "matrix" ? "matrix" : "dark";
      document.documentElement.dataset.theme = theme;
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.content = theme === "matrix" ? "#000000" : "#1e1e2e";
      if (TanOS.onThemeChange) TanOS.onThemeChange(theme);
    }
  };

  window.TanOS = TanOS;
})();
