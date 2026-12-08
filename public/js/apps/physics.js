// The physics app: turns the desktop into a playground. Pick a world (normal, gravity, moon,
// upside down, sideways, bouncy, jupiter, zero gravity or black hole), then add extras on top: snow,
// a thunderstorm, wind, a tornado, a flood, a meteor shower, an earthquake, an explosion or slow
// motion. Whatever you pick keeps going after the window is closed; open it again to change it (or
// reload). The engine is physics.js, the snow snow.js, the rest of the weather weather.js.
(function () {
  "use strict";

  var phone = window.matchMedia("(max-width: 640px)");

  // Little line drawings for each tile (stroked in the app's colour).
  var WAVE = "c2 0 2-1.5 4.5-1.5S9.5 Y 12 Ys2-1.5 4.5-1.5S18.5 Y 21 Y";
  function wave(y) { return "M3 " + y + WAVE.replace(/Y/g, y); }
  var GLYPHS = {
    normal: '<rect x="4.5" y="5.5" width="15" height="12"/><path d="M4.5 9h15"/>',
    gravity: '<path d="M12 3v11M8 10.5l4 4 4-4M4 20h16"/>',
    moon: '<path d="M15.5 4a8 8 0 1 0 4.8 12.6A7 7 0 0 1 15.5 4z"/>',
    upside: '<path d="M12 21V10M8 13.5l4-4 4 4M4 4h16"/>',
    sideways: '<path d="M3 12h11M10.5 8l4 4-4 4M20 4v16"/>',
    bouncy: '<circle cx="12" cy="6.5" r="3"/><path d="M4 20h16M8.5 13l-1.2 3.5M15.5 13l1.2 3.5M12 12v4.5"/>',
    jupiter: '<circle cx="12" cy="12" r="8"/><path d="M4.6 9h14.8M4.1 12.5h9M16 12.5h3.9M5.6 16h12.8"/>',
    zerog: '<path d="M6.2 8.6l5.4-1.9 1.9 5.4-5.4 1.9z"/><circle cx="17" cy="16.5" r="2.6"/><path d="M5 19h.01M19 6h.01M14 4.5h.01M9.5 20h.01"/>',
    blackhole: '<circle cx="12" cy="12" r="3.4"/><ellipse cx="12" cy="12" rx="9.6" ry="3.8" transform="rotate(-20 12 12)"/>',
    snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.8 4.6L12 6.8l2.2-2.2M9.8 19.4l2.2-2.2 2.2 2.2"/>',
    storm: '<path d="M7.5 15.5H6.5a3.5 3.5 0 0 1-.6-6.95A5.5 5.5 0 0 1 16.4 7.6a4 4 0 0 1 1.1 7.9"/><path d="M13 11l-2.6 4.3h3.4L11.2 20"/>',
    wind: '<path d="M3 8.5h10a2.5 2.5 0 1 0-2.5-2.5M3 12.5h14.5a2.5 2.5 0 1 1-2.5 2.5M3 16.5h6"/>',
    tornado: '<path d="M3.5 4.5h17M5.5 8.5h13M8 12.5h8.5M10 16.5h5M11.5 20h2"/>',
    flood: '<path d="' + wave(9) + wave(14) + wave(19) + '"/>',
    meteors: '<circle cx="16" cy="16" r="3.5"/><path d="M13.3 13.3L4 4M11 16.5L6 11.5M16.5 11L11.5 6"/>',
    earthquake: '<path d="M2.5 13h4l2.2-6.5 3.3 11 3-9 2 4.5h4.5"/>',
    explode: '<path d="M12 2.5l1.7 5.9 5.6-2.6-3.1 5.3 5.3 2.6-6 .9 1 6.2L12 16l-4.5 4.8 1-6.2-6-.9 5.3-2.6-3.1-5.3 5.6 2.6z"/>',
    slowmo: '<path d="M6.5 3.5h11M6.5 20.5h11M7.5 3.5c0 5 9 5.8 9 8.5s-9 3.5-9 8.5M16.5 3.5c0 5-9 5.8-9 8.5s9 3.5 9 8.5"/>'
  };
  var WORLDS = [
    { id: "normal", name: "normal", text: "Everything where it belongs." },
    { id: "gravity", name: "gravity", text: "Everything falls and piles up." },
    { id: "moon", name: "moon", text: "A sixth of the pull. Floaty." },
    { id: "upside", name: "upside down", text: "Everything falls up." },
    { id: "sideways", name: "sideways", text: "Down is to the right now." },
    { id: "bouncy", name: "bouncy", text: "Everything's made of rubber." },
    { id: "jupiter", name: "jupiter", text: "Two and a half times heavier." },
    { id: "zerog", name: "zero gravity", text: "Nothing holds anything down." },
    { id: "blackhole", name: "black hole", text: "It all spirals into your pointer." }
  ];
  var EXTRAS = [
    { id: "snow", name: "snow", text: "It settles on everything." },
    { id: "storm", name: "storm", text: "Lightning burns a few icons." },
    { id: "wind", name: "wind", text: "Gusts blow it all away." },
    { id: "tornado", name: "tornado", text: "Sucks things up, spits them out." },
    { id: "flood", name: "flood", text: "The water rises. Things float." },
    { id: "meteors", name: "meteors", text: "A meteor shower." },
    { id: "earthquake", name: "earthquake", text: "The ground shakes." },
    { id: "explode", name: "explode", text: "Blow everything apart." },
    { id: "slowmo", name: "slow motion", text: "Everything at a quarter speed." }
  ];
  var WEATHER = { storm: true, wind: true, tornado: true, flood: true, meteors: true };
  var HINTS = {
    normal: "Pick a world, then add extras on top. It keeps going after you close this window.",
    gravity: "Grab anything (an icon, a title bar, a note's top strip) and throw it.",
    moon: "Throw something up and watch it take its time coming down.",
    upside: "Everything's on the ceiling. Throw things down and they fall back up.",
    sideways: "Everything piles up against the right edge. Throw things left and watch them fall back.",
    bouncy: "Drop something from high up. It'll keep going for a while.",
    jupiter: "Everything slams down and stays there. Try throwing something.",
    zerog: "Everything drifts and bounces off the edges. Give things a push.",
    blackhole: "Move the pointer around to drag the black hole with it. Explode lets everything escape for a moment.",
    storm: "Lightning strikes a few icons and they burn up. Get them back from the bin.",
    wind: "Hold on to something.",
    tornado: "Stay out of its way. Or throw things into it.",
    flood: "Everything floats. Push things under and they bob back up.",
    meteors: "Incoming.",
    slowmo: "Everything (the physics, the weather, the snow) at a quarter speed."
  };

  function tile(t, cls) {
    return '<button type="button" class="phys-tile ' + cls + '" data-id="' + t.id + '" aria-pressed="false">' +
      '<svg class="phys-glyph" viewBox="0 0 24 24" aria-hidden="true">' + GLYPHS[t.id] + "</svg>" +
      '<span class="phys-name">' + t.name + "</span>" +
      '<span class="phys-text">' + t.text + "</span>" +
    "</button>";
  }

  var body = document.createElement("div");
  body.className = "phys";
  body.innerHTML =
    '<p class="phys-label" id="phys-worlds">worlds</p>' +
    '<div class="phys-grid" role="group" aria-labelledby="phys-worlds">' + WORLDS.map(function (w) { return tile(w, "phys-world"); }).join("") + "</div>" +
    '<p class="phys-label" id="phys-extras">extras</p>' +
    '<div class="phys-grid" role="group" aria-labelledby="phys-extras">' + EXTRAS.map(function (x) { return tile(x, "phys-extra"); }).join("") + "</div>" +
    '<p class="phys-hint" aria-live="polite"></p>';

  var win = null;

  body.addEventListener("click", function (e) {
    var b = e.target.closest(".phys-tile");
    if (!b || b.disabled) return;
    var id = b.dataset.id, P = TanOS.physics;
    if (id === "normal") P.off(false);
    else if (id === "snow") TanOS.snow.toggle();
    else if (id === "earthquake") P.earthquake();
    else if (id === "explode") P.explode();
    else if (id === "slowmo") P.slow(!P.isSlow());
    else if (WEATHER[id]) TanOS.weather.start(id);
    else P.enter(id);
    render();
  });

  // Which world is on, what's going on on top of it, and a hint for whatever was picked last.
  var lastPicked = null;
  body.addEventListener("click", function (e) {
    var b = e.target.closest(".phys-tile");
    if (b) lastPicked = b.dataset.id;
  }, true);

  function render() {
    var P = TanOS.physics, Wx = TanOS.weather, world = P.world() || "normal", quaking = P.quaking();
    body.querySelectorAll(".phys-world").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.id === world)); });
    body.querySelectorAll(".phys-extra").forEach(function (b) {
      var id = b.dataset.id, on = id === "snow" ? TanOS.snow.isOn() : id === "slowmo" ? P.isSlow() : WEATHER[id] ? Wx.isOn(id) : null;
      if (on !== null) b.setAttribute("aria-pressed", String(on));
      else b.removeAttribute("aria-pressed");
    });
    var quake = body.querySelector('[data-id="earthquake"]');
    quake.disabled = quaking;
    quake.querySelector(".phys-text").textContent = quaking ? "Shaking…" : "The ground shakes.";

    var hint = HINTS[world], pick = lastPicked;
    if (pick && HINTS[pick] && (WEATHER[pick] ? Wx.isOn(pick) : pick === "slowmo" ? P.isSlow() : false)) hint = HINTS[pick];
    else if (TanOS.snow.isOn() && world === "normal") hint = "Snow settles on windows, notes and icons. Move a window and it slides off.";
    var struck = Wx.struck();
    if (struck.length && (pick === "storm" || !pick)) {
      hint = "Lightning hit " + list(struck) + ". " + (struck.length > 1 ? "They're" : "It's") + " in the bin, if you want " + (struck.length > 1 ? "them" : "it") + " back.";
    }
    if (phone.matches && (world !== "normal" || Wx.isOn())) hint += " Go back to the home screen to watch.";
    body.querySelector(".phys-hint").textContent = hint;
  }
  function list(names) {
    if (names.length < 2) return names[0];
    return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  }
  TanOS.physics.onChange(render);
  TanOS.snow.onChange(render);
  TanOS.weather.onChange(render);

  function open(opener) {
    render();
    win = TanOS.openWindow({
      id: "physics",
      title: "physics",
      body: body,
      width: 560,
      opener: opener,
      onclose: function () { win = null; }
    });
    if (win) win.el.classList.add("window-physics");
    return win;
  }

  TanOS.register("physics", { title: "Physics", open: open });
})();
