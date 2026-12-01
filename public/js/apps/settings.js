// Settings app: wallpaper and screensaver. (TanOS is always dark; the Matrix theme comes from the terminal.) Choices are saved in the visitor's
// browser (see settings.js) and take effect straight away.
(function () {
  "use strict";

  var S = TanOS.settings;
  var win = null;

  var DELAYS = [[1, "1 min"], [2, "2 min"], [5, "5 min"], [10, "10 min"], [0, "never"]];

  var body = document.createElement("div");
  body.className = "settings";

  function section(title, inner) {
    return '<section class="set-section"><h2 class="set-title">' + title + "</h2>" + inner + "</section>";
  }

  function choices(name, list) {
    return '<div class="set-choices" role="group" aria-label="' + name + '">' +
      list.map(function (c) {
        return '<button type="button" class="set-choice" data-' + name + '="' + c[0] + '">' + c[1] + "</button>";
      }).join("") + "</div>";
  }

  var MW = S.matrix.wallpaper, MS = TanOS.matrixScreensaver;
  body.innerHTML =
    '<p class="set-welcome"></p>' +
    section("wallpaper",
      '<div class="wp-grid" role="group" aria-label="wallpaper">' +
        S.wallpapers.map(function (w) {
          return '<button type="button" class="wp-pick" data-pick="' + w[0] + '">' +
            '<span class="wp-swatch" data-wp="' + w[0] + '"></span><span class="wp-name">' + w[1] + "</span></button>";
        }).join("") +
        // The Matrix's own, last, and only shown while in the Matrix.
        '<button type="button" class="wp-pick set-matrix-only" data-mpick="' + MW[0] + '" hidden>' +
          '<span class="wp-swatch" data-wp="' + MW[0] + '"></span><span class="wp-name">' + MW[1] + "</span></button>" +
      "</div>") +
    section("screensaver",
      '<div class="set-savers" role="group" aria-label="screensaver">' +
        TanOS.screensavers.map(function (s) {
          return '<div class="set-saver"><button type="button" class="set-choice" data-saver="' + s[0] + '">' + s[1] + "</button>" +
            '<button type="button" class="set-preview" data-preview="' + s[0] + '" aria-label="Preview ' + s[1] + '">▶ try</button></div>';
        }).join("") +
        '<div class="set-saver set-matrix-only" hidden><button type="button" class="set-choice" data-msaver="' + MS[0] + '">' + MS[1] + "</button>" +
          '<button type="button" class="set-preview" data-preview="' + MS[0] + '" aria-label="Preview ' + MS[1] + '">▶ try</button></div>' +
      "</div>" +
      '<p class="set-label">starts after</p>' + choices("delay", DELAYS));

  // Mark the current choice in each group. In the Matrix, only the Matrix's own wallpaper and
  // screensaver show as chosen and everything else is switched off until you exit it.
  function render() {
    var matrix = S.inMatrix();
    var current = {
      pick: S.get("wallpaper"), saver: S.get("saver"), delay: String(S.get("saverDelay"))
    };
    Object.keys(current).forEach(function (k) {
      body.querySelectorAll("[data-" + k + "]").forEach(function (b) {
        b.setAttribute("aria-pressed", !matrix && b.dataset[k] === current[k] ? "true" : "false");
        b.disabled = matrix;
      });
    });
    body.querySelectorAll(".set-preview").forEach(function (b) {
      b.disabled = matrix && b.dataset.preview !== MS[0];
    });
    body.querySelectorAll(".set-matrix-only").forEach(function (el) { el.hidden = !matrix; });
    body.querySelector(".set-welcome").textContent = matrix ? "Welcome to the Matrix" : "Welcome to TanOS";
    body.querySelectorAll("[data-mpick], [data-msaver]").forEach(function (b) { b.setAttribute("aria-pressed", matrix ? "true" : "false"); });
  }

  body.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.pick) S.set("wallpaper", b.dataset.pick);
    else if (b.dataset.saver) S.set("saver", b.dataset.saver);
    else if (b.dataset.delay) S.set("saverDelay", +b.dataset.delay);
    else if (b.dataset.preview) TanOS.showScreensaver(b.dataset.preview);
    render();
  });

  S.on(render);

  function open(opener) {
    render();
    win = TanOS.openWindow({
      id: "settings",
      title: "settings",
      body: body,
      width: 560,
      opener: opener,
      onclose: function () { win = null; }
    });
    return win;
  }

  TanOS.register("settings", { title: "Settings", open: open });

  if (TanOS.addCommand) {
    TanOS.addCommand("settings", {
      help: "change the wallpaper and screensaver",
      run: function () { TanOS.apps.settings.open(); }
    });
  }
})();
