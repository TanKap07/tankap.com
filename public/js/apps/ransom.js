// ransom.exe: a suspicious file on the desktop, and a game.
//
// At first TanOS refuses to open it ("can't be verified"). In the terminal,
//   chmod +x ransom.exe
// allows it to run, and its icon starts trembling (glitching too, in the Matrix). That lasts
// for one game, or until the page is reloaded. `cat ransom.exe` hints at the command.
//
// The game: every window closes, everything else is locked, and a skull demands 1000 coins
// within one minute (90 seconds in the Matrix). Coins appear on free spots of the desktop; drag each one onto the skull's
// window to pay 100. Copies of the skull keep popping up on top (close them to reach coins
// underneath). Pay in time and everything unlocks; run out of time and every file, folder and
// app stays locked (until the page is reloaded).
// In the Matrix it's much harder despite the extra time: far more pop-ups, and some coins are
// fakes with a skull on them that take 200 away.
(function () {
  "use strict";

  var GOAL = 1000, COIN = 100, FAKE = -200;
  // How the two modes play: time allowed, pop-ups at the start and how often more come (they
  // never stop), how often coins come and how many can lie around at once (more come as soon as
  // some are used or put in the bin), and the chance a coin is a fake.
  // (In the Matrix there's one stream of coins, and each one is real or fake by chance, leaning
  // a little towards fake.)
  var NORMAL = { seconds: 60, burst: 7, popEvery: [2500, 5000], coinEvery: [1900, 3400], maxCoins: 10, fakeChance: 0 };
  var HARD = { seconds: 90, burst: 12, popEvery: [800, 1700], coinEvery: [1700, 3000], maxCoins: 12, fakeChance: 0.55 };
  var phone = window.matchMedia("(max-width: 640px)");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Allowed to run? Only until it's played or the page is reloaded.
  var allowed = false;
  function trusted() { return allowed; }
  function setTrusted(on) {
    allowed = on;
    document.querySelectorAll(".icon-ransom").forEach(function (b) { b.classList.toggle("trusted", on); });
  }

  // The skull (drawn once in icons.js): the main window, every pop-up and the fake coins.
  var SKULL = TanOS.skull();
  var COIN_SKULL = TanOS.skull("skull-coin");

  // ---------- the file ----------
  var root = TanOS.fs.root;
  TanOS.fs.attach(root, {
    type: "app", name: "ransom.exe", app: "ransom", glyph: "ransom", hidden: false,
    // What `cat ransom.exe` shows: mostly noise, with a hint in it.
    cat: function () {
      return "MZ··▓▒░ PE \u00b7\u00b7 .text .rdata ░▒▓ ¤¤ 0x4d5a9000 ▒▓\n" +
        "▓▒ this program cannot be run in TanOS mode ▒▓░··░\n" +
        "░▒▓ status: untrusted ▓▒ owner: ??? ▒░ ¤ 0xDEADBEEF\n" +
        "▒▓ to let it run anyway: chmod +x ransom.exe ▓▒░·";
    }
  });

  // ---------- opening it ----------
  function open() {
    if (game) { TanOS.focusWindow(game.main); return game.main; }
    if (!trusted()) {
      return TanOS.alert({
        title: "ransom.exe",
        heading: "“ransom.exe” can’t be opened.",
        text: "TanOS couldn’t verify this file. It may be damaged or contain something unexpected.",
        note: "If you trust where it came from, change its permissions to let it run."
      });
    }
    if (phone.matches) {
      return TanOS.alert({ title: "ransom.exe", heading: "ransom.exe needs a bigger screen.", text: "Try it on a computer." });
    }
    return start();
  }

  // (While its own game is running, everything else is locked, but ransom.exe still answers.)
  TanOS.register("ransom", { title: "ransom.exe", open: open, whileLocked: function () { return !!game; } });

  // ---------- the terminal side ----------
  // `chmod +x ransom.exe` / `chmod -x ransom.exe` (the chmod command itself is in terminal.js).
  TanOS.perms.hooks["~/ransom.exe"] = {
    plus: async function (print) {
      if (trusted()) return print("ransom.exe is already allowed to run.", "t-dim");
      var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
      print("scanning ransom.exe\u2026", "t-dim");
      await wait(700);
      print("signature: unknown publisher", "t-dim");
      await wait(500);
      print("\u26a0 TanOS can\u2019t vouch for this file. You\u2019re on your own.", "t-red");
      await wait(500);
      setTrusted(true);
      print("ransom.exe can now be opened.", "t-green");
    },
    minus: function (print) {
      setTrusted(false);
      print("ransom.exe is no longer allowed to run.", "t-dim");
    }
  };

  // ---------- the game ----------
  var game = null;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  // Lock or unlock everything else (wm.js and tanos.js refuse to open anything while locked).
  function lockAll(why) {
    TanOS.locked = why;
    document.documentElement.classList.toggle("tanos-locked", !!why);
  }

  function start() {
    var hard = TanOS.getTheme() === "matrix";
    var mode = hard ? HARD : NORMAL;
    setTrusted(false);                 // one game per chmod
    TanOS.closeAllExcept();            // every window closes first
    lockAll({ title: "ransom", heading: "Not now.", text: "ransom.exe has locked your files until it gets its 1000 coins." });
    var body = document.createElement("div");
    body.className = "ransom";
    body.innerHTML =
      SKULL +
      '<p class="ransom-demand">YOU OWE ME <strong>1000 COINS</strong></p>' +
      '<div class="ransom-bar" aria-hidden="true"><span></span></div>' +
      '<p class="ransom-paid" aria-live="polite">paid 0 / 1000</p>' +
      '<p class="ransom-time"></p>' +
      '<div class="ransom-drop">drag coins here to pay</div>';
    var main = TanOS.openWindow({ id: "ransom", title: "ransom.exe", body: body, width: 340, noClose: true, system: true, fixed: true });
    if (!main) { lockAll(null); return null; }
    main.el.classList.add("window-ransom");
    centre(main);
    if (hard) body.classList.add("ransom-hard");

    game = {
      main: main, body: body, paid: 0, pops: [], coins: [], timers: [], mode: mode,
      ends: Date.now() + mode.seconds * 1000
    };

    // A burst of pop-ups first, then more every few seconds (much more often in the Matrix).
    for (var i = 0; i < mode.burst; i++) later(popUp, 250 + i * 140);
    loop(popUp, mode.popEvery[0], mode.popEvery[1]);
    // Coins: a couple straight away, then one every couple of seconds.
    later(spawnCoin, 600);
    later(spawnCoin, 1100);
    loop(spawnCoin, mode.coinEvery[0], mode.coinEvery[1]);
    game.timers.push(setInterval(tick, 200));
    tick();
    return main;
  }

  // The skull's window sits in the middle of the desktop and can't be moved (it re-centres if
  // the browser window changes size).
  function centre(win) {
    var d = TanOS.desktop;
    win.x = Math.max(0, Math.round((d.clientWidth - win.el.offsetWidth) / 2));
    win.y = Math.max(0, Math.round((d.clientHeight - win.el.offsetHeight) / 2));
    win.el.style.left = win.x + "px";
    win.el.style.top = win.y + "px";
  }
  window.addEventListener("resize", function () {
    if (!game) return;
    centre(game.main);
    // Coins the window has now moved over (or that are off screen) hop to another free spot.
    var d = TanOS.desktop;
    game.coins.slice().forEach(function (coin) {
      if (coin.classList.contains("held")) return;
      var r = { x: coin.offsetLeft, y: coin.offsetTop, w: 52, h: 40 };
      var off = r.x + r.w > d.clientWidth || r.y + r.h > d.clientHeight;
      if (!off && !underMain(r)) return;
      var cell = freeSpot(coin);
      if (cell) place(coin, cell);
      else { game.coins.splice(game.coins.indexOf(coin), 1); coin.remove(); }
    });
  });

  // Does a desktop cell overlap the skull's window? (Coins never appear under or on it.)
  function underMain(rect) {
    var el = game.main.el, m = 12;
    return rect.x < el.offsetLeft + el.offsetWidth + m && rect.x + rect.w > el.offsetLeft - m &&
           rect.y < el.offsetTop + el.offsetHeight + m && rect.y + rect.h > el.offsetTop - m;
  }

  function later(fn, ms) { game.timers.push(setTimeout(fn, ms)); }
  function loop(fn, min, max) {
    var g = game;
    (function next() {
      g.timers.push(setTimeout(function () { if (game === g) { fn(); next(); } }, rand(min, max)));
    })();
  }

  function tick() {
    if (!game) return;
    var left = Math.max(0, game.ends - Date.now());
    var s = Math.ceil(left / 1000);
    var t = game.body.querySelector(".ransom-time");
    t.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    t.classList.toggle("urgent", s <= 10);
    // The heartbeat in the top bar races, and races harder in the last ten seconds.
    TanOS.heartRace = s <= 10 ? 0.3 : 0.5;
    if (left <= 0) lose();
  }

  // ---------- pop-ups (the annoyances) ----------
  var TITLES = ["YOU OWE ME", "pay up", "ransom.exe", "tick tock", "1000 COINS", "where's my money", "don't ignore me"];
  function popUp() {
    if (!game) return;
    var body = document.createElement("div");
    body.className = "ransom ransom-pop";
    body.innerHTML = SKULL + '<p class="ransom-demand">YOU OWE ME <strong>1000 COINS</strong></p>';
    var win = TanOS.openWindow({
      id: "ransom-pop:" + Date.now() + Math.random(),
      title: pick(TITLES),
      body: body,
      width: Math.round(rand(200, 290)),
      system: true,
      onclose: function () { if (game) game.pops.splice(game.pops.indexOf(win), 1); }
    });
    if (!win) return;
    win.el.classList.add("window-ransom-pop");
    win.el.style.setProperty("--glitch-delay", (-Math.random() * 3).toFixed(2) + "s");   // (each glitches at its own moment)
    // Anywhere on the desktop.
    var d = TanOS.desktop;
    win.x = Math.round(rand(0, Math.max(0, d.clientWidth - win.el.offsetWidth)));
    win.y = Math.round(rand(0, Math.max(0, d.clientHeight - win.el.offsetHeight)));
    win.el.style.left = win.x + "px";
    win.el.style.top = win.y + "px";
    game.pops.push(win);
  }

  // ---------- coins ----------
  // A random free spot for a coin: no desktop icon, no other coin and not the skull's window.
  // (Pop-ups don't count: they're meant to hide coins.)
  function freeSpot(except) {
    var grid = TanOS.desktopGrid;
    var free = grid.freeCells().filter(function (c) {
      if (underMain(grid.cell(c[0], c[1]))) return false;
      return !game.coins.some(function (coin) { return coin !== except && coin._cell && coin._cell[0] === c[0] && coin._cell[1] === c[1]; });
    });
    return free.length ? pick(free) : null;
  }
  function place(coin, cell) {
    var r = TanOS.desktopGrid.cell(cell[0], cell[1]);
    coin._cell = cell;
    coin.style.left = r.x + r.w / 2 - 26 + "px";
    coin.style.top = r.y + r.h / 2 - 22 + "px";
  }

  function spawnCoin() {
    // Coins stay until they're used or binned; with enough lying around, new ones wait.
    if (!game || game.coins.length >= game.mode.maxCoins) return;
    var cell = freeSpot(null);
    if (!cell) return;
    var coin = document.createElement("div");
    // In the Matrix some coins are fakes: same coin, but a little skull instead of the C, and
    // dropping one takes 200 away.
    var fake = Math.random() < game.mode.fakeChance;
    coin.className = "coin" + (fake ? " coin-fake" : "");
    coin._value = fake ? FAKE : COIN;
    coin.setAttribute("role", "img");
    coin.setAttribute("aria-label", fake ? "A fake coin with a skull on it." : "A coin worth 100. Drag it onto ransom.exe.");
    coin.innerHTML = '<span class="coin-face">' + (fake ? COIN_SKULL : "C") + "</span>";
    place(coin, cell);
    TanOS.desktop.appendChild(coin);
    game.coins.push(coin);
    dragCoin(coin);
  }

  function dragCoin(coin) {
    var start = null;
    coin.addEventListener("pointerdown", function (e) {
      if (e.button > 0 || !game) return;
      e.preventDefault();
      start = { x: e.clientX, y: e.clientY, left: coin.offsetLeft, top: coin.offsetTop };
      coin.classList.add("held");
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", drop);
      window.addEventListener("pointercancel", drop);
    });
    function move(e) {
      if (!start) return;
      coin.style.left = start.left + e.clientX - start.x + "px";
      coin.style.top = start.top + e.clientY - start.y + "px";
    }
    function drop(e) {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", drop);
      if (!start) return;
      start = null;
      coin.classList.remove("held");
      coin._cell = null;
      if (!game) return;
      // Whatever is under the pointer (the coin ignores the pointer while held, see css).
      var under = document.elementFromPoint(e.clientX, e.clientY);
      if (under && game.main.el.contains(under)) pay(coin);
      else if (TanOS.overBin && TanOS.overBin(e.clientX, e.clientY)) toBin(coin);
    }
  }

  function pay(coin) {
    game.coins.splice(game.coins.indexOf(coin), 1);
    coin.classList.add("paid");
    setTimeout(function () { coin.remove(); }, 250);
    game.paid += coin._value;
    var b = game.body;
    b.querySelector(".ransom-paid").textContent = "paid " + game.paid + " / " + GOAL;
    b.querySelector(".ransom-bar span").style.width = Math.max(0, game.paid / GOAL * 100) + "%";
    var flash = coin._value < 0 ? "lost" : "got";
    b.classList.remove("got", "lost");
    void b.offsetWidth;
    b.classList.add(flash);
    // The window glows: gold for a real coin (bright green in the Matrix), a murky dark green
    // for a fake one.
    var glow = coin._value < 0 ? "glow-fake" : "glow-real";
    var el = game.main.el;
    el.classList.remove("glow-real", "glow-fake");
    void el.offsetWidth;
    el.classList.add(glow);
    if (game.paid >= GOAL) win();
  }

  // Dropped on the bin: out of the way, into the bin, until the game ends.
  function toBin(coin) {
    game.coins.splice(game.coins.indexOf(coin), 1);
    coin.classList.add("paid");
    setTimeout(function () { coin.remove(); }, 250);
    if (TanOS.bin) TanOS.bin.addItem({ name: coin._value < 0 ? "coin with a skull" : "coin", glyph: coin._value < 0 ? "fakecoin" : "coin", tag: "ransom" });
  }

  // ---------- the end ----------
  function stop() {
    var g = game;
    game = null;
    TanOS.heartRace = null;                  // the heart calms down again
    g.timers.forEach(function (t) { clearTimeout(t); clearInterval(t); });
    g.coins.forEach(function (c) { c.remove(); });
    g.pops.slice().forEach(function (w) { TanOS.closeWindow(w); });
    if (TanOS.bin) TanOS.bin.clearTag("ransom");      // coins in the bin are gone too
    return g;
  }

  function win() {
    var g = stop();
    var hard = g.mode === HARD;
    lockAll(null);
    g.main.noClose = false;
    g.body.classList.add("ransom-done");
    g.body.innerHTML = SKULL +
      '<p class="ransom-demand"><strong>PAID.</strong> Pleasure doing business.</p>' +
      // A hint at the Matrix mode, after beating the normal one.
      (hard ? "" : '<p class="ransom-hint">You haven\u2019t seen me in <span class="matrix-text glitch-text" data-text="black and green">black and green</span> yet\u2026</p>');
    achieve(hard ? "matrix" : "normal");
    setTimeout(function () { TanOS.closeWindow(g.main); }, hard ? 3500 : 6000);
  }

  function lose() {
    var g = stop();
    g.main.noClose = false;
    TanOS.closeAllExcept("ransom");
    // Everything stays locked (until the page is reloaded).
    lockAll({ title: "ransom", heading: "You didn\u2019t pay.", text: "So now it\u2019s all mine. Every file, folder and app stays locked, and there\u2019s nothing you can do about it." });
    // The skull's own window gives the bad news, instead of a new pop-up.
    g.body.classList.add("ransom-done", "ransom-lost");
    g.body.innerHTML = SKULL +
      '<p class="ransom-demand"><strong>TIME\u2019S UP.</strong></p>' +
      '<p class="ransom-paid">Your files are locked. Every file, folder and app is mine now.</p>';
  }

  // ---------- the achievement ----------
  // Beating the game puts a skull next to the logo in the top bar (remembered in the browser).
  // Hovering it says what you did. Beating the Matrix mode turns it green and glitchy, and once
  // you have that one, it's the only one shown.
  var ACH_KEY = "tanos-ransom-beaten";
  var badge = null;

  function achieved() { try { return localStorage.getItem(ACH_KEY); } catch (e) { return null; } }

  function achieve(level) {
    if (level === "normal" && achieved() === "matrix") return;
    try { localStorage.setItem(ACH_KEY, level); } catch (e) {}
    showBadge(level);
  }

  function showBadge(level) {
    if (!level) return;
    if (!badge) {
      badge = document.createElement("button");
      badge.type = "button";
      badge.className = "ach";
      var exit = document.getElementById("matrix-exit");
      exit.parentNode.insertBefore(badge, exit.nextSibling);
    }
    var matrix = level === "matrix";
    badge.classList.toggle("ach-matrix", matrix);
    badge.setAttribute("aria-label", matrix ? "You found and beat Ransom: Matrix Mode. Congrats!" : "You found and beat Ransom. Congrats!");
    badge.innerHTML = TanOS.skull() +
      '<span class="ach-tip" aria-hidden="true">You found and beat ' +
        (matrix ? '<span class="matrix-text glitch-text" data-text="Ransom: Matrix Mode">Ransom: Matrix Mode</span>'
                : '<span class="rainbow-text">Ransom</span>') +
      ". Congrats!</span>";
  }

  showBadge(achieved());
})();
