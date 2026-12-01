// Smaller screens: TanOS shrinks in proportion, as if the browser were zoomed out, so a laptop
// half the size of a big monitor still gets the same desktop, just smaller (instead of the same
// text size with half the room). 1280 x 800 or bigger is full size; below that everything
// scales down (never below 65%). Phones (and anything with only a touch screen) keep their own
// layout instead.
//
// How: CSS zoom on the whole page. The page then lays itself out as if the screen were bigger,
// but the browser still reports the mouse and hit-tests in real screen pixels. So the few
// browser functions that mix the two are converted here, once, and the rest of TanOS never
// has to know: mouse positions, element positions and "what's at this point" all come back in
// TanOS's own (zoomed) pixels. For the size of the visible page in those pixels, use
// TanOS.viewport() (innerWidth / innerHeight stay in screen pixels).
(function () {
  "use strict";

  var BASE_W = 1280, BASE_H = 800, MIN = 0.65;
  var phone = window.matchMedia("(max-width: 640px)");
  var mouse = window.matchMedia("(pointer: fine)");
  var root = document.documentElement;
  var z = 1;

  TanOS.zoom = function () { return z; };
  TanOS.viewport = function () { return { w: window.innerWidth / z, h: window.innerHeight / z }; };
  if (!("zoom" in root.style)) return;   // (an old browser: everything stays full size)
  // (innerWidth / innerHeight are always the real window size, in screen pixels.)
  function screenW() { return window.innerWidth; }
  function screenH() { return window.innerHeight; }

  function apply() {
    var next = 1;
    if (!phone.matches && mouse.matches) {
      next = Math.min(1, screenW() / BASE_W, screenH() / BASE_H);
      next = Math.max(MIN, Math.round(next * 100) / 100);
    }
    if (next === z) return;
    z = next;
    root.style.zoom = z === 1 ? "" : z;
  }

  // ---------- converting between screen pixels and TanOS's pixels ----------
  function wrapGetter(proto, prop, fn) {
    var d = Object.getOwnPropertyDescriptor(proto, prop);
    if (!d || !d.get) return;
    Object.defineProperty(proto, prop, {
      configurable: true, enumerable: d.enumerable,
      get: function () { return fn(d.get.call(this)); }
    });
  }
  function toPage(v) { return z === 1 ? v : v / z; }

  // Mouse, pointer and touch positions.
  ["clientX", "clientY", "pageX", "pageY", "x", "y"].forEach(function (p) { wrapGetter(MouseEvent.prototype, p, toPage); });
  if (window.Touch) ["clientX", "clientY", "pageX", "pageY"].forEach(function (p) { wrapGetter(Touch.prototype, p, toPage); });

  // Where things are on the screen.
  function scaleRect(r) {
    return z === 1 ? r : new DOMRect(r.x / z, r.y / z, r.width / z, r.height / z);
  }
  var gbcr = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function () { return scaleRect(gbcr.call(this)); };

  // What's at a point.
  var efp = Document.prototype.elementFromPoint;
  Document.prototype.elementFromPoint = function (x, y) { return efp.call(this, x * z, y * z); };
  var efps = Document.prototype.elementsFromPoint;
  if (efps) Document.prototype.elementsFromPoint = function (x, y) { return efps.call(this, x * z, y * z); };

  apply();
  // (Registered before every other script's resize handler, so they all see the new size.)
  window.addEventListener("resize", apply);
  if (phone.addEventListener) { phone.addEventListener("change", apply); mouse.addEventListener("change", apply); }
})();
