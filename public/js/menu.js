// The "/" menu: open anything by typing part of its name. Also opened by the "tanos" button
// in the top bar. Arrow keys move, Enter opens, Esc closes.
(function () {
  "use strict";

  var fs = TanOS.fs;
  var btn = document.getElementById("menu-btn");

  var panel = document.createElement("div");
  panel.className = "menu";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Open anything");
  panel.innerHTML =
    '<input class="menu-input" type="text" placeholder="open…" spellcheck="false" autocomplete="off" ' +
      'aria-label="Search files and apps" aria-controls="menu-list">' +
    '<ul class="menu-list" id="menu-list" role="listbox"></ul>';
  document.body.appendChild(panel);
  var input = panel.querySelector(".menu-input");
  var list = panel.querySelector(".menu-list");

  // Everything that can be opened: apps first, then every visible file and folder.
  function entries() {
    var items = [
      { label: "terminal", hint: "app", glyph: "terminal", open: function () { TanOS.apps.terminal.open(btn); } },
      { label: "piano", hint: "app", glyph: "app", open: function () { TanOS.apps.piano.open(btn); } },
      { label: "files", hint: "app", glyph: "files", open: function () { TanOS.apps.files.open(btn); } },
      { label: "calculator", hint: "app", glyph: "calculator", open: function () { TanOS.apps.calculator.open(btn); } },
      { label: "paint", hint: "app", glyph: "paint", open: function () { TanOS.apps.paint.open(btn); } },
      { label: "notes", hint: "app", glyph: "notes", open: function () { TanOS.apps.notes.open(btn); } },
      { label: "physics", hint: "app", glyph: "physics", open: function () { TanOS.apps.physics.open(btn); } },
      { label: "ransom", hint: "app", glyph: "ransom", open: function () { TanOS.openPath("ransom", btn); } },
      { label: "settings", hint: "app", glyph: "settings", open: function () { TanOS.apps.settings.open(btn); } },
      { label: "bin", hint: "app", glyph: "bin", open: function () { TanOS.apps.bin.open(btn); } }
    ];
    // (Apps in the bin aren't offered.)
    items = items.filter(function (it) {
      var key = { piano: "~/piano", "ransom": "~/ransom" }[it.label] || it.label;
      return !TanOS.bin || !TanOS.bin.has(key);
    });
    (function walk(dir) {
      fs.list(dir).forEach(function (n) {
        if (n.type === "app") return;      // apps (like the piano) are listed above
        var path = fs.pathOf(n);
        items.push({
          label: path.replace(/^~\//, "") + (n.type === "dir" ? "/" : ""),
          hint: n.type === "dir" ? "folder" : "file",
          glyph: n.type,
          open: function () { TanOS.openPath(path, btn); }
        });
        if (n.type === "dir") walk(n);
      });
    })(fs.root);
    // After rm -rf / only the terminal is left.
    if (fs.isWiped()) return items.slice(0, 1);
    return items;
  }

  var shown = [];
  var active = 0;

  function render() {
    var q = input.value.trim().toLowerCase();
    shown = entries().filter(function (it) { return !q || it.label.toLowerCase().indexOf(q) !== -1; });
    active = Math.min(active, Math.max(0, shown.length - 1));
    list.innerHTML = "";
    shown.forEach(function (it, i) {
      var li = document.createElement("li");
      li.className = "menu-item" + (i === active ? " active" : "");
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", i === active ? "true" : "false");
      li.innerHTML = '<span class="menu-glyph glyph-' + it.glyph + '">' + TanOS.glyph(it.glyph) + "</span>" +
        '<span class="menu-label"></span><span class="menu-hint"></span>';
      li.querySelector(".menu-label").textContent = it.label;
      li.querySelector(".menu-hint").textContent = it.hint;
      li.addEventListener("pointerdown", function (e) { e.preventDefault(); choose(i); });
      list.appendChild(li);
    });
    if (!shown.length) {
      var empty = document.createElement("li");
      empty.className = "menu-empty";
      empty.textContent = "nothing matches";
      list.appendChild(empty);
    }
  }

  function choose(i) {
    var it = shown[i];
    close();
    if (it) it.open();
  }

  function open() {
    if (TanOS.locked) return;          // nothing to open while ransom has things locked
    panel.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    input.value = "";
    active = 0;
    render();
    input.focus();
  }

  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    var top = TanOS.focusedWindow();
    if (top) top.el.focus({ preventScroll: true });
  }

  input.addEventListener("input", function () { active = 0; render(); });
  input.addEventListener("keydown", function (e) {
    // Keys handled here stop here, so e.g. Esc doesn't also close a window underneath.
    if (["ArrowDown", "ArrowUp", "Enter", "Escape"].indexOf(e.key) !== -1) e.stopPropagation();
    if (e.key === "ArrowDown") { e.preventDefault(); active = (active + 1) % Math.max(1, shown.length); render(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); active = (active - 1 + shown.length) % Math.max(1, shown.length); render(); }
    else if (e.key === "Enter") { e.preventDefault(); choose(active); }
    else if (e.key === "Escape") { e.preventDefault(); close(); }
    var cur = list.children[active];
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest" });
  });

  btn.addEventListener("click", function () { panel.hidden ? open() : close(); });
  document.addEventListener("pointerdown", function (e) {
    if (!panel.hidden && !panel.contains(e.target) && e.target !== btn) close();
  });

  TanOS.openMenu = open;
})();
