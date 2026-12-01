// First-visit hint: a small note pointing at the terminal and the "/" menu. Shown once.
(function () {
  "use strict";

  var seen = false;
  try { seen = localStorage.getItem("tanos-hint") === "1"; } catch (e) {}
  if (seen) return;

  var toast = document.createElement("div");
  toast.className = "hint";
  toast.setAttribute("role", "status");
  toast.innerHTML =
    '<span class="hint-text">tip: open the <button type="button" class="hint-link">terminal</button> ' +
    'and type <code>help</code><span class="hint-desktop"> · press <code>/</code> to open anything</span></span>' +
    '<button type="button" class="hint-close" aria-label="Dismiss tip">[x]</button>';

  function dismiss() {
    try { localStorage.setItem("tanos-hint", "1"); } catch (e) {}
    toast.classList.add("hint-out");
    setTimeout(function () { toast.remove(); }, 200);
  }

  toast.querySelector(".hint-close").addEventListener("click", dismiss);
  toast.querySelector(".hint-link").addEventListener("click", function () {
    dismiss();
    TanOS.apps.terminal.open();
  });

  // Show it shortly after TanOS appears, for a while.
  setTimeout(function () {
    document.body.appendChild(toast);
    setTimeout(function () { if (toast.isConnected) dismiss(); }, 15000);
  }, 1200);
})();
