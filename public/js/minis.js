// Little touches inside documents: the mini terminal in about_me.md types a few commands on a
// loop (the heartbeat in holorepository.md is pure CSS), and the photo spins when clicked.
(function () {
  "use strict";

  var LINES = [
    ["whoami", "tan"],
    ["ls ~/interests", "ai  systems  piano"],
    ["git push", "live on tankap.com ✓"]
  ];
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  document.querySelectorAll(".mini-term").forEach(function (term) {
    if (reduce) return;                       // keeps the static "whoami / tan" line
    var cmd = term.querySelector(".mini-cmd");
    var out = term.querySelector(".mini-out");
    var n = 0;
    (async function loop() {
      await wait(1600);
      while (true) {
        n = (n + 1) % LINES.length;
        var line = LINES[n];
        cmd.textContent = "";
        out.textContent = "";
        for (var c = 0; c < line[0].length; c++) {
          cmd.textContent += line[0][c];
          await wait(70 + Math.random() * 60);
        }
        await wait(350);
        out.textContent = "  " + line[1];
        await wait(2400);
      }
    })();
  });

  // Click the photo in about_me.md and it does a spin.
  document.querySelectorAll(".doc-intro .doc-photo").forEach(function (photo) {
    photo.title = "Click me";
    photo.addEventListener("click", function () {
      if (reduce) return;
      photo.classList.remove("spin");
      void photo.offsetWidth;            // restart the spin if clicked again quickly
      photo.classList.add("spin");
    });
    photo.addEventListener("animationend", function () { photo.classList.remove("spin"); });
  });
})();
