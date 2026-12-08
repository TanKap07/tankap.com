// Snow, from the physics app (apps/physics.js): flakes drift down over the desktop and settle on
// whatever they land on (the tops of windows, notes and icons, and the floor), piling up into
// little drifts. Move a window and its snow slides off; wave the pointer and the flakes blow
// about. Turned off, it melts away. Snow works with any world (gravity, zero gravity...).
//
// How: one canvas over the desktop that the pointer passes straight through. Falling flakes are
// dots; settled snow is a height per few pixels along each thing's top edge (and the floor),
// drawn as a white drift that follows the thing around and drops off it when it moves.
(function () {
  "use strict";

  var COL = 3;                     // px per column of settled snow
  var RATE = 0.09;                 // new flakes per second per px of desktop width
  var MAX_FLAKES = 800;
  var DEEP = { floor: 42, window: 16, icon: 7 };   // how deep snow gets before the rest melts
  var phone = window.matchMedia("(max-width: 640px)");
  var desktop = TanOS.desktop;

  var on = false, canvas = null, ctx = null, frame = 0, last = 0, fade = 1, melting = false;
  var W = 0, H = 0, flakes = [], spawn = 0;
  var floor = null;                // snow on the floor: a height per column
  var piles = new Map();           // element -> { l, t, w, h: heights } (snow on its top edge)
  var ledges = [], ledgeAge = 99, colour = "#fff", colourAge = 99;
  var pointer = null;              // { x, y, vx, vy } to blow the flakes around

  // ---------- where snow can land ----------
  // The top edge of every window, note and icon picture, in desktop coordinates.
  function findLedges(d) {
    var out = [];
    function add(el, owner, kind) {
      var r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      out.push({ el: owner, kind: kind, l: r.left - d.left, r: r.right - d.left, t: r.top - d.top });
    }
    desktop.querySelectorAll(":scope > .icons > div:not([hidden]) .icon svg").forEach(function (svg) {
      add(svg, svg.closest(".icons > div"), "icon");
    });
    if (!phone.matches) {
      desktop.querySelectorAll(":scope > .window:not(.minimized), :scope > .stickies > .sticky").forEach(function (el) {
        if (el.style.pointerEvents !== "none") add(el, el, "window");
      });
    }
    return out;
  }

  // Is this spot of a top edge (desktop coordinates) actually on top, not under another window?
  function onTop(el, x, y, d) {
    var hit = document.elementFromPoint(d.left + x, d.top + y + 3);
    return !!hit && el.contains(hit);
  }

  function heights(n) { var h = new Float32Array(Math.max(1, n)); return h; }

  // A flake lands on a row of columns: it builds up there, and slides off to a lower neighbour
  // if it's piling up into a spike. Too deep, and it just melts in.
  function settle(h, i, r, deep) {
    if (i < 0 || i >= h.length) return;
    for (var n = 0; n < 4; n++) {
      if (i > 0 && h[i - 1] < h[i] - 1.5) i--;
      else if (i < h.length - 1 && h[i + 1] < h[i] - 1.5) i++;
      else break;
    }
    if (h[i] < deep) h[i] += r * 0.9;
    if (i > 0) h[i - 1] = Math.max(h[i - 1], h[i] - 2.2);
    if (i < h.length - 1) h[i + 1] = Math.max(h[i + 1], h[i] - 2.2);
  }

  // Snow on something that moved, or went away, falls off it as flakes.
  function shed(p) {
    for (var i = 0; i < p.h.length; i += 2) {
      for (var n = 0; n < p.h[i] / 2.2 && flakes.length < MAX_FLAKES * 1.5; n++) {
        flakes.push({ x: p.l + i * COL, y: p.t - n * 2, vx: (Math.random() - 0.5) * 60, vy: 30 + Math.random() * 60, r: 1 + Math.random() * 1.4, ph: Math.random() * 6 });
      }
    }
  }

  // ---------- each frame ----------
  function tick(now) {
    frame = requestAnimationFrame(tick);
    var dt = Math.min(0.05, Math.max(0, (now - last) / 1000)) * (TanOS.physics.speed ? TanOS.physics.speed() : 1);
    last = now;
    var wind = TanOS.weather ? TanOS.weather.wind() : 0;     // (weather.js: the wind blows it about)
    var d = desktop.getBoundingClientRect();
    var k = (TanOS.zoom ? TanOS.zoom() : 1) * (window.devicePixelRatio || 1);
    if (Math.round(d.width) !== W || Math.round(d.height) !== H || canvas.width !== Math.round(W * k)) {
      W = Math.round(d.width); H = Math.round(d.height);
      canvas.width = Math.round(W * k); canvas.height = Math.round(H * k);
      floor = heights(Math.ceil(W / COL));
      piles.clear();
    }
    if ((colourAge += dt) > 1) {
      colourAge = 0;
      colour = getComputedStyle(document.documentElement).getPropertyValue("--text").trim() || "#fff";
      if (TanOS.getTheme() !== "matrix") colour = "#eef1fb";
    }

    // Where things are now. Snow on anything that moved falls off; snow on anything gone goes.
    if ((ledgeAge += dt) > 0.1) { ledgeAge = 0; ledges = findLedges(d); }
    var now2 = new Map();
    ledges.forEach(function (lg) {
      var r = lg.kind === "icon" ? lg.el.querySelector(".icon svg") : lg.el;
      if (!r || !lg.el.isConnected) return;
      var b = r.getBoundingClientRect();
      var cur = { l: b.left - d.left, t: b.top - d.top, w: b.width };
      lg.dl = cur.l - lg.l; lg.dt = cur.t - lg.t;
      now2.set(lg.el, cur);
    });
    piles.forEach(function (p, el) {
      var cur = now2.get(el);
      if (!cur || Math.abs(cur.l - p.l) > 0.6 || Math.abs(cur.t - p.t) > 0.6 || Math.abs(cur.w - p.w) > 1) {
        shed(p);
        piles.delete(el);
      }
    });

    // New flakes across the top, unless it's melting.
    if (!melting) {
      spawn += RATE * W * dt;
      while (spawn >= 1) {
        spawn--;
        if (flakes.length >= MAX_FLAKES) continue;
        var r = 0.8 + Math.random() * 1.9;
        flakes.push({ x: Math.random() * W, y: -4, vx: 0, vy: 22 + r * 18 + Math.random() * 18, r: r, ph: Math.random() * 6 });
      }
    }

    // Falling: down, swaying, blown by the pointer; landing on the first ledge they cross.
    var t = now / 1000, keep = [];
    flakes.forEach(function (f) {
      if (pointer) {
        var px = pointer.x - d.left, py = pointer.y - d.top, dx = f.x - px, dy = f.y - py, dd = dx * dx + dy * dy;
        if (dd < 90 * 90) { var push = 1 - Math.sqrt(dd) / 90; f.vx += pointer.vx * push * 0.08; f.vy += pointer.vy * push * 0.05; }
      }
      f.vx *= 1 - 1.5 * dt;
      f.vy += ((22 + f.r * 18) - f.vy) * 1.2 * dt;     // back towards its own falling speed
      var oy = f.y;
      f.x += (f.vx + wind * 0.6 + Math.sin(t * 1.3 + f.ph) * 14) * dt;
      f.y += f.vy * dt;
      if (f.y < -60) return;
      if (f.x < -10) f.x += W + 20; else if (f.x > W + 10) f.x -= W + 20;   // (blown off one side: back in at the other)
      // Ledges first (whichever it reaches first), then the floor.
      for (var i = 0; i < ledges.length; i++) {
        var lg = ledges[i], l = lg.l + (lg.dl || 0), top = lg.t + (lg.dt || 0);
        if (f.x < l || f.x >= lg.r + (lg.dl || 0)) continue;
        var p = piles.get(lg.el), c = Math.floor((f.x - l) / COL);
        var surface = top - (p ? p.h[c] || 0 : 0);
        if (oy <= surface && f.y >= surface) {
          if (!onTop(lg.el, f.x, top, d)) continue;
          if (!p) {
            var cur = now2.get(lg.el);
            if (!cur) continue;
            p = { l: cur.l, t: cur.t, w: cur.w, h: heights(Math.ceil(cur.w / COL)) };
            piles.set(lg.el, p);
          }
          settle(p.h, c, f.r, DEEP[lg.kind]);
          return;
        }
      }
      var fc = Math.floor(f.x / COL);
      if (f.y >= H - (floor[fc] || 0)) { settle(floor, fc, f.r, DEEP.floor); return; }
      keep.push(f);
    });
    flakes = keep;
    if (pointer) { pointer.vx *= 0.8; pointer.vy *= 0.8; }

    // Melting: everything fades, then it's gone.
    if (melting) {
      fade -= dt / 1.2;
      if (fade <= 0) { remove(); return; }
    }
    draw(k);
  }

  function draw(k) {
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = colour;
    ctx.globalAlpha = 0.95 * fade;
    piles.forEach(function (p) { drift(p.l, p.t, p.h); });
    drift(0, H, floor);
    ctx.globalAlpha = 0.85 * fade;
    ctx.beginPath();
    flakes.forEach(function (f) { ctx.moveTo(f.x + f.r, f.y); ctx.arc(f.x, f.y, f.r, 0, 2 * Math.PI); });
    ctx.fill();
  }

  // A drift along a top edge: a soft white hump, one column at a time.
  function drift(l, t, h) {
    var any = false;
    for (var i = 0; i < h.length; i++) if (h[i] > 0.3) { any = true; break; }
    if (!any) return;
    ctx.beginPath();
    ctx.moveTo(l, t + 0.5);
    for (i = 0; i < h.length; i++) ctx.lineTo(l + i * COL + COL / 2, t + 0.5 - h[i]);
    ctx.lineTo(l + h.length * COL, t + 0.5);
    ctx.closePath();
    ctx.fill();
  }

  function blow(e) {
    if (!pointer) pointer = { x: e.clientX, y: e.clientY, vx: 0, vy: 0 };
    pointer.vx = pointer.vx * 0.5 + (e.clientX - pointer.x) * 6;
    pointer.vy = pointer.vy * 0.5 + (e.clientY - pointer.y) * 6;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  }

  // ---------- on and off ----------
  function start() {
    if ((on && !melting) || TanOS.locked) return;
    on = true;
    melting = false;
    fade = 1;
    if (canvas) return;                // (it was melting: it just keeps snowing)
    canvas = document.createElement("canvas");
    canvas.className = "snow";
    canvas.setAttribute("aria-hidden", "true");
    desktop.appendChild(canvas);
    ctx = canvas.getContext("2d");
    W = H = 0;
    flakes = [];
    piles.clear();
    window.addEventListener("pointermove", blow, { passive: true });
    last = performance.now();
    frame = requestAnimationFrame(tick);
    changed();
  }
  function remove() {
    cancelAnimationFrame(frame);
    window.removeEventListener("pointermove", blow);
    if (canvas) canvas.remove();
    canvas = ctx = null;
    flakes = [];
    piles.clear();
    on = melting = false;
    pointer = null;
  }
  // Melts away (or vanishes at once).
  function stop(instant) {
    if (!on) return;
    if (instant) remove();
    else melting = true;
    on = false;
    changed();
  }

  var listeners = [];
  function changed() { listeners.forEach(function (fn) { fn(); }); }

  TanOS.snow = {
    isOn: function () { return on; },
    on: start,
    off: stop,
    toggle: function () { if (on) stop(false); else start(); },
    onChange: function (fn) { listeners.push(fn); }
  };
})();
