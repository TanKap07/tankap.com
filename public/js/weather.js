// Weather, from the physics app (apps/physics.js): things that happen to the desktop for a few
// seconds, on top of whatever world it's in.
//
//   storm    rain, thunder and lightning. A few bolts strike desktop icons, which burn and land
//            in the bin (restore them from there).
//   wind     gusts that blow everything across the screen.
//   tornado  a funnel that crosses the desktop, sucks things up, spins them and flings them out.
//   flood    the water rises, everything floats and bobs about, then it drains away.
//   meteors  a meteor shower: rocks streak in and knock everything flying where they land.
//
// Everything but the storm needs things to move, so it turns gravity on first (physics.js does
// the moving; this file pushes things around with TanOS.physics.addForce and draws the weather on
// one canvas over the desktop). Ransom stops all of it at once (TanOS.weather.off(true)).
(function () {
  "use strict";

  var P = TanOS.physics;
  var desktop = TanOS.desktop;
  var G = 2600;                          // (physics.js's gravity, px/s²)
  var SAFE = { settings: true, terminal: true, bin: true, physics: true };   // lightning never hits these
  var STRIKES = [2.2, 5.4, 8.3, 11.1];   // seconds into a storm when lightning strikes an icon
  var NEEDS_PHYSICS = { wind: true, tornado: true, flood: true, meteors: true };

  var canvas = null, ctx = null, frame = 0, last = 0, d = null, Wd = 0, Hd = 0;
  var active = {};                       // id -> what that weather is doing
  var colours = {}, colourAge = 99;
  var listeners = [], struckLast = [];
  var audio = null, noise = null;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function ease(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function speed() { return P.speed ? P.speed() : 1; }

  // ---------- sound (made up on the spot: filtered noise) ----------
  function sound(kind) {
    if (document.hidden) return;
    try {
      if (!audio) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audio = new AC();
        var len = audio.sampleRate * 4;
        noise = audio.createBuffer(1, len, audio.sampleRate);
        var data = noise.getChannelData(0), b = 0;
        for (var i = 0; i < len; i++) { b = (b + 0.04 * (Math.random() * 2 - 1)) / 1.04; data[i] = b * 3.5 + (Math.random() * 2 - 1) * 0.15; }
      }
      if (audio.state === "suspended") audio.resume();
      var t = audio.currentTime, src = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
      src.buffer = noise;
      filter.type = "lowpass";
      if (kind === "thunder") {
        // A crack, then a long rumble rolling away.
        filter.frequency.setValueAtTime(2400, t);
        filter.frequency.exponentialRampToValueAtTime(160, t + 0.5);
        filter.frequency.exponentialRampToValueAtTime(70, t + 3.5);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.25, t + 0.4);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
        src.start(t, Math.random() * 0.3, 3.7);
      } else {
        // A meteor landing: a short, deep thud.
        filter.frequency.setValueAtTime(500, t);
        filter.frequency.exponentialRampToValueAtTime(60, t + 0.5);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.32, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
        src.start(t, Math.random() * 2, 0.8);
      }
      src.connect(filter); filter.connect(gain); gain.connect(audio.destination);
    } catch (e) {}
  }

  // ---------- the weathers ----------
  // Each: len (seconds), start(e), force(e, body, dt) (pushes things), tick(e, dt), draw(e, a)
  // (a: how faded in it is) and end(e).
  var KINDS = {};

  // Wind: a few strong gusts from one side.
  KINDS.wind = {
    len: 9,
    start: function (e) {
      e.dir = Math.random() < 0.5 ? -1 : 1;
      e.streaks = [];
      for (var i = 0; i < 70; i++) e.streaks.push({ x: rand(0, Wd), y: rand(0, Hd), l: rand(30, 110), v: rand(0.7, 1.3) });
    },
    gust: function (e) {
      var t = e.t, g = 0.6 + 0.4 * Math.sin(t * 1.9) * Math.sin(t * 0.7 + 1.2);
      return g * e.a;
    },
    force: function (e, b, dt) {
      var g = KINDS.wind.gust(e);
      b.vx += e.dir * g * G * (b.icon ? 1.05 : 0.5) * dt;
      if (b.icon) b.vy -= g * G * 0.18 * dt;
    },
    tick: function (e, dt) {
      var v = e.dir * (500 + 900 * KINDS.wind.gust(e));
      e.streaks.forEach(function (s) {
        s.x += v * s.v * dt;
        s.y += Math.sin(e.t * 2 + s.l) * 20 * dt;
        if (s.x > Wd + 120) { s.x = -120; s.y = rand(0, Hd); }
        if (s.x < -120) { s.x = Wd + 120; s.y = rand(0, Hd); }
      });
    },
    draw: function (e, a) {
      ctx.strokeStyle = colours.text;
      ctx.lineWidth = 1.2;
      ctx.lineCap = "round";
      ctx.globalAlpha = 0.22 * a;
      ctx.beginPath();
      e.streaks.forEach(function (s) { ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - e.dir * s.l, s.y); });
      ctx.stroke();
    }
  };

  // The storm: dark, rain, flashes, and lightning that hits icons.
  KINDS.storm = {
    len: 13.5,
    physics: false,
    start: function (e) {
      e.drops = [];
      e.bolts = [];
      e.smoke = [];
      e.flash = 0;
      e.next = 0;
      e.timers = [];
      e.struck = [];
      e.sheet = rand(1, 3);
      struckLast = [];
    },
    tick: function (e, dt) {
      // Rain, slanted by the wind if it's blowing.
      var wind = TanOS.weather.wind();
      var want = (e.t < e.len ? 1 : 0) * Wd * 0.9 * dt;
      for (e.spawn = (e.spawn || 0) + want; e.spawn >= 1; e.spawn--) {
        if (e.drops.length < 900) e.drops.push({ x: rand(-60, Wd + 60), y: rand(-40, 0), v: rand(900, 1300), l: rand(10, 22) });
      }
      var keep = [];
      e.drops.forEach(function (r) {
        r.x += (wind * 0.8 - 60) * dt;
        r.y += r.v * dt;
        if (r.y < Hd + 20) keep.push(r);
      });
      e.drops = keep;
      // Sheet lightning far away now and then.
      if ((e.sheet -= dt) <= 0 && e.t < e.len) { e.sheet = rand(2, 5); e.flash = Math.max(e.flash, 0.25); later(e, function () { sound("thunder"); }, rand(400, 1200)); }
      // The strikes.
      while (e.next < STRIKES.length && e.t >= STRIKES[e.next]) { e.next++; strike(e); }
      e.flash = Math.max(0, e.flash - dt * 2.4);
      e.bolts = e.bolts.filter(function (bolt) { return (bolt.life -= dt) > 0; });
      e.smoke.forEach(function (s) { s.x += s.vx * dt; s.y += s.vy * dt; s.r += 14 * dt; s.life -= dt; });
      e.smoke = e.smoke.filter(function (s) { return s.life > 0; });
      // Smoke keeps rising from anything still burning.
      e.struck.forEach(function (s) {
        if (!s.el.isConnected || s.binned) return;
        var r = s.el.getBoundingClientRect();
        if (Math.random() < dt * 25) e.smoke.push({ x: r.left - d.left + rand(10, r.width - 10), y: r.top - d.top + 14, vx: rand(-12, 12), vy: rand(-60, -30), r: rand(3, 6), life: rand(0.8, 1.4), max: 1.4 });
      });
    },
    draw: function (e, a) {
      ctx.fillStyle = "#05050c";
      ctx.globalAlpha = 0.42 * a;
      ctx.fillRect(0, 0, Wd, Hd);
      ctx.strokeStyle = colours.lavender;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.45 * a;
      ctx.beginPath();
      var slant = (TanOS.weather.wind() * 0.8 - 60) / 1100;
      e.drops.forEach(function (r) { ctx.moveTo(r.x, r.y); ctx.lineTo(r.x - slant * r.l, r.y - r.l); });
      ctx.stroke();
      e.smoke.forEach(function (s) {
        ctx.globalAlpha = 0.35 * (s.life / s.max) * a;
        ctx.fillStyle = colours.overlay;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 2 * Math.PI); ctx.fill();
      });
      if (e.flash > 0) {
        ctx.fillStyle = "#f4f2ff";
        ctx.globalAlpha = e.flash * 0.55;
        ctx.fillRect(0, 0, Wd, Hd);
      }
      e.bolts.forEach(function (bolt) {
        var k = bolt.life / 0.45;
        ctx.globalAlpha = Math.min(1, k * 1.6);
        ctx.strokeStyle = "#ffffff";
        ctx.shadowColor = colours.lavender;
        ctx.shadowBlur = 18;
        bolt.paths.forEach(function (path, i) {
          ctx.lineWidth = i ? 1.3 : 3;
          ctx.beginPath();
          path.forEach(function (p, j) { if (j) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
          ctx.stroke();
        });
        ctx.shadowBlur = 0;
      });
    },
    end: function (e) {
      e.timers.forEach(clearTimeout);
      // Anything it hit that couldn't go in the bin recovers.
      e.struck.forEach(function (s) { if (!s.binned) s.el.classList.remove("struck"); });
    }
  };

  // A jagged bolt from the top of the screen to (x, y), with a couple of branches.
  function bolt(x, y) {
    function jag(x0, y0, x1, y1, rough) {
      var pts = [[x0, y0], [x1, y1]];
      for (var n = 0; n < 6; n++) {
        var next = [pts[0]];
        for (var i = 1; i < pts.length; i++) {
          var p = pts[i - 1], q = pts[i];
          next.push([(p[0] + q[0]) / 2 + rand(-rough, rough), (p[1] + q[1]) / 2], q);
        }
        pts = next;
        rough /= 1.9;
      }
      return pts;
    }
    var main = jag(x + rand(-120, 120), 0, x, y, 90), paths = [main];
    for (var b = 0; b < 2; b++) {
      var from = main[Math.floor(rand(0.2, 0.6) * main.length)];
      paths.push(jag(from[0], from[1], from[0] + rand(-140, 140), from[1] + rand(60, 160), 40));
    }
    return { paths: paths, life: 0.45 };
  }

  function later(e, fn, ms) { e.timers.push(setTimeout(fn, ms)); }

  // Lightning hits an icon (never settings, the terminal, the bin or the physics app). It burns,
  // jumps, and a moment later it's in the bin. Nothing left to hit: it hits the floor.
  function strike(e) {
    var items = Array.prototype.slice.call(desktop.querySelectorAll(":scope > .icons > div:not([hidden])")).filter(function (it) {
      var btn = it.querySelector(".icon");
      if (!btn || SAFE[btn.dataset.key] || it.classList.contains("struck") || !it.getClientRects().length) return false;
      var r = it.getBoundingClientRect();
      return r.bottom > d.top && r.top < d.bottom && r.right > d.left && r.left < d.right;
    });
    var it = items.length ? items[Math.floor(Math.random() * items.length)] : null;
    var x, y;
    if (it) {
      var r = it.querySelector(".icon svg").getBoundingClientRect();
      x = r.left + r.width / 2 - d.left; y = r.top + r.height / 2 - d.top;
    } else { x = rand(Wd * 0.2, Wd * 0.8); y = Hd; }
    e.bolts.push(bolt(x, y));
    e.flash = 1;
    sound("thunder");
    if (P.isOn()) P.impulse(x + d.left, y + d.top, 260, 1500);
    if (!it) return;
    var btn = it.querySelector(".icon"), s = { el: it, binned: false };
    e.struck.push(s);
    it.classList.add("struck");
    for (var n = 0; n < 12; n++) e.smoke.push({ x: x + rand(-14, 14), y: y + rand(-10, 10), vx: rand(-40, 40), vy: rand(-90, -20), r: rand(4, 9), life: rand(0.8, 1.6), max: 1.6 });
    later(e, function () {
      if (TanOS.locked || !it.isConnected) return;
      var what = btn._node ? { node: btn._node } : { app: btn.dataset.key };
      var name = (btn.querySelector(".icon-label") || btn).textContent.trim() || btn.dataset.key;
      if (TanOS.bin && TanOS.bin.add(what, { quiet: true })) {
        s.binned = true;
        it.classList.remove("struck");
        struckLast.push(name);
        changed();
      }
    }, 1300);
  }

  // Tornado: a funnel that wanders across the floor, lifting and spinning whatever it passes.
  KINDS.tornado = {
    len: 10,
    start: function (e) {
      e.dir = Math.random() < 0.5 ? -1 : 1;
      e.x = e.dir > 0 ? Wd * 0.08 : Wd * 0.92;
      e.vx = 0;
      e.dust = [];
    },
    radius: function (h) { return 34 + h * 0.32; },
    force: function (e, b, dt) {
      var fx = e.x + d.left, floor = d.bottom, h = Math.max(0, floor - b.y);
      var r = KINDS.tornado.radius(h) * 1.35, dx = b.x - fx;
      if (Math.abs(dx) > r || h > Hd) return;
      var inside = (1 - Math.abs(dx) / r) * e.a;
      if (h > Hd * 0.7) {
        // Out the top: flung away.
        b.vx += (dx < 0 ? -1 : 1) * G * 2.6 * inside * dt;
        return;
      }
      b.vy -= G * (0.6 + 1.7 * inside) * dt;
      b.vx += (-dx * 9 * inside + (e.vx - b.vx) * 2.5 * inside + Math.sin(e.t * 9 + h * 0.03) * G * 0.8 * inside) * dt;
      b.w += (b.icon ? 26 : 5) * inside * dt;
    },
    tick: function (e, dt) {
      var target = e.dir * (Wd / 9) + Math.sin(e.t * 1.3) * 120;
      e.vx += (target - e.vx) * 1.5 * dt;
      e.x += e.vx * dt;
      if (e.x < Wd * 0.05 || e.x > Wd * 0.95) { e.dir = e.x < Wd / 2 ? 1 : -1; }
      if (e.dust.length < 70 && e.a > 0.2) e.dust.push({ a: rand(0, 6.3), h: rand(0, 40), r: rand(20, 90), v: rand(4, 8), life: rand(0.6, 1.4) });
      e.dust.forEach(function (p) { p.a += p.v * dt; p.h += 30 * dt; p.life -= dt; });
      e.dust = e.dust.filter(function (p) { return p.life > 0; });
    },
    draw: function (e, a) {
      var top = Hd * 0.08, floor = Hd, rings = 34;
      ctx.strokeStyle = colours.overlay;
      ctx.lineWidth = 1.6;
      for (var i = 0; i <= rings; i++) {
        var h = (floor - top) * i / rings, y = floor - h;
        var r = KINDS.tornado.radius(h), sway = Math.sin(e.t * 2.6 + h * 0.012) * h * 0.07;
        ctx.globalAlpha = (0.16 + 0.22 * (i / rings)) * a;
        ctx.beginPath();
        ctx.ellipse(e.x + sway, y, r, Math.max(2, r * 0.18), 0, 0, 2 * Math.PI);
        ctx.stroke();
        // A streak going round, to show it spinning.
        ctx.globalAlpha = 0.5 * a;
        ctx.beginPath();
        var s = e.t * 7 + i * 0.6;
        ctx.ellipse(e.x + sway, y, r, Math.max(2, r * 0.18), 0, s, s + 1.1);
        ctx.stroke();
      }
      ctx.fillStyle = colours.subtext;
      e.dust.forEach(function (p) {
        ctx.globalAlpha = 0.5 * Math.min(1, p.life) * a;
        ctx.fillRect(e.x + Math.cos(p.a) * p.r, floor - p.h + Math.sin(p.a) * p.r * 0.18, 2.2, 2.2);
      });
    }
  };

  // Flood: the water rises, things float, then it drains.
  KINDS.flood = {
    len: 12,
    start: function (e) { e.bubbles = []; e.depth = 0; },
    depth: function (e) {
      var up = ease(e.t / 3), down = 1 - ease((e.t - (e.len - 3.2)) / 3.2);
      return Hd * 0.42 * Math.min(up, down);
    },
    surface: function (e, x) {
      return Hd - e.depth + 7 * Math.sin(x * 0.018 + e.t * 2.1) + 3 * Math.sin(x * 0.047 - e.t * 3.3);
    },
    force: function (e, b, dt) {
      if (!b.box || e.depth < 2) return;
      var ys = KINDS.flood.surface(e, b.x - d.left) + d.top, hgt = Math.max(1, b.box[3] - b.box[1]);
      var f = Math.max(0, Math.min(1, (b.box[3] - ys) / hgt));
      if (!f) return;
      var g = P.gravity().y;
      b.vy -= g * f * (b.icon ? 1.9 : 1.6) * dt;
      b.vx += Math.sin(e.t * 0.8 + b.y * 0.01) * 90 * f * dt;
      b.vx *= 1 - 1.6 * f * dt;
      b.vy *= 1 - 2.8 * f * dt;
      b.w *= 1 - 2.2 * f * dt;
    },
    tick: function (e, dt) {
      e.depth = KINDS.flood.depth(e);
      if (e.depth > 30 && e.bubbles.length < 40 && Math.random() < dt * 14) e.bubbles.push({ x: rand(0, Wd), y: Hd, v: rand(40, 90), r: rand(1.5, 3.5) });
      e.bubbles.forEach(function (p) { p.y -= p.v * dt; p.x += Math.sin(e.t * 3 + p.v) * 12 * dt; });
      e.bubbles = e.bubbles.filter(function (p) { return p.y > KINDS.flood.surface(e, p.x) + 4; });
    },
    draw: function (e, a) {
      if (e.depth < 1) return;
      var step = 12;
      ctx.beginPath();
      ctx.moveTo(0, Hd);
      for (var x = 0; x <= Wd + step; x += step) ctx.lineTo(x, KINDS.flood.surface(e, x));
      ctx.lineTo(Wd, Hd);
      ctx.closePath();
      ctx.fillStyle = colours.blue;
      ctx.globalAlpha = 0.24 * a;
      ctx.fill();
      ctx.beginPath();
      for (x = 0; x <= Wd + step; x += step) { var y = KINDS.flood.surface(e, x); if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.strokeStyle = colours.text;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.55 * a;
      ctx.stroke();
      ctx.strokeStyle = colours.text;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.4 * a;
      e.bubbles.forEach(function (p) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 2 * Math.PI); ctx.stroke(); });
    }
  };

  // Meteor shower: a dozen rocks, each knocking everything near where it lands flying.
  KINDS.meteors = {
    len: 7.5,
    start: function (e) { e.rocks = []; e.sparks = []; e.glows = []; e.spawn = 0.1; },
    tick: function (e, dt) {
      if (e.t < e.len - 1.5 && (e.spawn -= dt) <= 0) {
        e.spawn = rand(0.25, 0.6);
        var tx = rand(Wd * 0.05, Wd * 0.95), ty = Hd - 4, dir = Math.random() < 0.5 ? -1 : 1;
        var g = P.gravity();
        if (g.y < 0) ty = 4;                                  // (upside down: they land on the ceiling)
        else if (g.y === 0 && !g.x) ty = rand(Hd * 0.2, Hd * 0.9);
        var sx = tx - dir * Hd * 0.55, sy = ty > Hd / 2 ? -40 : Hd + 40;
        if (ty < Hd / 2 && ty > 4) sy = -40;
        e.rocks.push({ sx: sx, sy: sy, tx: tx, ty: ty, t: 0, len: rand(0.55, 0.8), r: rand(4, 7) });
      }
      e.rocks = e.rocks.filter(function (m) {
        m.t += dt;
        if (m.t < m.len) return true;
        // Impact.
        P.impulse(m.tx + d.left, m.ty + d.top, 230, 1800);
        sound("meteor");
        for (var i = 0; i < 16; i++) {
          var a = rand(Math.PI, 2 * Math.PI) * (m.ty < Hd / 2 ? -1 : 1);
          e.sparks.push({ x: m.tx, y: m.ty, vx: Math.cos(a) * rand(150, 420), vy: Math.sin(a) * rand(150, 420), life: rand(0.4, 0.9) });
        }
        e.glows.push({ x: m.tx, y: m.ty, life: 1 });
        desktop.classList.remove("jolt"); void desktop.offsetWidth; desktop.classList.add("jolt");
        return false;
      });
      e.sparks.forEach(function (s) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 900 * dt; s.life -= dt; });
      e.sparks = e.sparks.filter(function (s) { return s.life > 0; });
      e.glows.forEach(function (g) { g.life -= dt; });
      e.glows = e.glows.filter(function (g) { return g.life > 0; });
    },
    draw: function (e, a) {
      e.glows.forEach(function (g) {
        var grad = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, 70);
        grad.addColorStop(0, colours.peach);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = 0.5 * g.life * a;
        ctx.fillStyle = grad;
        ctx.fillRect(g.x - 70, g.y - 70, 140, 140);
      });
      e.rocks.forEach(function (m) {
        var k = m.t / m.len, x = m.sx + (m.tx - m.sx) * k, y = m.sy + (m.ty - m.sy) * k;
        var dx = m.tx - m.sx, dy = m.ty - m.sy, len = Math.sqrt(dx * dx + dy * dy);
        var tx = x - dx / len * 140, ty = y - dy / len * 140;
        var grad = ctx.createLinearGradient(tx, ty, x, y);
        grad.addColorStop(0, "rgba(0,0,0,0)");
        grad.addColorStop(1, colours.peach);
        ctx.globalAlpha = a;
        ctx.strokeStyle = grad;
        ctx.lineWidth = m.r * 1.4;
        ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
        ctx.fillStyle = colours.yellow;
        ctx.shadowColor = colours.peach;
        ctx.shadowBlur = 16;
        ctx.beginPath(); ctx.arc(x, y, m.r, 0, 2 * Math.PI); ctx.fill();
        ctx.shadowBlur = 0;
      });
      ctx.fillStyle = colours.yellow;
      e.sparks.forEach(function (s) { ctx.globalAlpha = Math.min(1, s.life * 2) * a; ctx.fillRect(s.x - 1, s.y - 1, 2.4, 2.4); });
    },
    end: function () { desktop.classList.remove("jolt"); }
  };

  // ---------- each frame ----------
  function tick(now) {
    frame = requestAnimationFrame(tick);
    var dt = Math.min(0.05, Math.max(0, (now - last) / 1000)) * speed();
    last = now;
    d = desktop.getBoundingClientRect();
    var k = (TanOS.zoom ? TanOS.zoom() : 1) * (window.devicePixelRatio || 1);
    if (Math.round(d.width) !== Wd || Math.round(d.height) !== Hd || canvas.width !== Math.round(Wd * k)) {
      Wd = Math.round(d.width); Hd = Math.round(d.height);
      canvas.width = Math.round(Wd * k); canvas.height = Math.round(Hd * k);
    }
    if ((colourAge += dt) > 1) readColours();
    Object.keys(active).forEach(function (id) {
      var e = active[id], kind = KINDS[id];
      e.t += dt;
      // Fades in over the first second, out over the last one (or after it's stopped early).
      e.a = e.t >= e.len ? Math.max(0, 1 - (e.t - e.len) / 0.9) : Math.min(1, e.t / 0.8);
      if (kind.tick) kind.tick(e, dt);
      if (e.t >= e.len + 0.9) finish(id);
    });
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, Wd, Hd);
    Object.keys(active).forEach(function (id) {
      ctx.save();
      KINDS[id].draw(active[id], active[id].a);
      ctx.restore();
    });
    if (!Object.keys(active).length) teardown();
  }

  function readColours() {
    colourAge = 0;
    var cs = getComputedStyle(document.documentElement);
    ["text", "subtext", "overlay", "lavender", "blue", "peach", "yellow"].forEach(function (n) {
      colours[n] = cs.getPropertyValue("--" + n).trim() || "#fff";
    });
  }

  function setup() {
    if (canvas) return;
    canvas = document.createElement("canvas");
    canvas.className = "weather";
    canvas.setAttribute("aria-hidden", "true");
    desktop.appendChild(canvas);
    ctx = canvas.getContext("2d");
    d = desktop.getBoundingClientRect();
    Wd = Math.round(d.width); Hd = Math.round(d.height);
    readColours();
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function teardown() {
    cancelAnimationFrame(frame);
    if (canvas) canvas.remove();
    canvas = ctx = null;
  }

  // ---------- on and off ----------
  function start(id) {
    var kind = KINDS[id];
    if (!kind || TanOS.locked) return;
    if (active[id]) { if (active[id].t < active[id].len) active[id].t = active[id].len; changed(); return; }   // (again: stop it early)
    if (NEEDS_PHYSICS[id]) {
      if (!P.ensure()) return;
      // Water and tornadoes need a floor underneath.
      var g = P.gravity();
      if ((id === "flood" || id === "tornado") && !(g.y > 0 && !g.x)) P.enter("gravity");
    }
    setup();
    var e = { t: 0, a: 0, len: kind.len, timers: [] };
    active[id] = e;
    kind.start(e);
    if (kind.force) e.unforce = P.addForce(function (b, dt) { kind.force(e, b, dt); });
    changed();
  }
  function finish(id) {
    var e = active[id];
    if (!e) return;
    delete active[id];
    if (e.unforce) e.unforce();
    if (KINDS[id].end) KINDS[id].end(e);
    e.timers.forEach(clearTimeout);
    changed();
  }
  // Everything stops (ransom: at once; otherwise it all fades away).
  function off(instant) {
    Object.keys(active).forEach(function (id) {
      if (instant) finish(id);
      else if (active[id].t < active[id].len) active[id].t = active[id].len;
    });
    if (instant) { teardown(); desktop.classList.remove("jolt"); }
    changed();
  }

  // Normal again (physics off): whatever needed things to move stops too.
  P.onChange(function () {
    if (P.isOn()) return;
    Object.keys(active).forEach(function (id) { if (NEEDS_PHYSICS[id]) finish(id); });
  });

  function changed() { listeners.forEach(function (fn) { fn(); }); }

  TanOS.weather = {
    start: start,
    off: off,
    isOn: function (id) { return id ? !!active[id] && active[id].t < active[id].len : Object.keys(active).length > 0; },
    // The wind right now, in px/s (snow and rain drift with it).
    wind: function () {
      var e = active.wind;
      return e ? e.dir * (250 + 650 * KINDS.wind.gust(e)) : 0;
    },
    // What the last storm's lightning sent to the bin.
    struck: function () { return struckLast.slice(); },
    onChange: function (fn) { listeners.push(fn); }
  };
})();
