// Piano app: two playable octaves (C4 to B5), three (from C3) when the window is wide. Click, tap, glide with the mouse held down, or
// play with the computer keyboard while the Piano window is focused.
// One page: the keyboard on top, and what I play (from index.html) underneath.
(function () {
  "use strict";

  var NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
  var WHITE = [0, 2, 4, 5, 7, 9, 11];
  var WHITE_KEYS = "asdfghjkl;'".split("");                       // first 11 white keys
  var BLACK_KEYS = { 61: "w", 63: "e", 66: "t", 68: "y", 70: "u", 73: "o", 75: "p", 78: "]" };

  var byKey = {};      // computer key -> piano key element
  var win = null;

  // ---------- the window ----------
  var body = document.createElement("div");
  body.className = "piano";
  body.innerHTML =
    '<div class="piano-keys" role="group" aria-label="Piano keyboard"></div>' +
    '<div class="piano-repertoire"></div>';
  // The repertoire is the page's own article, moved in here (its "Piano" heading is hidden
  // in the app, piano.css, but stays for the plain no-JavaScript page).
  var repertoire = document.querySelector('#content > article[data-app="piano"]');
  if (repertoire) body.querySelector(".piano-repertoire").appendChild(repertoire);
  var keys = body.querySelector(".piano-keys");

  function makeKey(midi, cls, label, letter) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.dataset.midi = midi;
    b.setAttribute("aria-label", label);
    if (letter) {
      var hint = document.createElement("span");
      hint.className = "piano-hint";
      hint.textContent = letter.toUpperCase();
      b.appendChild(hint);
      byKey[letter] = b;
    }
    return b;
  }

  // Three octaves, C3 to B5. The lowest one only shows when the window is wide enough
  // (piano.css), so phones and the default window keep two. Each white key sits in a slot with
  // the black key after it, so the black keys stay in place whichever octaves are showing.
  var whiteIndex = 0;
  for (var oct = 0; oct < 3; oct++) {
    WHITE.forEach(function (step) {
      var midi = 48 + oct * 12 + step;
      var slot = document.createElement("div");
      slot.className = "pk-slot" + (oct === 0 ? " pk-low" : "");
      // Computer keys start at C4 (A on the keyboard).
      var letter = oct > 0 ? WHITE_KEYS[whiteIndex - 7] : null;
      slot.appendChild(makeKey(midi, "pk-white", NAMES[step] + (3 + oct), letter));
      if ([0, 2, 5, 7, 9].indexOf(step) !== -1) {
        slot.appendChild(makeKey(midi + 1, "pk-black", NAMES[step + 1] + (3 + oct), BLACK_KEYS[midi + 1]));
      }
      keys.appendChild(slot);
      whiteIndex++;
    });
  }

  function flash(key) {
    key.classList.add("on");
    clearTimeout(key._t);
    key._t = setTimeout(function () { key.classList.remove("on"); }, 180);
  }

  // A note rings while its key is held and the damper stops it when you let go.
  var held = new Map();            // key -> sounding note
  function hit(key) {
    lift(key);
    held.set(key, TanOS.audio.play(+key.dataset.midi, { hold: true }));
    flash(key);
  }
  function lift(key) {
    var note = held.get(key);
    if (note) { note.release(); held.delete(key); }
  }
  function liftAll() { held.forEach(function (n, key) { lift(key); }); }

  // Mouse and touch: press, and glide across keys while the mouse is held down.
  var down = false;
  keys.addEventListener("pointerdown", function (e) {
    var key = e.target.closest("button");
    if (!key) return;
    e.preventDefault();
    down = true;
    hit(key);
  });
  keys.addEventListener("pointerover", function (e) {
    var key = e.target.closest("button");
    if (down && key && e.pointerType === "mouse") hit(key);
  });
  // Gliding off a key lets it go, like lifting your finger.
  keys.addEventListener("pointerout", function (e) {
    var key = e.target.closest("button");
    if (down && key && e.pointerType === "mouse" && !key.contains(e.relatedTarget)) lift(key);
  });
  window.addEventListener("pointerup", function () { down = false; liftPointerKeys(); });
  window.addEventListener("pointercancel", function () { down = false; liftPointerKeys(); });
  // Keys held on the computer keyboard keep ringing until their own key comes up.
  var typed = new Set();
  function liftPointerKeys() { held.forEach(function (n, key) { if (!typed.has(key)) lift(key); }); }

  // Enter / Space on a focused key.
  keys.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches("button")) {
      e.preventDefault();
      var key = e.target;
      hit(key);
      setTimeout(function () { if (!typed.has(key)) lift(key); }, 1400);
    }
  });

  // Computer keyboard: only while the Piano window is the focused window, never while typing
  // and never with Ctrl, Cmd or Alt held.
  document.addEventListener("keydown", function (e) {
    if (!win || TanOS.focusedWindow() !== win) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    var el = document.activeElement;
    if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
    var key = byKey[e.key.toLowerCase()];
    if (key) { e.preventDefault(); typed.add(key); hit(key); }
  });
  document.addEventListener("keyup", function (e) {
    var key = byKey[e.key.toLowerCase()];
    if (key && typed.has(key)) { typed.delete(key); lift(key); }
  });
  // Switching to another tab or app lets go of everything.
  window.addEventListener("blur", function () { typed.clear(); liftAll(); });

  // Once the window has opened and the intro wave is done, stop it replaying.
  keys.addEventListener("animationend", function (e) { e.target.style.animation = "none"; });

  // ---------- open ----------
  function open(opener) {
    win = TanOS.openWindow({
      id: "piano",
      title: "piano",
      path: "~/piano",
      body: body,
      // Wide enough for three octaves when the screen has room.
      width: TanOS.desktop.clientWidth >= 1100 ? 900 : 640,
      opener: opener,
      onclose: function () { win = null; }
    });
    win.keys = byKey;   // these keys play notes while the Piano is focused
    TanOS.audio.preload();   // fetch the piano recordings now, so the first note is real
    return win;
  }

  TanOS.register("piano", { title: "Piano", open: open });

  // Links from when the Piano was a folder (piano/piano.app, piano/repertoire.md) still open it.
  TanOS.routes = TanOS.routes || [];
  TanOS.routes.push(function (path, opener) {
    return /^piano\/(piano(\.app)?|repertoire(\.md)?)$/.test(path) ? open(opener) : null;
  });

  // App files (like ~/piano) open their app.
  TanOS.openers = TanOS.openers || {};
  TanOS.openers.app = function (node, opener) {
    var app = TanOS.apps[node.app];
    return app ? app.open(opener) : null;
  };
})();
