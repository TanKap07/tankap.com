// Keyboard shortcuts. Rules: plain keys only (never Ctrl, Cmd or Alt), never while the visitor
// is typing, and keys TanOS doesn't use are left alone for the browser.
(function () {
  "use strict";

  function isTyping(el) {
    if (!el) return false;
    var tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
  }

  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (isTyping(document.activeElement)) return;

    // Keys the focused window uses itself (e.g. the Piano's note keys) belong to it.
    var focused = TanOS.focusedWindow();
    if (focused && focused.keys && focused.keys[e.key.toLowerCase()]) return;

    // / opens the menu.
    if (e.key === "/") {
      e.preventDefault();
      TanOS.openMenu();
      return;
    }

    // Esc closes the focused window.
    if (e.key === "Escape" && TanOS.focusedWindow()) {
      e.preventDefault();
      TanOS.closeWindow();
    }
  });
})();
