// `gravity` in the terminal: every desktop icon and window falls to the bottom of the screen
// and piles up. Grab anything and throw it around. `gravity` again floats everything back to
// where it was (so does a reload).
//
// How: each icon and window becomes a box with a position and a speed. Every frame gravity
// pulls the boxes down, they bounce off the edges of the desktop and land on each other. The
// boxes are drawn with a CSS transform on top of where TanOS put them, so switching gravity off
// just takes the transforms away again.
(function () {
  "use strict";

  var G = 2600;                 // px per second per second
  var BOUNCE = 0.3;             // how much speed is left after hitting something
  var FRICTION = 7;             // how fast things stop sliding once they're resting on something
  var MAX_THROW = 3200;         // px per second
  var phone = window.matchMedia("(max-width: 640px)");

  var on = false, bodies = [], frame = 0, last = 0, held = null, justThrown = false;

  // Desktop icons and (on bigger screens) open windows.
  function candidates() {
    var els = Array.prototype.slice.call(document.querySelectorAll(".icons > div:not([hidden])"));
    if (!phone.matches) {
      document.querySelectorAll(".window").forEach(function (w) {
        if (w.closest(".window-ransom, .window-ransom-pop")) return;
        els.push(w);
      });
    }
    return els;
  }
  function usable(el) {
    return el.isConnected && el.getClientRects().length > 0 && !el.classList.contains("maximized") &&
      !el.classList.contains("opening") && !el.classList.contains("closing");
  }

  function bodyFor(el) {
    for (var i = 0; i < bodies.length; i++) if (bodies[i].el === el) return bodies[i];
    return null;
  }
  function add(el) {
    var r = el.getBoundingClientRect();
    var b = {
      el: el,
      // Where the element's offsetParent is on the screen, so x/y can become a transform.
      ox: r.left - el.offsetLeft, oy: r.top - el.offsetTop,
      x: r.left, y: r.top, w: el.offsetWidth, h: el.offsetHeight,
      vx: (Math.random() - 0.5) * 120, vy: 0, rest: false,
      win: el.classList.contains("window")
    };
    b.mass = b.w * b.h;
    bodies.push(b);
    return b;
  }
  function draw(b) {
    b.el.style.transform = "translate(" + (b.x - b.ox - b.el.offsetLeft) + "px," + (b.y - b.oy - b.el.offsetTop) + "px)";
  }

  // ---------- one step of the world ----------
  function step(now) {
    frame = requestAnimationFrame(step);
    var dt = Math.min(0.033, (now - last) / 1000 || 0);
    last = now;

    // New windows join in; closed, minimised or maximised ones leave.
    candidates().forEach(function (el) { if (!bodyFor(el) && usable(el)) add(el); });
    bodies = bodies.filter(function (b) {
      if (usable(b.el)) return true;
      if (b.el.isConnected && !b.el.classList.contains("closing") && !b.el.classList.contains("opening")) b.el.style.transform = "";
      return false;
    });

    var d = TanOS.desktop.getBoundingClientRect();
    var left = d.left, right = d.right, top = d.top, floor = d.bottom;

    bodies.forEach(function (b) {
      b.w = b.el.offsetWidth; b.h = b.el.offsetHeight;
      if (b === held) return;
      b.vy += G * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rest = false;
    });

    // Bump into each other: push apart along the shallower overlap. Something that's resting
    // (on the floor or on something resting) doesn't get pushed down; what's held doesn't move.
    for (var pass = 0; pass < 4; pass++) {
      bodies.forEach(function (b) { if (b !== held) edges(b, left, right, top, floor); });
      bodies.sort(function (a, b) { return (b.y + b.h) - (a.y + a.h); });   // lowest first
      for (var i = 0; i < bodies.length; i++) {
        for (var j = i + 1; j < bodies.length; j++) collide(bodies[i], bodies[j]);
      }
    }

    bodies.forEach(function (b) {
      // A pile taller than the screen overlaps instead of pushing things off the top.
      if (b.y < top) { b.y = top; if (b.vy < 0) b.vy = 0; }
      if (b !== held && b.rest) b.vx *= Math.exp(-FRICTION * dt);
      if (Math.abs(b.vx) < 2) b.vx = 0;
      draw(b);
    });
  }

  function edges(b, left, right, top, floor) {
    if (b.x < left) { b.x = left; b.vx = Math.abs(b.vx) * BOUNCE; }
    if (b.x + b.w > right) { b.x = Math.max(left, right - b.w); b.vx = -Math.abs(b.vx) * BOUNCE; }
    if (b.y < top) { b.y = top; b.vy = Math.abs(b.vy) * BOUNCE; }
    if (b.y + b.h >= floor) {
      b.y = floor - b.h;
      b.vy = b.vy > 200 ? -b.vy * BOUNCE : 0;
      b.rest = true;
    }
  }

  // (a is the lower one.)
  function collide(a, b) {
    var ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    var oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ox <= 0 || oy <= 0) return;
    if (oy <= ox) {
      // One on top of the other.
      var up = a.y < b.y ? a : b, down = up === a ? b : a;
      var downFixed = down === held || down.rest, upFixed = up === held;
      if (upFixed && downFixed) return;
      if (downFixed) { up.y -= oy; land(up, down); }
      else if (upFixed) { down.y += oy; if (down.vy < 0) down.vy = 0; }
      else {
        var share = down.mass / (up.mass + down.mass);
        up.y -= oy * share; down.y += oy * (1 - share);
        var v = (up.vy * up.mass + down.vy * down.mass) / (up.mass + down.mass);
        up.vy = down.vy = v;
      }
    } else {
      // Side by side.
      var l = a.x < b.x ? a : b, r = l === a ? b : a;
      if (l === held) { r.x += ox; r.vx = Math.max(r.vx, 0); return; }
      if (r === held) { l.x -= ox; l.vx = Math.min(l.vx, 0); return; }
      var s = r.mass / (l.mass + r.mass);
      l.x -= ox * s; r.x += ox * (1 - s);
      var avg = (l.vx + r.vx) / 2;
      l.vx = Math.min(l.vx, avg) * BOUNCE; r.vx = Math.max(r.vx, avg) * BOUNCE;
    }
  }
  function land(b, on) {
    var rel = b.vy - (on === held ? 0 : on.vy);
    b.vy = rel > 250 ? on.vy - rel * BOUNCE : (on === held ? 0 : on.vy);
    b.rest = true;
  }

  // ---------- grabbing and throwing ----------
  // While gravity is on, icons and title bars are grabbed here instead of being dragged the
  // usual way. A click that doesn't move still opens things.
  function grabbable(e) {
    var item = e.target.closest(".icons > div");
    if (item) return item;
    var bar = e.target.closest(".titlebar");
    if (bar && !e.target.closest("button")) return bar.closest(".window");
    return null;
  }
  function down(e) {
    if (!on || e.button > 0) return;
    var el = grabbable(e), b = el && bodyFor(el);
    if (!b) return;
    e.stopPropagation();
    if (b.win) {
      e.preventDefault();
      var w = (TanOS.openWindows ? TanOS.openWindows() : []).filter(function (x) { return x.el === el; })[0];
      if (w) TanOS.focusWindow(w);
    }
    var start = { x: e.clientX, y: e.clientY, dx: e.clientX - b.x, dy: e.clientY - b.y, moved: false };
    var trail = [];
    function move(ev) {
      if (!start.moved) {
        if (Math.abs(ev.clientX - start.x) + Math.abs(ev.clientY - start.y) < 6) return;
        start.moved = true;
        held = b;
      }
      b.x = ev.clientX - start.dx;
      b.y = ev.clientY - start.dy;
      b.vx = b.vy = 0;
      trail.push({ x: ev.clientX, y: ev.clientY, t: performance.now() });
      if (trail.length > 6) trail.shift();
    }
    function up() {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      if (!start.moved) return;
      // Thrown: as fast as the pointer was moving at the end.
      var first = trail[0], lastP = trail[trail.length - 1], t = first && (lastP.t - first.t) / 1000;
      if (t > 0 && performance.now() - lastP.t < 80) {
        b.vx = clampV((lastP.x - first.x) / t);
        b.vy = clampV((lastP.y - first.y) / t);
      }
      held = null;
      justThrown = true;                 // (no click on what was thrown)
      setTimeout(function () { justThrown = false; }, 0);
    }
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
  }
  function clampV(v) { return Math.max(-MAX_THROW, Math.min(MAX_THROW, v)); }
  function swallowClick(e) { if (justThrown) { e.stopPropagation(); e.preventDefault(); } }

  // ---------- on and off ----------
  function start() {
    on = true;
    bodies = [];
    document.documentElement.classList.add("gravity");
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("click", swallowClick, true);
    last = performance.now();
    frame = requestAnimationFrame(step);
  }
  // Everything floats back to where it was (or snaps back at once, for ransom).
  function stop(instant) {
    if (!on) return;
    on = false;
    held = null;
    cancelAnimationFrame(frame);
    window.removeEventListener("pointerdown", down, true);
    window.removeEventListener("click", swallowClick, true);
    document.documentElement.classList.remove("gravity");
    bodies.forEach(function (b) {
      var el = b.el;
      if (!instant) {
        el.style.transition = "transform .8s cubic-bezier(.3, 1.3, .5, 1)";
        setTimeout(function () { el.style.transition = ""; }, 850);
      }
      el.style.transform = "";
    });
    bodies = [];
  }

  TanOS.gravity = { isOn: function () { return on; }, off: stop };

  TanOS.addCommand("gravity", {
    help: "make everything fall (gravity again floats it back)",
    run: function () {
      var print = TanOS.shell.print;
      if (TanOS.locked) return print("gravity: not now.", "t-red");
      if (on) {
        stop(false);
        return print("Gravity off. Everything floats back to where it was.", "t-dim");
      }
      print("Turning on gravity…", "t-dim");
      setTimeout(start, 250);
      print("Grab anything and throw it. Type gravity again to undo it.", "t-dim");
    }
  });
})();
