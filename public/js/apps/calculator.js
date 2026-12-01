// Calculator: a small calculator that follows normal maths order (× and ÷ before + and −).
// Click the keys, or type while its window is focused: digits, . + - * / x %, Enter or = for
// the answer, Backspace to delete and c to clear. There's also a `calc` terminal command.
(function () {
  "use strict";

  // ---------- maths ----------
  // A tiny parser (no eval): numbers, + - * /, brackets and a leading minus.
  function evaluate(src) {
    var s = String(src).replace(/\s+/g, "").replace(/[×x]/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
    var i = 0;
    function peek() { return s.charAt(i); }
    function number() {
      var m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
      if (!m) throw new Error("bad");
      i += m[0].length;
      return parseFloat(m[0]);
    }
    function factor() {
      var c = peek();
      if (c === "-") { i++; return -factor(); }
      if (c === "+") { i++; return factor(); }
      if (c === "(") {
        i++;
        var v = expr();
        if (peek() !== ")") throw new Error("bad");
        i++;
        return v;
      }
      return number();
    }
    function term() {
      var v = factor();
      while (peek() === "*" || peek() === "/") {
        var op = s.charAt(i++), r = factor();
        if (op === "/" && r === 0) throw new Error("zero");
        v = op === "*" ? v * r : v / r;
      }
      return v;
    }
    function expr() {
      var v = term();
      while (peek() === "+" || peek() === "-") {
        var op = s.charAt(i++), r = term();
        v = op === "+" ? v + r : v - r;
      }
      return v;
    }
    var v = expr();
    if (i !== s.length || !isFinite(v)) throw new Error("bad");
    return v;
  }

  // Tidy floating-point noise: 0.1 + 0.2 shows as 0.3.
  function tidy(v) {
    var t = parseFloat(v.toPrecision(12));
    if (Object.is(t, -0)) t = 0;
    return Math.abs(t) >= 1e15 || (t !== 0 && Math.abs(t) < 1e-9) ? t.toExponential(6) : String(t);
  }

  function pretty(expr) {
    return expr.replace(/\*/g, " × ").replace(/\//g, " ÷ ").replace(/\+/g, " + ")
      .replace(/(\d|\.|\))-/g, "$1 − ").replace(/\s+/g, " ").trim();
  }

  // ---------- the window ----------
  var KEYS = [
    ["AC", "clear"], ["⌫", "back"], ["%", "percent"], ["÷", "/"],
    ["7", "7"], ["8", "8"], ["9", "9"], ["×", "*"],
    ["4", "4"], ["5", "5"], ["6", "6"], ["−", "-"],
    ["1", "1"], ["2", "2"], ["3", "3"], ["+", "+"],
    ["±", "neg"], ["0", "0"], [".", "."], ["=", "="]
  ];

  var body = document.createElement("div");
  body.className = "calc";
  body.innerHTML =
    '<div class="calc-screen" aria-live="polite">' +
      '<div class="calc-expr"></div>' +
      '<div class="calc-result">0</div>' +
    "</div>" +
    '<div class="calc-keys">' +
      KEYS.map(function (k) {
        var kind = /^[0-9.]$/.test(k[1]) ? "num" : k[1] === "=" ? "eq" : /^[-+*/]$/.test(k[1]) ? "op" : "fn";
        return '<button type="button" class="calc-key calc-' + kind + '" data-k="' + k[1] + '">' + k[0] + "</button>";
      }).join("") +
    "</div>";

  var exprEl = body.querySelector(".calc-expr"), resultEl = body.querySelector(".calc-result");
  var expr = "";          // what's been typed, e.g. "12+3*4"
  var done = false;       // just pressed =, so a new number starts fresh
  var last = "";          // the sum that was just worked out, shown above the answer

  function render() {
    if (done) {
      exprEl.textContent = last;
      resultEl.textContent = expr || "0";
      resultEl.classList.remove("calc-preview");
      return;
    }
    exprEl.textContent = pretty(expr);
    // A live answer as you type.
    var preview = "";
    try { if (/[-+*/]/.test(expr.replace(/^-/, ""))) preview = tidy(evaluate(expr.replace(/[-+*/.]$/, ""))); } catch (e) {}
    resultEl.textContent = preview || lastNumber() || "0";
    resultEl.classList.toggle("calc-preview", !!preview);
  }

  function lastNumber() { var m = /-?[\d.]+$/.exec(expr); return m ? m[0] : ""; }

  function press(k) {
    if (done && /^[0-9.]$/.test(k)) { expr = ""; }
    if (done) done = false;

    if (/^[0-9]$/.test(k)) {
      // No leading zeros: "0" then "5" becomes "5".
      if (/(^|[-+*/])0$/.test(expr)) expr = expr.slice(0, -1);
      expr += k;
    } else if (k === ".") {
      var n = /[\d.]*$/.exec(expr)[0];
      if (n.indexOf(".") === -1) expr += n ? "." : "0.";
    } else if (/^[-+*/]$/.test(k)) {
      if (!expr) { if (k === "-") expr = "-"; }
      else if (/[-+*/]$/.test(expr)) expr = expr === "-" ? expr : expr.slice(0, -1) + k;
      else expr += k;
    } else if (k === "back") {
      expr = expr.slice(0, -1);
    } else if (k === "clear") {
      expr = ""; last = "";
    } else if (k === "neg") {
      // Flip the sign of the last number.
      var m = /(^|[-+*/])(-?)([\d.]+)$/.exec(expr);
      if (m) {
        var start = expr.length - m[2].length - m[3].length;
        expr = expr.slice(0, start) + (m[2] ? "" : "-") + m[3];
      }
    } else if (k === "percent") {
      var p = /([\d.]+)$/.exec(expr);
      if (p) expr = expr.slice(0, -p[1].length) + tidy(parseFloat(p[1]) / 100);
    } else if (k === "=") {
      if (!expr) return;
      try {
        var answer = tidy(evaluate(expr.replace(/[-+*/.]$/, "")));
        last = pretty(expr.replace(/[-+*/.]$/, "")) + " =";
        expr = answer;
      } catch (e) {
        last = pretty(expr);
        expr = "";
        resultEl.textContent = e.message === "zero" ? "can't divide by 0" : "error";
        done = true;
        exprEl.textContent = last;
        return;
      }
      done = true;
    }
    render();
  }

  body.addEventListener("click", function (e) {
    var b = e.target.closest("[data-k]");
    if (b) press(b.dataset.k);
  });

  // Keyboard, only while the Calculator is the focused window and nobody's typing elsewhere.
  var KEYMAP = { "Enter": "=", "=": "=", "Backspace": "back", "Delete": "clear", "c": "clear", "C": "clear",
    "%": "percent", "x": "*", "X": "*", "*": "*", "/": "/", "+": "+", "-": "-", ".": ".", ",": "." };
  var win = null;
  document.addEventListener("keydown", function (e) {
    if (!win || TanOS.focusedWindow() !== win) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var el = document.activeElement;
    if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
    var k = /^[0-9]$/.test(e.key) ? e.key : KEYMAP[e.key];
    if (!k) return;
    e.preventDefault();
    press(k);
    var btn = body.querySelector('[data-k="' + CSS.escape(k) + '"]');
    if (btn) { btn.classList.add("pressed"); setTimeout(function () { btn.classList.remove("pressed"); }, 120); }
  });

  function open(opener) {
    render();
    win = TanOS.openWindow({
      id: "calculator",
      title: "calculator",
      body: body,
      width: 300,
      opener: opener,
      onclose: function () { win = null; }
    });
    win.el.classList.add("window-calc");
    // These keys belong to the Calculator while it's focused (so / doesn't open the menu).
    win.keys = {};
    "0123456789.,+-*/x%=c".split("").forEach(function (c) { win.keys[c] = true; });
    ["enter", "backspace", "delete"].forEach(function (c) { win.keys[c] = true; });
    return win;
  }

  TanOS.register("calculator", { title: "Calculator", open: open });

  if (TanOS.addCommand) {
    TanOS.addCommand("calc", {
      help: "work something out, e.g. calc 12*(3+4); on its own it opens the Calculator",
      run: function (args) {
        var sum = (args || []).join(" ");
        if (!sum) { TanOS.apps.calculator.open(); return; }
        var shell = TanOS.shell;
        var out;
        try { out = tidy(evaluate(sum)); } catch (e) { out = e.message === "zero" ? "can't divide by 0" : "calc: I can only do numbers, + - * / and brackets"; }
        if (shell && shell.print) shell.print(out);
        else return out;
      }
    });
  }
})();
