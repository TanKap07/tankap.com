// Sticky notes: little notes visitors can leave on their desktop, kept in their own browser.
// On big screens they sit on the desktop (drag them by the top strip, resize from the corner);
// on phones the Notes app shows them as a list. Their colours come from the theme.
(function () {
  "use strict";

  var KEY = "tanos-notes";
  var MAX = 30;
  var COLORS = ["yellow", "peach", "pink", "mauve", "blue", "green"];
  var phone = window.matchMedia("(max-width: 640px)");

  var notes = [];              // { id, x, y, w, h, text, color }
  try { notes = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}

  var saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(KEY, JSON.stringify(notes)); } catch (e) {}
    }, 250);
  }

  // ---------- one note ----------
  function build(n, onDesk) {
    var el = document.createElement("div");
    el.className = "sticky";
    el.dataset.id = n.id;
    el.style.setProperty("--note", "var(--" + n.color + ")");
    el.innerHTML =
      '<div class="sticky-bar">' +
        '<button type="button" class="sticky-btn sticky-color" aria-label="Change colour" title="Change colour"></button>' +
        '<button type="button" class="sticky-btn sticky-del" aria-label="Delete note" title="Delete note">[x]</button>' +
      "</div>" +
      '<textarea class="sticky-text" spellcheck="false" placeholder="write something…" aria-label="Note"></textarea>';
    var text = el.querySelector("textarea");
    text.value = n.text || "";
    text.addEventListener("input", function () { n.text = text.value; save(); });

    el.querySelector(".sticky-color").addEventListener("click", function () {
      n.color = COLORS[(COLORS.indexOf(n.color) + 1) % COLORS.length];
      el.style.setProperty("--note", "var(--" + n.color + ")");
      save();
    });
    el.querySelector(".sticky-del").addEventListener("click", function () { remove(n); });

    if (onDesk) {
      place(el, n);
      // Notes stack with windows: click one and it comes to the front, like a window.
      el.style.zIndex = TanOS.raise();
      el.addEventListener("pointerdown", function () { el.style.zIndex = TanOS.raise(); });
      drag(el, n);
      // Remember the size after resizing from the corner.
      if (window.ResizeObserver) {
        new ResizeObserver(function () {
          if (!el.isConnected || !el.offsetWidth) return;
          n.w = el.offsetWidth;
          n.h = el.offsetHeight;
          save();
        }).observe(el);
      }
    }
    return el;
  }

  function place(el, n) {
    var d = TanOS.desktop;
    n.x = Math.max(0, Math.min(n.x, d.clientWidth - 80));
    n.y = Math.max(0, Math.min(n.y, d.clientHeight - 40));
    el.style.left = n.x + "px";
    el.style.top = n.y + "px";
    el.style.width = n.w + "px";
    el.style.height = n.h + "px";
  }

  function drag(el, n) {
    var bar = el.querySelector(".sticky-bar");
    var start = null;
    bar.addEventListener("pointerdown", function (e) {
      if (e.button > 0 || e.target.closest("button")) return;
      e.preventDefault();
      try { bar.setPointerCapture(e.pointerId); } catch (err) {}
      start = { x: e.clientX, y: e.clientY, nx: n.x, ny: n.y };
      el.classList.add("dragging");
    });
    bar.addEventListener("pointermove", function (e) {
      if (!start) return;
      n.x = start.nx + e.clientX - start.x;
      n.y = start.ny + e.clientY - start.y;
      place(el, n);
    });
    function end() {
      if (!start) return;
      start = null;
      el.classList.remove("dragging");
      save();
    }
    bar.addEventListener("pointerup", end);
    bar.addEventListener("pointercancel", end);
  }

  // ---------- on the desktop ----------
  var layer = document.createElement("div");
  layer.className = "stickies";
  TanOS.desktop.appendChild(layer);

  // ---------- the phone list ----------
  var list = document.createElement("div");
  list.className = "notes-app";
  var win = null;

  function render() {
    layer.innerHTML = "";
    notes.forEach(function (n) { layer.appendChild(build(n, true)); });
    list.innerHTML = '<button type="button" class="notes-new">+ new note</button>';
    if (!notes.length) list.insertAdjacentHTML("beforeend", '<p class="notes-empty">No notes yet.</p>');
    notes.slice().reverse().forEach(function (n) { list.appendChild(build(n, false)); });
  }
  list.addEventListener("click", function (e) {
    if (e.target.closest(".notes-new")) add();
  });

  function add() {
    if (TanOS.locked) { TanOS.openWindow({ id: "locked" }); return; }   // shows the "locked" warning
    if (notes.length >= MAX) return;
    var d = TanOS.desktop, k = notes.length % 6;
    var n = {
      id: Date.now().toString(36),
      w: 200,
      h: 180,
      x: Math.round(d.clientWidth * 0.62) + k * 24,
      y: 40 + k * 24,
      text: "",
      color: COLORS[notes.length % COLORS.length]
    };
    notes.push(n);
    save();
    render();
    var sel = (phone.matches ? list : layer).querySelector('.sticky[data-id="' + n.id + '"] textarea');
    if (sel) sel.focus({ preventScroll: true });
  }

  function remove(n) {
    notes.splice(notes.indexOf(n), 1);
    save();
    render();
  }

  // The Notes icon: a new note on the desktop, or the list on a phone.
  function open(opener) {
    if (!phone.matches) { add(); return null; }
    render();
    win = TanOS.openWindow({ id: "notes", title: "notes", body: list, opener: opener, onclose: function () { win = null; } });
    return win;
  }

  // Keep notes on screen if the window gets smaller.
  window.addEventListener("resize", function () {
    layer.querySelectorAll(".sticky").forEach(function (el) {
      var n = notes.filter(function (x) { return x.id === el.dataset.id; })[0];
      if (n) place(el, n);
    });
  });

  render();
  TanOS.register("notes", { title: "Notes", open: open });

  if (TanOS.addCommand) {
    TanOS.addCommand("note", {
      help: "stick a new note on the desktop",
      run: function () { TanOS.apps.notes.open(); }
    });
  }
})();
