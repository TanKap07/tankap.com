// Screensaver: after a while without any real mouse, touch or keyboard activity (two minutes
// unless changed in Settings), or when the clock is clicked, one of a few screensavers fills the
// screen. A click, tap or key press brings TanOS back; moving the mouse doesn't. Colours all
// come from the current theme.
(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  // ---------- the screensavers ----------
  // Each one builds its content into the screensaver and returns a function that stops it.
  var SAVERS = {
    // A heart monitor: a glowing pen sweeps from left to right, drawing a real-looking
    // heartbeat (P, QRS and T waves) at about 70 beats a minute. The old trace slowly fades,
    // like the glow on a real monitor, and the pen draws over it on the next pass.
    heartbeat: {
      name: "heartbeat",
      start: function (el) {
        el.innerHTML = "<canvas class='saver-monitor'></canvas>";
        var canvas = el.firstChild, ctx = canvas.getContext("2d");
        var color = getComputedStyle(document.documentElement).getPropertyValue("--red").trim() || "#f38ba8";
        // The same colour fully see-through, so the pen's halo fades without going grey.
        var clear = /^#[0-9a-f]{6}$/i.test(color) ? color + "00" : "transparent";
        var dpr = Math.min(2, window.devicePixelRatio || 1);
        var SPEED = 260;                 // pixels per second
        var GAP = 36;                    // blank space just ahead of the pen
        var W, H, ys, ages, head = 0, phase = 0.6, period = 0.86, raf = 0, last = null;

        // One beat, as a sum of soft bumps. p goes from 0 to 1; the result is up to about 1.
        function bump(p, mu, sd, a) { var d = (p - mu) / sd; return a * Math.exp(-d * d / 2); }
        function beat(p) {
          return bump(p, 0.16, 0.028, 0.12) +      // P wave
                 bump(p, 0.285, 0.009, -0.14) +    // Q
                 bump(p, 0.31, 0.011, 1) +         // R, the tall spike
                 bump(p, 0.338, 0.012, -0.28) +    // S
                 bump(p, 0.56, 0.05, 0.26);        // T wave
        }

        function size() {
          W = el.clientWidth;
          H = el.clientHeight;
          canvas.width = W * dpr;
          canvas.height = H * dpr;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ys = new Float32Array(W);
          ages = new Float32Array(W).fill(1e9);     // seconds since each column was drawn
          head = Math.min(head, W - 1);
        }

        // Move the pen on by dt seconds, filling in every column it passes.
        function advance(dt) {
          var cols = SPEED * dt, n = Math.floor(head + cols) - Math.floor(head);
          for (var i = 0; i < ages.length; i++) ages[i] += dt;
          for (var k = 1; k <= n; k++) {
            phase += 1 / SPEED / period;   // each column is 1/SPEED seconds of time
            if (phase >= 1) { phase -= 1; period = 0.8 + Math.random() * 0.12; }
            var x = (Math.floor(head) + k) % W;
            ys[x] = beat(phase);
            ages[x] = (n - k) / SPEED;
          }
          head = (head + cols) % W;
        }

        function draw() {
          var mid = H / 2, amp = Math.min(H * 0.22, 170), life = W / SPEED;
          ctx.clearRect(0, 0, W, H);
          ctx.lineJoin = "round";
          ctx.lineCap = "butt";              // round ends would overlap and show as beads
          ctx.strokeStyle = color;
          // Draw in short pieces so each can fade by its age; two passes give a soft glow.
          [[7, 0.12], [2.2, 1]].forEach(function (pass) {
            ctx.lineWidth = pass[0];
            for (var start = 0; start < W; start += 12) {
              var end = Math.min(W - 1, start + 12), age = ages[start];
              if (age > life) continue;
              var fade = Math.pow(1 - age / life, 1.6);
              ctx.globalAlpha = pass[1] * fade;
              ctx.beginPath();
              var open = false;
              for (var x = start; x <= end; x++) {
                var ahead = (x - head + W) % W;
                if (ahead > 0 && ahead < GAP || ages[x] > life) { open = false; continue; }
                var y = mid - ys[x] * amp;
                if (open) ctx.lineTo(x, y); else { ctx.moveTo(x, y); open = true; }
              }
              ctx.stroke();
            }
          });
          // The pen: a bright dot with a soft halo.
          var hx = Math.floor(head), hy = mid - ys[hx] * amp;
          var halo = ctx.createRadialGradient(hx, hy, 0, hx, hy, 26);
          halo.addColorStop(0, color);
          halo.addColorStop(1, clear);
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = halo;
          ctx.fillRect(hx - 26, hy - 26, 52, 52);
          ctx.globalAlpha = 1;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(hx, hy, 3.2, 0, 6.283);
          ctx.fill();
        }

        function frame(now) {
          if (last === null) last = now;
          advance(Math.min(0.05, (now - last) / 1000));
          last = now;
          draw();
          raf = requestAnimationFrame(frame);
        }

        size();
        window.addEventListener("resize", size);
        if (reduce.matches) {
          // A still picture: one full sweep, all at full brightness.
          for (var t = 0; t < W; t += 4) advance(4 / SPEED);
          ages.fill(0);
          draw();
        } else raf = requestAnimationFrame(frame);
        return function () { cancelAnimationFrame(raf); window.removeEventListener("resize", size); };
      }
    },

    // The TanOS logo drifts around and bounces off the edges, changing colour at every bounce.
    bounce: {
      name: "bouncing logo",
      start: function (el) {
        el.innerHTML = '<div class="saver-bounce"><span class="logo-mark">TK</span><span class="logo-word">TanOS</span></div>';
        var logo = el.firstChild;
        var colors = ["--mauve", "--peach", "--blue", "--green", "--yellow", "--pink", "--red"];
        var c = 0;
        var x = Math.random() * 200, y = Math.random() * 200;
        var vx = 90, vy = 70;            // pixels per second
        var last = null, raf = 0;
        function frame(now) {
          if (last === null) last = now;
          var dt = Math.min(0.05, (now - last) / 1000);
          last = now;
          var maxX = el.clientWidth - logo.offsetWidth, maxY = el.clientHeight - logo.offsetHeight;
          x += vx * dt;
          y += vy * dt;
          var hit = false;
          if (x <= 0 || x >= maxX) { vx = -vx; x = Math.min(Math.max(x, 0), maxX); hit = true; }
          if (y <= 0 || y >= maxY) { vy = -vy; y = Math.min(Math.max(y, 0), maxY); hit = true; }
          if (hit) { c = (c + 1) % colors.length; logo.style.setProperty("--logo", "var(" + colors[c] + ")"); }
          logo.style.transform = "translate(" + x + "px," + y + "px)";
          raf = requestAnimationFrame(frame);
        }
        if (reduce.matches) logo.style.transform = "translate(40vw, 45vh)";
        else raf = requestAnimationFrame(frame);
        return function () { cancelAnimationFrame(raf); };
      }
    },

    // A big clock, slowly floating up and down.
    clock: {
      name: "clock",
      start: function (el) {
        el.innerHTML = '<div class="saver-float saver-clock"><div class="saver-time"></div><div class="saver-date"></div></div>';
        var time = el.querySelector(".saver-time"), date = el.querySelector(".saver-date");
        function tick() {
          var now = new Date();
          time.textContent = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
          date.textContent = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
        }
        tick();
        var timer = setInterval(tick, 1000);
        return function () { clearInterval(timer); };
      }
    },

    // Flying through stars.
    stars: {
      name: "starfield",
      start: function (el) {
        el.innerHTML = "<canvas class='saver-stars'></canvas>";
        var canvas = el.firstChild, ctx = canvas.getContext("2d");
        var color = getComputedStyle(document.documentElement).getPropertyValue("--text").trim() || "#cdd6f4";
        var dpr = Math.min(2, window.devicePixelRatio || 1);
        var W, H, stars = [], raf = 0, last = null;
        function size() {
          W = canvas.width = el.clientWidth * dpr;
          H = canvas.height = el.clientHeight * dpr;
        }
        // x and y are spread so every star starts on screen; z is its distance (1 = far away).
        function star(z) {
          z = z || Math.random() * 0.9 + 0.1;
          return { x: (Math.random() * 2 - 1) * z, y: (Math.random() * 2 - 1) * z, z: z };
        }
        size();
        for (var i = 0; i < 420; i++) stars.push(star());
        window.addEventListener("resize", size);
        function frame(now) {
          if (last === null) last = now;
          var dt = Math.min(0.05, (now - last) / 1000);
          last = now;
          ctx.clearRect(0, 0, W, H);
          ctx.fillStyle = color;
          stars.forEach(function (s, i) {
            s.z -= dt * 0.16;
            var px = W / 2 + (s.x / s.z) * W / 2, py = H / 2 + (s.y / s.z) * H / 2;
            if (s.z <= 0.02 || px < 0 || px > W || py < 0 || py > H) { stars[i] = star(1); return; }
            var r = (0.4 + (1 - s.z) * 2.4) * dpr;
            ctx.globalAlpha = Math.min(1, 0.15 + (1 - s.z) * 1.2);
            ctx.beginPath();
            ctx.arc(px, py, r, 0, 6.283);
            ctx.fill();
          });
          raf = requestAnimationFrame(frame);
        }
        if (reduce.matches) { frame(0); cancelAnimationFrame(raf); }
        else raf = requestAnimationFrame(frame);
        return function () { cancelAnimationFrame(raf); window.removeEventListener("resize", size); };
      }
    }
,

    // Matrix only: columns of glyphs raining down, each with a bright head and a fading trail.
    rain: {
      name: "digital rain",
      matrix: true,
      start: function (el) {
        el.innerHTML = "<canvas class='saver-stars'></canvas>";
        var canvas = el.firstChild, ctx = canvas.getContext("2d");
        var css = getComputedStyle(document.documentElement);
        var green = css.getPropertyValue("--text").trim() || "#00ff41";
        var dark = css.getPropertyValue("--crust").trim() || "#000000";
        var GLYPHS = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789Z:.=*+<>";
        var dpr = Math.min(2, window.devicePixelRatio || 1);
        var SIZE = 18, W, H, cols, drops, speed, raf = 0, last = null, acc = 0;
        function size() {
          W = canvas.width = el.clientWidth * dpr;
          H = canvas.height = el.clientHeight * dpr;
          cols = Math.ceil(W / (SIZE * dpr));
          drops = []; speed = [];
          for (var i = 0; i < cols; i++) {
            var rows = H / (SIZE * dpr);
            drops.push((Math.random() * 1.4 - 1) * rows);    // staggered: some already falling
            speed.push(0.6 + Math.random() * 0.9);
          }
          ctx.fillStyle = dark;
          ctx.fillRect(0, 0, W, H);
        }
        function glyph() { return GLYPHS.charAt(Math.floor(Math.random() * GLYPHS.length)); }
        function step() {
          // Darken everything a little, so older glyphs fade into a trail.
          ctx.globalAlpha = 0.09;
          ctx.fillStyle = dark;
          ctx.fillRect(0, 0, W, H);
          ctx.globalAlpha = 1;
          ctx.font = (SIZE * dpr) + "px " + css.getPropertyValue("--font-ui");
          ctx.textBaseline = "top";
          for (var i = 0; i < cols; i++) {
            var x = i * SIZE * dpr, y = Math.floor(drops[i]) * SIZE * dpr;
            ctx.fillStyle = green;
            ctx.globalAlpha = 0.8;
            ctx.fillText(glyph(), x, y - SIZE * dpr);          // just behind the head
            ctx.globalAlpha = 1;
            ctx.fillStyle = "#d8ffe0";                        // the bright head
            ctx.fillText(glyph(), x, y);
            drops[i] += speed[i];
            if (y > H && Math.random() > 0.975) { drops[i] = 0; speed[i] = 0.6 + Math.random() * 0.9; }
          }
        }
        function frame(now) {
          if (last === null) last = now;
          acc += Math.min(200, now - last);
          last = now;
          while (acc >= 50) { step(); acc -= 50; }           // about 20 steps a second
          raf = requestAnimationFrame(frame);
        }
        size();
        window.addEventListener("resize", size);
        if (reduce.matches) { for (var n = 0; n < 60; n++) step(); }
        else raf = requestAnimationFrame(frame);
        return function () { cancelAnimationFrame(raf); window.removeEventListener("resize", size); };
      }
    }
  };

  // ---------- showing and hiding ----------
  var el = document.createElement("div");
  el.className = "screensaver";
  el.setAttribute("aria-hidden", "true");

  var timer = null;
  var showing = false;
  var stop = null;
  var calmUntil = 0;              // ignore activity briefly after a preview starts
  var lastX = null, lastY = null;

  function show(kind) {
    if (showing || TanOS.locked) return;   // not while ransom.exe has things locked
    // (In the Matrix theme, the Matrix's own screensaver is used.)
    var saver = SAVERS[kind] || SAVERS[TanOS.settings.current("saver")] || SAVERS.stars;
    showing = true;
    document.body.appendChild(el);
    stop = saver.start(el);
    void el.offsetWidth;
    el.classList.add("on");
  }

  function hide() {
    showing = false;
    el.classList.remove("on");
    setTimeout(function () {
      if (showing) return;
      if (stop) { stop(); stop = null; }
      if (el.parentNode) el.remove();
      el.innerHTML = "";
    }, 400);
  }

  function schedule() {
    clearTimeout(timer);
    var minutes = TanOS.settings.get("saverDelay");
    if (minutes > 0) timer = setTimeout(show, minutes * 60 * 1000);
  }

  // Any activity restarts the idle countdown. Only a click, tap or key press closes a
  // screensaver that's showing; moving the mouse or scrolling doesn't.
  function activity() {
    if (!showing) schedule();
  }
  function press() {
    if (Date.now() < calmUntil) return;
    if (showing) hide();
    schedule();
  }

  // Browsers send "mouse moved" events when things animate under a still cursor (like the
  // typing terminal in about_me.md). Those aren't the visitor, so only real movement counts.
  window.addEventListener("pointermove", function (e) {
    if (e.clientX === lastX && e.clientY === lastY) return;
    lastX = e.clientX;
    lastY = e.clientY;
    activity();
  }, { passive: true, capture: true });

  window.addEventListener("wheel", activity, { passive: true, capture: true });
  ["pointerdown", "keydown"].forEach(function (type) {
    window.addEventListener(type, press, { passive: true, capture: true });
  });
  // The press that closes a screensaver shouldn't also click whatever is underneath it.
  el.addEventListener("click", function (e) { e.stopPropagation(); });

  // The clock in the top bar starts the chosen screensaver straight away.
  var clockBtn = document.getElementById("clock-btn");
  if (clockBtn) clockBtn.addEventListener("click", function () { TanOS.showScreensaver(); });
  TanOS.settings.on(function (key) { if (key === "saverDelay") schedule(); });
  schedule();

  // The ones you can pick normally, and the Matrix's own.
  // The starfield is the default, so it's listed first.
  TanOS.screensavers = ["stars"].concat(Object.keys(SAVERS).filter(function (k) { return k !== "stars" && !SAVERS[k].matrix; }))
    .map(function (k) { return [k, SAVERS[k].name]; });
  TanOS.matrixScreensaver = ["rain", SAVERS.rain.name];
  // Try one now (Settings has a preview button).
  TanOS.showScreensaver = function (kind) {
    calmUntil = Date.now() + 700;
    show(kind);
  };
})();
