// Settings: wallpaper and screensaver choices, remembered in the visitor's browser.
// TanOS.settings.get("wallpaper"), .set("wallpaper", "dots"), .on(function (key, value) {}).
// In the Matrix theme, the Matrix's own wallpaper and screensaver (digital rain) are used
// instead; the visitor's own choices are kept and come back when they exit the Matrix.
// .current("wallpaper") / .current("saver") give whichever is in use right now.
(function () {
  "use strict";

  var KEY = "tanos-settings";
  var DEFAULTS = {
    wallpaper: "waves",     // see WALLPAPERS
    saver: "stars",         // the starfield; see the screensavers in screensaver.js
    saverDelay: 2           // minutes before the screensaver starts; 0 = never
  };

  // Every wallpaper is a small repeating pattern drawn in CSS (tanos.css), tinted by the theme.
  // Waves is the default and comes first. (A saved one that no longer exists falls back to it.)
  var WALLPAPERS = [
    ["waves", "waves"], ["grid", "grid"], ["dots", "dots"], ["heartbeat", "heartbeat"],
    ["diagonal", "diagonal"], ["plain", "plain"]
  ];
  // Only in the Matrix.
  var MATRIX = { wallpaper: ["rain", "digital rain"], saver: "rain" };
  function inMatrix() { return document.documentElement.dataset.theme === "matrix"; }

  var values = Object.assign({}, DEFAULTS);
  try { Object.assign(values, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
  if (!WALLPAPERS.some(function (w) { return w[0] === values.wallpaper; })) values.wallpaper = DEFAULTS.wallpaper;

  var listeners = [];

  function current(key) {
    if (inMatrix() && key === "wallpaper") return MATRIX.wallpaper[0];
    if (inMatrix() && key === "saver") return MATRIX.saver;
    return values[key];
  }

  function apply(key) {
    if (key === "wallpaper") document.documentElement.dataset.wp = current("wallpaper");
  }

  TanOS.settings = {
    wallpapers: WALLPAPERS,
    matrix: MATRIX,
    inMatrix: inMatrix,
    current: current,
    get: function (key) { return values[key]; },
    set: function (key, value) {
      values[key] = value;
      // Only what differs from the defaults is saved, so a changed default reaches everyone.
      var changed = {};
      Object.keys(values).forEach(function (k) { if (values[k] !== DEFAULTS[k]) changed[k] = values[k]; });
      try { localStorage.setItem(KEY, JSON.stringify(changed)); } catch (e) {}
      apply(key);
      listeners.forEach(function (fn) { fn(key, value); });
    },
    on: function (fn) { listeners.push(fn); }
  };

  apply("wallpaper");

  // Entering or exiting the Matrix swaps the wallpaper (and tells anyone listening).
  new MutationObserver(function () {
    apply("wallpaper");
    listeners.forEach(function (fn) { fn("theme", document.documentElement.dataset.theme); });
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
})();
