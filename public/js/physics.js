// The physics engine behind the physics app (apps/physics.js): everything on the desktop turns
// into real objects. Icons tumble, bounce and pile up; windows and sticky notes each fall on
// their own, in front of everything else (nothing gets in their way, not even each other). Pick
// anything up (an icon, a window by its title bar, a note by its top strip): it hangs from where
// you hold it and swings, and letting go mid-swing throws it. A click still opens an icon.
//
// Worlds: gravity, moon (a sixth of the pull, floaty and bouncy), upside down (everything falls
// up), sideways (it falls to the right), bouncy (rubber), jupiter (heavy), zero gravity
// (everything drifts and bounces around) and black hole (everything spirals into the pointer).
// On top of a world: an earthquake (the ground shakes), an explosion, slow motion, and the
// weather in weather.js, which pushes things around through addForce and impulse.
// Normal again floats everything back to where it was (so does a reload).
//
// How: a small rigid-body physics engine, after Erin Catto's Box2D Lite. Everything is made of
// boxes (an icon is two: its picture and its label) with a position, an angle and speeds. Each
// step, boxes that overlap get contact points (the axis they overlap least on, then one box's edge
// clipped against the other), and the contacts are solved with impulses: no moving into each other,
// friction, a little bounce on hard hits. Contacts keep their impulses from one step to the next
// (warm starting), which is what lets a pile rest without jittering, and anything that has stopped
// goes to sleep. Overlap is undone by moving things apart, never by speeding them up, so nothing
// pops. Holding something is a soft spring between the pointer and the spot you grabbed. It's all
// drawn with a CSS transform on top of where TanOS put each thing, so normal again just takes the
// transforms away.
(function () {
  "use strict";

  // ---------- how the world feels ----------
  var G = 2600;                          // px/s², Earth's gravity here
  var STEP = 1 / 120;                    // seconds per physics step
  var ITERATIONS = 10;                   // passes over the contacts per step (more: stiffer piles)
  var PUSH_ITERATIONS = 4;               // passes moving overlapping things apart
  var SLOP = 0.5;                        // px of overlap left alone, so resting contacts stay put
  var PUSH = 0.25;                       // share of any deeper overlap undone per step,
  var MAX_PUSH = 600;                    // but never faster than this (px/s)
  var MAX_SPEED = 3500, MAX_SPIN = 30;   // px/s, radians/s
  var DENSITY = 0.001;                   // mass per px²
  var HAND_HZ = 6, HAND_DAMPING = 0.75;  // the spring you hold things with
  var HAND_MAX = 20;                     // the most it pulls, in g
  var SLEEP_SPEED = 6, SLEEP_SPIN = 0.06, SLEEP_AFTER = 0.5;   // px/s, radians/s, seconds
  var PULL = 800000, SWIRL = 0.55;       // the black hole: pull (px³/s²) and how much it swirls
  // Friction, bounce, and the random spin (radians/s) and sideways speed (px/s) things fall with.
  var ICON = { friction: 0.45, bounce: 0.25, spin: 1.6, drift: 60 };
  var WINDOW = { friction: 0.5, bounce: 0.12, spin: 0.3, drift: 20 };
  var NOTE = { friction: 0.5, bounce: 0.18, spin: 0.8, drift: 30 };
  var FLOOR = { friction: 0.8, bounce: 0 }, SIDE = { friction: 0.05, bounce: 0 };

  // The worlds. gx, gy: gravity; ceiling: a lid on the desktop; bounce: the least bounce anything
  // has; friction: times the usual; air, airSpin: drag per second; bounceFrom: slower hits don't
  // bounce; sleep: still things may sleep; kick: things start drifting this fast; pull: the black hole.
  var DEFAULTS = { gx: 0, gy: G, ceiling: false, bounce: 0, friction: 1, air: 0.02, airSpin: 0.3, bounceFrom: 160, sleep: true, kick: 0, pull: false };
  var WORLDS = {
    gravity: {},
    moon: { gy: G / 6, ceiling: true, bounce: 0.45, air: 0.005, airSpin: 0.1, bounceFrom: 60 },
    upside: { gy: -G, ceiling: true },
    sideways: { gx: G, gy: 0, ceiling: true },
    bouncy: { bounce: 0.86, bounceFrom: 25, friction: 0.5, air: 0.004, airSpin: 0.05 },
    jupiter: { gy: G * 2.5, air: 0.04, airSpin: 0.6 },
    zerog: { gy: 0, ceiling: true, bounce: 0.9, friction: 0.2, air: 0.005, airSpin: 0.02, bounceFrom: 8, sleep: false, kick: 170 },
    blackhole: { gy: 0, ceiling: true, bounce: 0.3, air: 0.35, airSpin: 0.6, sleep: false, pull: true }
  };
  var GROUNDED = { gravity: true, moon: true, upside: true, sideways: true, bouncy: true, jupiter: true };   // something to stand on
  var SLOW = 0.25;                       // slow motion: this much of normal speed

  var phone = window.matchMedia("(max-width: 640px)");
  var desktop = TanOS.desktop, root = document.documentElement;

  var on = false, world = null, W = DEFAULTS, frame = 0, last = 0, acc = 0, stepNo = 0, ids = 0, noClickUntil = 0;
  var bodies = [];                       // everything that's moving
  var walls = [];                        // floor, left, right, ceiling (they only move in earthquakes)
  var arbiters = new Map();              // "id:id" -> the contacts between two bodies
  var grabs = new Map();                 // pointer id -> what it's holding
  var iconGroup = null;                  // icons touch each other, so they sleep and wake together
  var room = null;                       // the desktop's rectangle when we last looked
  var hole = null, holeEl = null, pointer = null, calm = 0;   // the black hole (calm: after an explosion)
  var quakeIn = 0, quakeLeft = 0, quakeT = 0, shakeX = 0, shakeY = 0;
  var blastQueued = false, listeners = [];
  var forces = new Set();                // extra pushes from weather.js (wind, tornado, flood...)
  var speed = 1;                         // 1, or SLOW in slow motion

  // ---------- bodies ----------
  // Positions are in TanOS's pixels on the screen (y down); angles are radians, clockwise.
  function Body(el, feel) {
    this.id = ++ids;
    this.el = el;
    this.icon = !!el && !el.matches(".window, .sticky");
    this.friction = feel.friction;
    this.bounce = feel.bounce;
    this.x = this.y = this.a = 0;              // centre of mass and angle
    this.vx = this.vy = this.w = 0;            // speeds
    this.px = this.py = this.pw = 0;           // this step's push apart (moves it, adds no speed)
    this.lx = this.ly = this.la = 0;           // where it was a step ago, to draw in between steps
    this.c = 1; this.s = 0;                    // cos and sin of the angle
    this.shapes = [];                          // boxes { x, y, hw, hh } around the centre of mass
    this.mx = this.my = 0;                     // the element's middle, from the centre of mass
    this.im = this.ii = 0;                     // 1 / mass and 1 / moment of inertia (0: never moves)
    this.held = 0;                             // how many pointers are holding it
    this.group = null;                         // what it sleeps and wakes with
    this.ew = this.eh = 0;                     // the element's size when it was measured
    this.drawn = "";
  }

  // Boxes { x, y, hw, hh } (around the element's middle) -> mass, centre of mass, inertia.
  function setShapes(b, boxes) {
    var m = 0, cx = 0, cy = 0, inertia = 0;
    boxes.forEach(function (s) { var sm = 4 * s.hw * s.hh * DENSITY; m += sm; cx += sm * s.x; cy += sm * s.y; });
    cx /= m; cy /= m;
    b.shapes = boxes.map(function (s) {
      var sm = 4 * s.hw * s.hh * DENSITY, x = s.x - cx, y = s.y - cy;
      inertia += sm * ((s.hw * s.hw + s.hh * s.hh) / 3 + x * x + y * y);
      return { x: x, y: y, hw: s.hw, hh: s.hh };
    });
    b.im = 1 / m;
    b.ii = 1 / inertia;
    b.mx = -cx;
    b.my = -cy;
  }

  // What a thing is made of, measured where TanOS put it. An icon is its picture (down to its
  // label) and its label, so icons rest on what you can see; anything else is its whole box.
  // Returns the element's middle on the screen.
  function measure(b) {
    var el = b.el, was = el.style.transform;
    if (was) el.style.transform = "";
    var r = el.getBoundingClientRect(), mx = r.left + r.width / 2, my = r.top + r.height / 2;
    var boxes = [];
    function add(left, top, right, bottom) {
      if (right - left >= 1 && bottom - top >= 1) {
        boxes.push({ x: (left + right) / 2 - mx, y: (top + bottom) / 2 - my, hw: (right - left) / 2, hh: (bottom - top) / 2 });
      }
    }
    if (b.icon) {
      var pic = el.querySelector(".icon svg"), label = el.querySelector(".icon-label");
      var p = pic ? pic.getBoundingClientRect() : null;
      var l = label && label.textContent ? label.getBoundingClientRect() : null;
      if (l && l.height < 1) l = null;
      if (p) add(p.left, p.top, p.right, l && l.top > p.top ? l.top : p.bottom);
      if (l) add(l.left, l.top, l.right, l.bottom);
    }
    if (!boxes.length) add(r.left, r.top, r.right, r.bottom);
    if (!boxes.length) boxes.push({ x: 0, y: 0, hw: 1, hh: 1 });
    if (was) el.style.transform = was;
    b.ew = el.offsetWidth;
    b.eh = el.offsetHeight;
    setShapes(b, boxes);
    return { x: mx, y: my };
  }

  // The element's middle, from its centre of mass, turned with it.
  function middleX(b) { return b.c * b.mx - b.s * b.my; }
  function middleY(b) { return b.s * b.mx + b.c * b.my; }

  // A box around the whole body.
  function bounds(b) {
    var ac = Math.abs(b.c), as = Math.abs(b.s), l = Infinity, t = Infinity, r = -Infinity, bt = -Infinity;
    b.shapes.forEach(function (s) {
      var x = b.x + b.c * s.x - b.s * s.y, y = b.y + b.s * s.x + b.c * s.y;
      var ex = ac * s.hw + as * s.hh, ey = as * s.hw + ac * s.hh;
      l = Math.min(l, x - ex); r = Math.max(r, x + ex);
      t = Math.min(t, y - ey); bt = Math.max(bt, y + ey);
    });
    b.box = [l, t, r, bt];
  }

  // The floor along the bottom of the desktop, a wall up each side (reaching far above the top, so
  // anything thrown off the top of the screen comes back down inside) and a ceiling along the top,
  // which only some worlds have. bx, by: where each one is when the ground isn't shaking.
  function makeWall(feel) {
    var w = new Body(null, feel);
    w.shapes = [{ x: 0, y: 0, hw: 1, hh: 1 }];
    return w;
  }
  function setWalls(d) {
    var T = 4000, top = d.top - 30000, bottom = d.bottom + T;
    put(walls[0], d.left + d.width / 2, d.bottom + T / 2, d.width / 2 + T, T / 2);
    put(walls[1], d.left - T / 2, (top + bottom) / 2, T / 2, (bottom - top) / 2);
    put(walls[2], d.right + T / 2, (top + bottom) / 2, T / 2, (bottom - top) / 2);
    put(walls[3], d.left + d.width / 2, d.top - T / 2, d.width / 2 + T, T / 2);
    function put(w, x, y, hw, hh) { w.x = w.bx = x; w.y = w.by = y; w.shapes[0].hw = hw; w.shapes[0].hh = hh; }
  }

  // ---------- where two boxes touch (Box2D Lite's box-box test) ----------
  // Box edges are numbered 1-4 and each contact point is named by the edges it came from, so the
  // same point can be recognised next step and keep its impulse.
  function incidentEdge(x, y, c, s, hx, hy, nx, ny) {
    // The reference face's normal in this box's frame, flipped: which of its edges faces it most.
    var lx = -(c * nx + s * ny), ly = -(-s * nx + c * ny), v;
    if (Math.abs(lx) > Math.abs(ly)) v = lx >= 0 ? [hx, -hy, 3, 4, hx, hy, 4, 1] : [-hx, hy, 1, 2, -hx, -hy, 2, 3];
    else v = ly >= 0 ? [hx, hy, 4, 1, -hx, hy, 1, 2] : [-hx, -hy, 2, 3, hx, -hy, 3, 4];
    return [
      { x: x + c * v[0] - s * v[1], y: y + s * v[0] + c * v[1], i1: 0, o1: 0, i2: v[2], o2: v[3] },
      { x: x + c * v[4] - s * v[5], y: y + s * v[4] + c * v[5], i1: 0, o1: 0, i2: v[6], o2: v[7] }
    ];
  }

  // Keeps the part of a segment on the inner side of a line (n · p <= offset).
  function clip(seg, nx, ny, offset, edge) {
    var a = seg[0], b = seg[1], out = [];
    var d0 = nx * a.x + ny * a.y - offset, d1 = nx * b.x + ny * b.y - offset;
    if (d0 <= 0) out.push(a);
    if (d1 <= 0) out.push(b);
    if (d0 * d1 < 0) {
      var t = d0 / (d0 - d1), v = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
      if (d0 > 0) { v.i1 = edge; v.o1 = a.o1; v.i2 = 0; v.o2 = a.o2; }
      else { v.i1 = b.i1; v.o1 = edge; v.i2 = b.i2; v.o2 = 0; }
      out.push(v);
    }
    return out;
  }

  // Box A (centre, cos, sin, half sizes) against box B: adds up to two contacts to out, each with
  // its point, the normal (from A to B), how far apart (negative: overlapping) and its name.
  function collide(ax, ay, ac, as, ahx, ahy, bx, by, bc, bs, bhx, bhy, out, tag) {
    var dx = bx - ax, dy = by - ay;
    var dax = ac * dx + as * dy, day = -as * dx + ac * dy;      // B's centre in A's frame
    var dbx = bc * dx + bs * dy, dby = -bs * dx + bc * dy;      // and in B's own
    var c1 = Math.abs(ac * bc + as * bs), c2 = Math.abs(as * bc - ac * bs);
    var fax = Math.abs(dax) - ahx - (c1 * bhx + c2 * bhy);
    var fay = Math.abs(day) - ahy - (c2 * bhx + c1 * bhy);
    if (fax > 0 || fay > 0) return;
    var fbx = Math.abs(dbx) - (c1 * ahx + c2 * ahy) - bhx;
    var fby = Math.abs(dby) - (c2 * ahx + c1 * ahy) - bhy;
    if (fbx > 0 || fby > 0) return;

    // The axis they overlap least on (preferring A's faces, so contacts don't flicker).
    var axis = 0, sep = fax, nx = dax > 0 ? ac : -ac, ny = dax > 0 ? as : -as;
    if (fay > 0.95 * sep + 0.01 * ahy) { axis = 1; sep = fay; nx = day > 0 ? -as : as; ny = day > 0 ? ac : -ac; }
    if (fbx > 0.95 * sep + 0.01 * bhx) { axis = 2; sep = fbx; nx = dbx > 0 ? bc : -bc; ny = dbx > 0 ? bs : -bs; }
    if (fby > 0.95 * sep + 0.01 * bhy) { axis = 3; sep = fby; nx = dby > 0 ? -bs : bs; ny = dby > 0 ? bc : -bc; }

    // That face is the reference; the other box's edge facing it gets clipped to its sides.
    var fnx, fny, front, snx, sny, side, neg, pos, negEdge, posEdge, inc;
    if (axis < 2) {
      fnx = nx; fny = ny;
      if (axis === 0) { front = ahx; snx = -as; sny = ac; side = ahy; negEdge = 3; posEdge = 1; }
      else { front = ahy; snx = ac; sny = as; side = ahx; negEdge = 2; posEdge = 4; }
      front += ax * fnx + ay * fny;
      inc = incidentEdge(bx, by, bc, bs, bhx, bhy, fnx, fny);
      neg = -(ax * snx + ay * sny) + side;
      pos = ax * snx + ay * sny + side;
    } else {
      fnx = -nx; fny = -ny;
      if (axis === 2) { front = bhx; snx = -bs; sny = bc; side = bhy; negEdge = 3; posEdge = 1; }
      else { front = bhy; snx = bc; sny = bs; side = bhx; negEdge = 2; posEdge = 4; }
      front += bx * fnx + by * fny;
      inc = incidentEdge(ax, ay, ac, as, ahx, ahy, fnx, fny);
      neg = -(bx * snx + by * sny) + side;
      pos = bx * snx + by * sny + side;
    }
    var pts = clip(inc, -snx, -sny, neg, negEdge);
    if (pts.length < 2) return;
    pts = clip(pts, snx, sny, pos, posEdge);
    if (pts.length < 2) return;
    for (var i = 0; i < 2; i++) {
      var v = pts[i], d = fnx * v.x + fny * v.y - front;
      if (d > 0) continue;
      // (Named from A's side either way.)
      var name = axis < 2 ? v.i1 | v.o1 << 3 | v.i2 << 6 | v.o2 << 9 : v.i2 | v.o2 << 3 | v.i1 << 6 | v.o1 << 9;
      out.push({ x: v.x - d * fnx, y: v.y - d * fny, nx: nx, ny: ny, sep: d, key: tag + name, pn: 0, pt: 0 });
    }
  }

  // Every box of A against every box of B.
  function contactsOf(A, B) {
    var out = [];
    for (var i = 0; i < A.shapes.length; i++) {
      var sa = A.shapes[i], ax = A.x + A.c * sa.x - A.s * sa.y, ay = A.y + A.s * sa.x + A.c * sa.y;
      for (var j = 0; j < B.shapes.length; j++) {
        var sb = B.shapes[j], bx = B.x + B.c * sb.x - B.s * sb.y, by = B.y + B.s * sb.x + B.c * sb.y;
        collide(ax, ay, A.c, A.s, sa.hw, sa.hh, bx, by, B.c, B.s, sb.hw, sb.hh, out, (i * 4 + j) * 4096);
      }
    }
    return out;
  }

  // The contacts between two bodies (A has the smaller id), kept from step to step: points that
  // were there last step keep their impulses.
  function meet(A, B) {
    var key = A.id + ":" + B.id, found = contactsOf(A, B), arb = arbiters.get(key);
    if (!found.length) { if (arb) arbiters.delete(key); return; }
    if (!arb) {
      arb = { a: A, b: B, contacts: [], friction: Math.sqrt(A.friction * B.friction), bounce: Math.max(A.bounce, B.bounce) };
      arbiters.set(key, arb);
    }
    found.forEach(function (c) {
      for (var k = 0; k < arb.contacts.length; k++) {
        var old = arb.contacts[k];
        if (old.key === c.key) { c.pn = old.pn; c.pt = old.pt; break; }
      }
    });
    arb.contacts = found;
    arb.step = stepNo;
  }

  // Everything that's awake against the walls (and the ceiling, if this world has one); icons
  // against each other too. (Windows and notes
  // only ever meet the walls.)
  function findContacts(awake) {
    awake.forEach(function (b) {
      bounds(b);
      walls.forEach(function (w, i) {
        if (i < 3 || W.ceiling) meet(w, b);
        else arbiters.delete(w.id + ":" + b.id);
      });
    });
    var icons = awake.filter(function (b) { return b.icon; });
    for (var i = 0; i < icons.length; i++) {
      for (var j = i + 1; j < icons.length; j++) {
        var A = icons[i], B = icons[j];
        if (A.id > B.id) { A = icons[j]; B = icons[i]; }
        if (A.box[0] > B.box[2] + 1 || B.box[0] > A.box[2] + 1 || A.box[1] > B.box[3] + 1 || B.box[1] > A.box[3] + 1) {
          arbiters.delete(A.id + ":" + B.id);
          continue;
        }
        meet(A, B);
      }
    }
  }

  // ---------- solving contacts ----------
  function normalSpeed(A, B, c) {
    return (B.vx - B.w * c.r2y - A.vx + A.w * c.r1y) * c.nx + (B.vy + B.w * c.r2x - A.vy - A.w * c.r1x) * c.ny;
  }
  function slideSpeed(A, B, c) {
    return (B.vx - B.w * c.r2y - A.vx + A.w * c.r1y) * c.ny - (B.vy + B.w * c.r2x - A.vy - A.w * c.r1x) * c.nx;
  }
  function kick(A, B, c, px, py) {
    A.vx -= A.im * px; A.vy -= A.im * py; A.w -= A.ii * (c.r1x * py - c.r1y * px);
    B.vx += B.im * px; B.vy += B.im * py; B.w += B.ii * (c.r2x * py - c.r2y * px);
  }

  function prepare(arb, dt) {
    var A = arb.a, B = arb.b;
    arb.contacts.forEach(function (c) {
      var r1x = c.x - A.x, r1y = c.y - A.y, r2x = c.x - B.x, r2y = c.y - B.y;
      var rn1 = r1x * c.nx + r1y * c.ny, rn2 = r2x * c.nx + r2y * c.ny;
      var rt1 = r1x * c.ny - r1y * c.nx, rt2 = r2x * c.ny - r2y * c.nx;
      var rr1 = r1x * r1x + r1y * r1y, rr2 = r2x * r2x + r2y * r2y;
      c.r1x = r1x; c.r1y = r1y; c.r2x = r2x; c.r2y = r2y;
      c.mn = 1 / (A.im + B.im + A.ii * (rr1 - rn1 * rn1) + B.ii * (rr2 - rn2 * rn2));
      c.mt = 1 / (A.im + B.im + A.ii * (rr1 - rt1 * rt1) + B.ii * (rr2 - rt2 * rt2));
      // A hard hit bounces back with a share of the speed it came in with.
      var vn = normalSpeed(A, B, c);
      c.target = vn < -W.bounceFrom ? -Math.max(arb.bounce, W.bounce) * vn : 0;
      // Overlap past the slop gets moved apart (gently: see PUSH).
      c.push = Math.min(MAX_PUSH, PUSH / dt * Math.max(0, -c.sep - SLOP));
      c.pp = 0;
    });
  }

  // Start from last step's impulses: a resting pile is already nearly solved.
  function warmStart(arb) {
    arb.contacts.forEach(function (c) {
      kick(arb.a, arb.b, c, c.pn * c.nx + c.pt * c.ny, c.pn * c.ny - c.pt * c.nx);
    });
  }

  function solve(arb) {
    var A = arb.a, B = arb.b, f = arb.friction * W.friction;
    arb.contacts.forEach(function (c) {
      // Not moving into each other (or bouncing off at the target speed)...
      var dp = c.mn * (c.target - normalSpeed(A, B, c)), p0 = c.pn;
      c.pn = Math.max(p0 + dp, 0);
      dp = c.pn - p0;
      kick(A, B, c, dp * c.nx, dp * c.ny);
      // ...and not sliding, up to friction times how hard they press together.
      var dt = -c.mt * slideSpeed(A, B, c), t0 = c.pt, max = f * c.pn;
      c.pt = Math.max(-max, Math.min(max, t0 + dt));
      dt = c.pt - t0;
      kick(A, B, c, dt * c.ny, -dt * c.nx);
    });
  }

  // Moving overlapping things apart, with speeds that only last this step.
  function pushApart(arb) {
    var A = arb.a, B = arb.b;
    arb.contacts.forEach(function (c) {
      var vn = (B.px - B.pw * c.r2y - A.px + A.pw * c.r1y) * c.nx + (B.py + B.pw * c.r2x - A.py - A.pw * c.r1x) * c.ny;
      var dp = c.mn * (c.push - vn), p0 = c.pp;
      c.pp = Math.max(p0 + dp, 0);
      dp = c.pp - p0;
      var px = dp * c.nx, py = dp * c.ny;
      A.px -= A.im * px; A.py -= A.im * py; A.pw -= A.ii * (c.r1x * py - c.r1y * px);
      B.px += B.im * px; B.py += B.im * py; B.pw += B.ii * (c.r2x * py - c.r2y * px);
    });
  }

  // ---------- holding things ----------
  // A soft spring (Box2D's mouse joint) from the grabbed spot to the pointer: what you hold
  // follows a touch behind, swings from where you hold it, and keeps its speed when you let go.
  function prepareHand(g, dt) {
    var b = g.body, m = 1 / b.im, omega = 2 * Math.PI * HAND_HZ;
    var rx = b.c * g.lx - b.s * g.ly, ry = b.s * g.lx + b.c * g.ly;
    var gamma = 1 / (dt * (2 * m * HAND_DAMPING * omega + dt * m * omega * omega));
    var beta = dt * m * omega * omega * gamma;
    var k11 = b.im + b.ii * ry * ry + gamma, k12 = -b.ii * rx * ry, k22 = b.im + b.ii * rx * rx + gamma;
    var det = 1 / (k11 * k22 - k12 * k12);
    g.m11 = det * k22; g.m12 = -det * k12; g.m22 = det * k11;
    g.rx = rx; g.ry = ry; g.gamma = gamma;
    g.cx = (b.x + rx - g.tx) * beta;
    g.cy = (b.y + ry - g.ty) * beta;
    g.max = dt * HAND_MAX * G * m;
    b.w *= 0.99;                       // (so it settles, hanging from your hand)
    b.vx += b.im * g.ix; b.vy += b.im * g.iy; b.w += b.ii * (rx * g.iy - ry * g.ix);
  }
  function solveHand(g) {
    var b = g.body;
    var ex = b.vx - b.w * g.ry + g.cx + g.gamma * g.ix, ey = b.vy + b.w * g.rx + g.cy + g.gamma * g.iy;
    var ox = g.ix, oy = g.iy;
    g.ix -= g.m11 * ex + g.m12 * ey;
    g.iy -= g.m12 * ex + g.m22 * ey;
    var len = Math.sqrt(g.ix * g.ix + g.iy * g.iy);
    if (len > g.max) { g.ix *= g.max / len; g.iy *= g.max / len; }
    var jx = g.ix - ox, jy = g.iy - oy;
    b.vx += b.im * jx; b.vy += b.im * jy; b.w += b.ii * (g.rx * jy - g.ry * jx);
  }

  // ---------- one step of the world ----------
  function step(dt) {
    stepNo++;
    shake(dt);
    var awake = bodies.filter(function (b) { return !b.group.asleep; });
    if (!awake.length) return;
    findContacts(awake);
    var active = [];
    arbiters.forEach(function (arb) { if (arb.step === stepNo) active.push(arb); });

    if (calm > 0) calm -= dt;
    awake.forEach(function (b) {
      b.vx += W.gx * dt;
      b.vy += W.gy * dt;
      if (W.pull && hole && calm <= 0) suck(b, dt);
      forces.forEach(function (fn) { fn(b, dt); });
      b.vx *= 1 - W.air * dt;
      b.vy *= 1 - W.air * dt;
      b.w *= 1 - W.airSpin * dt;
      b.px = b.py = b.pw = 0;
    });
    active.forEach(function (arb) { prepare(arb, dt); });
    active.forEach(warmStart);
    grabs.forEach(function (g) { prepareHand(g, dt); });
    for (var i = 0; i < ITERATIONS; i++) {
      active.forEach(solve);
      grabs.forEach(solveHand);
    }
    for (i = 0; i < PUSH_ITERATIONS; i++) active.forEach(pushApart);

    awake.forEach(function (b) {
      var v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (v > MAX_SPEED) { b.vx *= MAX_SPEED / v; b.vy *= MAX_SPEED / v; }
      b.w = Math.max(-MAX_SPIN, Math.min(MAX_SPIN, b.w));
      b.x += (b.vx + b.px) * dt;
      b.y += (b.vy + b.py) * dt;
      b.a += (b.w + b.pw) * dt;
      // (Kept between -π and π; the angle a step ago turns with it, so drawing stays smooth.)
      if (b.a > Math.PI) { b.a -= 2 * Math.PI; b.la -= 2 * Math.PI; }
      else if (b.a < -Math.PI) { b.a += 2 * Math.PI; b.la += 2 * Math.PI; }
      b.c = Math.cos(b.a);
      b.s = Math.sin(b.a);
    });
    settle(dt);
  }

  // The black hole pulls harder the closer things are, and sideways a little, so they swirl in
  // instead of falling straight to the middle. Close in, things slow down and clump.
  function suck(b, dt) {
    var dx = hole.x - b.x, dy = hole.y - b.y, r = Math.sqrt(dx * dx + dy * dy) || 1;
    var a = PULL / Math.max(r, 90), ux = dx / r, uy = dy / r;
    b.vx += (ux - uy * SWIRL) * a * dt;
    b.vy += (uy + ux * SWIRL) * a * dt;
    if (r < 160) { var slow = 1 - 3 * dt; b.vx *= slow; b.vy *= slow; b.w *= slow; }
  }

  // Earthquakes: the floor and walls shake back and forth for a few seconds (and things standing
  // on them go flying). The walls really move, so friction and collisions carry the shaking.
  function shake(dt) {
    if (quakeIn > 0) {
      quakeIn -= dt;
      if (quakeIn <= 0) { quakeLeft = 5.5; quakeT = 0; }
    }
    var x = 0, y = 0;
    if (quakeLeft > 0) {
      quakeT += dt;
      quakeLeft -= dt;
      var strength = Math.min(1, quakeT / 0.4) * Math.min(1, Math.max(0, quakeLeft) / 1.5);
      x = strength * (16 * Math.sin(2 * Math.PI * 6.5 * quakeT) + 6 * Math.sin(2 * Math.PI * 13.1 * quakeT + 1));
      y = strength * 6 * Math.sin(2 * Math.PI * 9.3 * quakeT);
      bodies.forEach(function (b) { wake(b.group); });
      if (quakeLeft <= 0) setTimeout(changed, 0);     // (over: let the app know)
    }
    walls.forEach(function (w) {
      w.vx = (x - shakeX) / dt;
      w.vy = (y - shakeY) / dt;
      w.x = w.bx + x;
      w.y = w.by + y;
    });
    shakeX = x;
    shakeY = y;
  }

  // Anything that's been still for a moment sleeps (and stops costing anything) until it's
  // grabbed, hit or the screen changes. Icons sleep and wake together, since they lean on each other.
  // (Not in worlds where nothing ever settles, or while the ground shakes.)
  function settle(dt) {
    var groups = new Set();
    bodies.forEach(function (b) { if (!b.group.asleep) groups.add(b.group); });
    groups.forEach(function (g) { g.still = W.sleep && quakeLeft <= 0 && quakeIn <= 0 && !forces.size; });
    bodies.forEach(function (b) {
      if (b.held || Math.abs(b.w) > SLEEP_SPIN || b.vx * b.vx + b.vy * b.vy > SLEEP_SPEED * SLEEP_SPEED) b.group.still = false;
    });
    groups.forEach(function (g) {
      g.quiet = g.still ? g.quiet + dt : 0;
      if (g.quiet < SLEEP_AFTER) return;
      g.asleep = true;
      bodies.forEach(function (b) { if (b.group === g) b.vx = b.vy = b.w = 0; });
    });
  }
  function wake(g) { if (g) { g.asleep = false; g.quiet = 0; } }
  function wakeAll() { bodies.forEach(function (b) { wake(b.group); }); }

  // ---------- what moves ----------
  // Desktop icons; on bigger screens, windows and sticky notes too (phone windows fill the screen).
  // Not the physics app's own window, so its buttons always stay where you left them.
  function candidates() {
    var list = Array.prototype.slice.call(desktop.querySelectorAll(":scope > .icons > div"));
    if (!phone.matches) {
      desktop.querySelectorAll(":scope > .window, :scope > .stickies > .sticky").forEach(function (el) {
        if (!el.matches(".window-physics, .window-ransom, .window-ransom-pop")) list.push(el);
      });
    }
    return list;
  }
  // On screen, and not maximised (a maximised window just fills the desktop).
  function present(el) {
    if (!el.isConnected || el.hidden || !el.getClientRects().length) return false;
    if (el.classList.contains("window")) return !phone.matches && !el.classList.contains("maximized");
    return true;
  }
  // Ready to join in: not opening, closing, being dragged or resized.
  function ready(el) {
    if (!present(el) || el.style.pointerEvents === "none") return false;
    if (el.matches(".closing, .dragging, .moving, .resizing")) return false;
    return !el.getAnimations || !el.getAnimations().some(function (a) {
      if (a.transitionProperty) return a.transitionProperty === "transform";
      var frames = a.effect && a.effect.getKeyframes ? a.effect.getKeyframes() : [];
      return frames.some(function (f) { return "transform" in f; });
    });
  }
  // Notes are rebuilt whenever one is added or deleted: the new element takes over the old one.
  function keyOf(el) {
    if (el.classList.contains("sticky")) return "note:" + el.dataset.id;
    var btn = el.querySelector(".icon");
    return btn && btn.dataset.key ? "icon:" + btn.dataset.key : null;
  }

  function rand(n) { return (Math.random() * 2 - 1) * n; }

  function adopt(el, from) {
    var feel = el.classList.contains("window") ? WINDOW : el.classList.contains("sticky") ? NOTE : ICON;
    var b = new Body(el, feel);
    el._gravity = b;
    el.style.transition = "";            // (in case it's still floating back from last time)
    el.style.transform = "";
    var mid = measure(b);
    if (from) {
      // Carry on exactly where the old element was.
      b.a = from.a; b.c = from.c; b.s = from.s;
      b.x = from.x + middleX(from) - middleX(b);
      b.y = from.y + middleY(from) - middleY(b);
      b.vx = from.vx; b.vy = from.vy; b.w = from.w;
      if (el.getAnimations) el.getAnimations().forEach(function (a) { a.cancel(); });
    } else {
      b.x = mid.x - b.mx;
      b.y = mid.y - b.my;
      b.w = rand(feel.spin);
      b.vx = rand(feel.drift);
      if (W.kick) nudge(b);
    }
    b.lx = b.x; b.ly = b.y; b.la = b.a;
    b.group = b.icon ? iconGroup : { asleep: false, quiet: 0 };
    wake(b.group);
    bodies.push(b);
    return b;
  }
  // Off it drifts, in a random direction (zero gravity).
  function nudge(b) {
    var a = Math.random() * 2 * Math.PI, v = W.kick * (0.5 + Math.random() * 0.5);
    b.vx += Math.cos(a) * v;
    b.vy += Math.sin(a) * v;
    b.w += rand(b.icon ? 0.8 : 0.25);
  }

  function drop(b) {
    bodies.splice(bodies.indexOf(b), 1);
    b.el._gravity = null;
    b.el.classList.remove("held");
    arbiters.forEach(function (arb, key) { if (arb.a === b || arb.b === b) arbiters.delete(key); });
    grabs.forEach(function (g, id) { if (g.body === b) grabs.delete(id); });
    if (!grabs.size) root.classList.remove("physics-holding");
    wake(b.group);                       // (whatever leaned on it falls)
  }

  // Its size changed (a window's contents, a renamed icon): measure it again, same middle.
  function reshape(b) {
    var x = b.x + middleX(b), y = b.y + middleY(b);
    measure(b);
    b.x = b.lx = x - middleX(b);
    b.y = b.ly = y - middleY(b);
    wake(b.group);
  }

  // Back inside the desktop (after it got smaller, or a ceiling appeared).
  function keepIn(b, d) {
    bounds(b);
    var l = b.box[0], t = b.box[1], r = b.box[2], bottom = b.box[3];
    if (r - l > d.width) b.x += d.left + d.width / 2 - (l + r) / 2;
    else if (l < d.left) b.x += d.left - l;
    else if (r > d.right) b.x -= r - d.right;
    if (bottom > d.bottom) b.y -= bottom - d.bottom;
    else if (W.ceiling && t < d.top) b.y += Math.min(d.top - t, d.bottom - bottom);
    b.lx = b.x; b.ly = b.y;
  }

  // Every frame: notice what's appeared, gone, changed size or stopped being usable.
  function sync() {
    var d = desktop.getBoundingClientRect();
    if (!room || d.left !== room.left || d.top !== room.top || d.width !== room.width || d.height !== room.height) {
      room = d;
      setWalls(d);
      bodies.forEach(function (b) { keepIn(b, d); wake(b.group); });
      if (!hole || !pointer) hole = { x: d.left + d.width / 2, y: d.top + d.height / 2 };
    }
    var gone = new Map();
    bodies.slice().forEach(function (b) {
      var el = b.el;
      if (!el.isConnected) {
        drop(b);
        var key = keyOf(el);
        if (key) gone.set(key, b);
      } else if (!present(el)) {
        drop(b);
        el.style.transform = "";         // (back where TanOS put it, e.g. when minimised)
      } else if (el.offsetWidth !== b.ew || el.offsetHeight !== b.eh) {
        reshape(b);
      }
    });
    candidates().forEach(function (el) {
      if (el._gravity) return;
      var key = gone.size ? keyOf(el) : null;
      if (key && gone.has(key) && present(el)) adopt(el, gone.get(key));
      else if (ready(el)) adopt(el);
    });
  }

  // ---------- drawing ----------
  // Each thing's transform: from where TanOS put it to where it is now, in between the last two
  // steps (so it's smooth at any frame rate). Resting things line up with the pixels again, so
  // their text stays sharp.
  function draw(alpha) {
    var origins = new Map(), out = [];
    var k = (TanOS.zoom ? TanOS.zoom() : 1) * (window.devicePixelRatio || 1);
    bodies.forEach(function (b) {
      var el = b.el, p = el.offsetParent;
      if (!p) return;
      var o = origins.get(p);
      if (!o) {
        var r = p.getBoundingClientRect();
        o = { x: r.left + p.clientLeft - p.scrollLeft, y: r.top + p.clientTop - p.scrollTop };
        origins.set(p, o);
      }
      var a = b.la + (b.a - b.la) * alpha, c = Math.cos(a), s = Math.sin(a);
      var x = b.lx + (b.x - b.lx) * alpha + c * b.mx - s * b.my;
      var y = b.ly + (b.y - b.ly) * alpha + s * b.mx + c * b.my;
      var dx = x - (o.x + el.offsetLeft + el.offsetWidth / 2), dy = y - (o.y + el.offsetTop + el.offsetHeight / 2);
      var deg = a * 180 / Math.PI;
      if (b.group.asleep) {
        var square = Math.round(deg / 90) * 90;
        if (Math.abs(deg - square) < 0.15) deg = square;
        dx = Math.round(dx * k) / k;
        dy = Math.round(dy * k) / k;
      }
      var t = "translate(" + dx.toFixed(2) + "px, " + dy.toFixed(2) + "px) rotate(" + (deg + 0).toFixed(3) + "deg)";
      if (t !== b.drawn) out.push(b, t);
    });
    for (var i = 0; i < out.length; i += 2) { out[i].drawn = out[i + 1]; out[i].el.style.transform = out[i + 1]; }
    if (holeEl && hole && room) holeEl.style.transform = "translate(" + (hole.x - room.left) + "px, " + (hole.y - room.top) + "px)";
    desktop.classList.toggle("quaking", quakeLeft > 0);
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    var elapsed = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    sync();
    if (blastQueued && bodies.length) { blastQueued = false; blast(); }
    var awake = quakeIn > 0 || quakeLeft > 0 || forces.size > 0 || bodies.some(function (b) { return !b.group.asleep; });
    if (awake) {
      acc += elapsed * speed;
      for (var n = 0; acc >= STEP && n < 30; n++) {
        bodies.forEach(function (b) { b.lx = b.x; b.ly = b.y; b.la = b.a; });
        step(STEP);
        acc -= STEP;
      }
      if (acc >= STEP) acc = 0;           // (way behind, e.g. after a hidden tab: skip ahead)
    } else acc = 0;
    draw(awake ? acc / STEP : 1);
  }

  // ---------- grabbing and throwing ----------
  // Icons are grabbed anywhere, windows by the title bar (not its buttons), notes by the top strip.
  function grabbable(t) {
    if (!t || !t.closest) return null;
    var item = t.closest(".icons > div");
    if (item) return item.parentNode.parentNode === desktop ? item : null;
    var bar = t.closest(".titlebar, .sticky-bar");
    if (!bar || t.closest("button")) return null;
    return bar.closest(".window, .sticky");
  }

  function down(e) {
    if (e.button !== 0 || grabs.has(e.pointerId)) return;
    track(e);
    var el = grabbable(e.target), b = el && el._gravity;
    if (!b) return;
    e.preventDefault();
    // Icons and notes aren't dragged the usual way meanwhile. (Windows: wm.js still brings the
    // window to the front, and stands aside from dragging it.)
    if (!el.classList.contains("window")) e.stopPropagation();
    if (el.classList.contains("sticky")) el.style.zIndex = TanOS.raise();
    if (b.icon) el.classList.add("held");
    var dx = e.clientX - b.x, dy = e.clientY - b.y;
    grabs.set(e.pointerId, {
      body: b, el: el,
      lx: b.c * dx + b.s * dy, ly: -b.s * dx + b.c * dy,    // the spot grabbed, on the body
      tx: e.clientX, ty: e.clientY,                          // where the pointer is
      ix: 0, iy: 0,
      sx: e.clientX, sy: e.clientY, moved: false
    });
    b.held++;
    wake(b.group);
    root.classList.add("physics-holding");
    try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
  }

  // The black hole follows the pointer around the desktop.
  function track(e) {
    if (!room || e.clientX < room.left || e.clientX > room.right || e.clientY < room.top || e.clientY > room.bottom) return;
    pointer = { x: e.clientX, y: e.clientY };
    if (W.pull) hole = pointer;
  }

  function move(e) {
    track(e);
    var g = grabs.get(e.pointerId);
    if (!g) return;
    g.tx = e.clientX;
    g.ty = e.clientY;
    if (!g.moved && Math.abs(g.tx - g.sx) + Math.abs(g.ty - g.sy) > 6) g.moved = true;
  }

  function letGo(g, id) {
    grabs.delete(id);
    g.body.held = Math.max(0, g.body.held - 1);
    if (!g.body.held) g.el.classList.remove("held");
    if (!grabs.size) root.classList.remove("physics-holding");
  }
  function up(e) {
    var g = grabs.get(e.pointerId);
    if (!g) return;
    letGo(g, e.pointerId);
    if (g.moved) noClickUntil = performance.now() + 100;    // (it was thrown, not clicked)
  }
  function letGoAll() { grabs.forEach(letGo); }
  function swallowClick(e) {
    if (performance.now() < noClickUntil) { e.stopPropagation(); e.preventDefault(); }
  }

  // ---------- on and off ----------
  function start() {
    on = true;
    root.classList.add("physics");
    if (TanOS.selection) TanOS.selection.clear();
    walls = [makeWall(FLOOR), makeWall(SIDE), makeWall(SIDE), makeWall(SIDE)];
    iconGroup = { asleep: false, quiet: 0 };
    room = null;
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    window.addEventListener("click", swallowClick, true);
    window.addEventListener("blur", letGoAll);
    last = performance.now();
    acc = 0;
    frame = requestAnimationFrame(tick);
  }

  // Everything floats back to where it was (or snaps back at once, for ransom).
  function stop(instant) {
    if (instant && speed !== 1) { speed = 1; if (!on) changed(); }   // (ransom: slow motion ends too)
    if (!on) return;
    on = false;
    world = null;
    W = DEFAULTS;
    quakeIn = quakeLeft = shakeX = shakeY = 0;
    blastQueued = false;
    forces.clear();
    cancelAnimationFrame(frame);
    window.removeEventListener("pointerdown", down, true);
    window.removeEventListener("pointermove", move, true);
    window.removeEventListener("pointerup", up, true);
    window.removeEventListener("pointercancel", up, true);
    window.removeEventListener("click", swallowClick, true);
    window.removeEventListener("blur", letGoAll);
    grabs.clear();
    root.classList.remove("physics", "physics-holding");
    desktop.classList.remove("quaking");
    showHole(false);
    bodies.forEach(function (b) {
      var el = b.el;
      el._gravity = null;
      el.classList.remove("held");
      if (!instant) {
        el.style.transition = "transform .8s cubic-bezier(.3, 1.3, .5, 1)";
        setTimeout(function () { if (!el._gravity) el.style.transition = ""; }, 850);
      }
      el.style.transform = "";
    });
    bodies = [];
    arbiters.clear();
    changed();
  }

  function showHole(show) {
    if (show && !holeEl) {
      holeEl = document.createElement("div");
      holeEl.className = "blackhole";
      holeEl.setAttribute("aria-hidden", "true");
      desktop.appendChild(holeEl);
    } else if (!show && holeEl) {
      holeEl.remove();
      holeEl = null;
    }
  }

  // Into another world (null: back to normal). Things keep going from wherever they are.
  function enter(name) {
    if (!name || !WORLDS[name]) { stop(false); return; }
    if (TanOS.locked || name === world) return;
    var was = on;
    world = name;
    W = Object.assign({}, DEFAULTS, WORLDS[name]);
    if (!was) start();
    calm = 0;
    if (W.pull) hole = pointer || (room ? { x: room.left + room.width / 2, y: room.top + room.height / 2 } : null);
    showHole(W.pull);
    if (was) {
      if (room) bodies.forEach(function (b) { keepIn(b, room); });
      if (W.kick) bodies.forEach(nudge);
      wakeAll();
    }
    changed();
  }

  // The ground shakes (in a world without ground, gravity comes on first and things fall).
  function earthquake() {
    if (TanOS.locked) return;
    if (!GROUNDED[world]) { enter("gravity"); quakeIn = 0.9; }
    else if (quakeLeft <= 0) quakeIn = 0.05;
    changed();
  }

  // Everything is blown away from the middle of the floor (or the ceiling, or the black hole).
  function explode() {
    if (TanOS.locked) return;
    if (!on) enter("gravity");
    blastQueued = true;
  }
  function blast() {
    var d = room, o;
    if (W.pull && hole) o = hole;
    else o = { x: d.left + d.width / 2, y: W.gy > 0 ? d.bottom : W.gy < 0 ? d.top : d.top + d.height / 2 };
    bodies.forEach(function (b) {
      var dx = b.x - o.x, dy = b.y - o.y, r = Math.sqrt(dx * dx + dy * dy) || 1;
      var v = 900 + 2200 * Math.max(0, 1 - r / 1400);
      b.vx += dx / r * v;
      b.vy += dy / r * v;
      b.w += rand(b.icon ? 10 : 2.5);
    });
    calm = 1;                            // (the black hole lets go for a moment)
    wakeAll();
  }

  function changed() { listeners.forEach(function (fn) { fn(); }); }

  TanOS.physics = {
    world: function () { return world; },
    isOn: function () { return on; },
    quaking: function () { return quakeIn > 0 || quakeLeft > 0; },
    enter: enter,
    off: stop,
    earthquake: earthquake,
    explode: explode,
    onChange: function (fn) { listeners.push(fn); },
    // Is this element moving with the physics (so its usual dragging should stand aside)?
    owns: function (el) { return on && !!el && !!el._gravity; },

    // For weather.js: ---
    // Gravity on, if nothing's moving yet (so there's something for the weather to push).
    ensure: function () { if (!on && !TanOS.locked) enter("gravity"); return on; },
    // fn(body, dt) every step for every moving thing (body.x, body.y: its middle; vx, vy, w:
    // speeds; box: [left, top, right, bottom]; icon: is it an icon). Returns a function to remove it.
    addForce: function (fn) {
      forces.add(fn);
      wakeAll();
      return function () { forces.delete(fn); };
    },
    // A blast at a point (screen px): everything within radius is thrown away from it.
    impulse: function (x, y, radius, power) {
      bodies.forEach(function (b) {
        var dx = b.x - x, dy = b.y - y, r = Math.sqrt(dx * dx + dy * dy) || 1;
        if (r > radius) return;
        var v = power * (1 - r / radius);
        b.vx += dx / r * v;
        b.vy += dy / r * v - v * 0.35;
        b.w += rand(b.icon ? 8 : 2);
        wake(b.group);
      });
    },
    room: function () { return room; },
    gravity: function () { return { x: W.gx, y: W.gy }; },
    grounded: function () { return !!GROUNDED[world]; },
    // Slow motion: everything (the physics, the weather and the snow) runs at a quarter speed.
    slow: function (yes) { if (yes && TanOS.locked) return; speed = yes ? SLOW : 1; changed(); },
    isSlow: function () { return speed < 1; },
    speed: function () { return speed; }
  };
})();
