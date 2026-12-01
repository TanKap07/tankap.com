// Top bar: logo, focused-window title, minimised windows, heartbeat and clock.
(function () {
  "use strict";

  var clock = document.getElementById("clock");
  var title = document.getElementById("topbar-title");

  // Clock in the visitor's own time zone, e.g. "Sun 29 Nov 14:05" (date hidden on phones).
  function tick() {
    var now = new Date();
    var date = now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
    var time = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    clock.dateTime = now.toISOString();
    clock.innerHTML = '<span class="date">' + date + " </span>" + time;
  }
  tick();
  // Update right as each minute starts, then every minute.
  setTimeout(function () { tick(); setInterval(tick, 60000); }, 60000 - (Date.now() % 60000));

  // The middle of the bar shows whichever window is focused; "desktop" when none is.
  TanOS.setTitle = function (name) {
    title.textContent = name || "desktop";
  };

  // Minimised windows: one small button each, which brings its window back.
  var tray = document.getElementById("tray");
  TanOS.renderTray = function (wins) {
    tray.innerHTML = "";
    wins.forEach(function (w) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "bar-btn tray-item";
      b.dataset.id = w.id;
      b.textContent = w.title;
      b.title = "Restore " + w.title;
      b.setAttribute("aria-label", "Restore " + w.title);
      b.addEventListener("click", function () { TanOS.focusWindow(w); });
      tray.appendChild(b);
    });
  };

  // Heartbeat: a calm 1.6 s beat that speeds up while someone types fast in the terminal, and
  // races while ransom.exe is being fought (TanOS.heartRace: seconds per beat, or null).
  // The pulse is moved frame by frame (rather than with a CSS animation) so that changing
  // its speed never makes it jump: only how fast it travels changes, never where it is.
  var beat = document.querySelector(".pulse-beat");
  var presses = [];
  var speed = 1.6;          // seconds per beat right now
  var phase = 0;            // how far along the current beat (0 to 1)
  var last = null;
  TanOS.onTerminalKey = function () { presses.push(performance.now()); };

  function frame(now) {
    if (last === null) last = now;
    var dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    presses = presses.filter(function (t) { return now - t < 2000; });
    var target = Math.max(0.4, 1.6 - (presses.length / 2) * 0.16);
    if (TanOS.heartRace) target = Math.min(target, TanOS.heartRace);
    // Ease towards the target speed: quick to speed up, gentle to calm down.
    var rate = target < speed ? 3 : 0.8;
    speed += (target - speed) * Math.min(1, rate * dt);
    phase = (phase + dt / speed) % 1;
    beat.style.strokeDashoffset = String(100 - phase * 100);
    requestAnimationFrame(frame);
  }
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) requestAnimationFrame(frame);

  // A secret: click the heartbeat and it gives one hard beat. Click it ten times quickly and it
  // flatlines for a moment, with a beep-like flash.
  var pulse = document.querySelector(".pulse");
  var flat = document.createElementNS("http://www.w3.org/2000/svg", "path");
  flat.setAttribute("class", "pulse-flat");
  flat.setAttribute("d", "M0 8 H48");
  flat.setAttribute("fill", "none");
  flat.setAttribute("stroke", "currentColor");
  flat.setAttribute("stroke-width", "1.6");
  pulse.appendChild(flat);
  var clicks = [], flatTimer = null;
  pulse.addEventListener("click", function () {
    if (pulse.classList.contains("flatline")) return;
    var now = Date.now();
    clicks = clicks.filter(function (t) { return now - t < 3000; });
    clicks.push(now);
    if (clicks.length >= 10) {
      clicks = [];
      pulse.classList.remove("hard");
      pulse.classList.add("flatline");
      clearTimeout(flatTimer);
      flatTimer = setTimeout(function () { pulse.classList.remove("flatline"); phase = 0; }, 3500);
      return;
    }
    pulse.classList.remove("hard");
    void pulse.getBoundingClientRect();
    pulse.classList.add("hard");
  });
  pulse.addEventListener("animationend", function (e) { if (e.animationName === "pulse-hard") pulse.classList.remove("hard"); });

  // The logo: "Matrix" in the Matrix, "TanOS" the rest of the time. In the Matrix an [exit]
  // button next to it is the way out (not while ransom.exe has things locked).
  var logoWord = document.querySelector(".menu-btn .logo-word");
  var exitBtn = document.getElementById("matrix-exit");
  TanOS.exitMatrix = function () {
    if (TanOS.getTheme() === "matrix" && !TanOS.locked) TanOS.setTheme("dark");
  };
  function syncLogo() {
    var matrix = TanOS.getTheme() === "matrix";
    if (logoWord) logoWord.textContent = matrix ? "Matrix" : "TanOS";
    if (exitBtn) exitBtn.hidden = !matrix;
  }
  if (exitBtn) exitBtn.addEventListener("click", TanOS.exitMatrix);
  TanOS.onThemeChange = syncLogo;
  syncLogo();
})();
