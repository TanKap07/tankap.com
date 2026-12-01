// Terminal: a small shell ("tsh") over the pretend file system.
// Other files can add commands with TanOS.addCommand(name, { help, hidden, run }).
(function () {
  "use strict";

  var fs = TanOS.fs;
  var commands = {};
  var bootTime = Date.now();

  TanOS.addCommand = function (name, cmd) { commands[name] = cmd; };

  // ---------- the window ----------
  var body = document.createElement("div");
  body.className = "term";
  body.innerHTML =
    '<div class="term-out" role="log" aria-live="polite"></div>' +
    '<label class="term-line">' +
      '<span class="term-prompt"></span>' +
      '<input class="term-input" type="text" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Terminal input">' +
    "</label>";
  var out = body.querySelector(".term-out");
  var input = body.querySelector(".term-input");
  var promptEl = body.querySelector(".term-prompt");

  var cwd = fs.root;
  var history = [];
  var histIndex = 0;
  var win = null;

  function promptHTML() {
    return '<span class="t-green">tan@tanos</span>:<span class="t-blue">' +
      escapeHTML(fs.pathOf(cwd)) + "</span>$ ";
  }
  function escapeHTML(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function scroll() { body.scrollTop = body.scrollHeight; }

  // Print plain text (safe), or HTML when it comes from our own commands.
  function print(text, cls) {
    var line = document.createElement("div");
    line.className = "term-row" + (cls ? " " + cls : "");
    line.textContent = text;
    out.appendChild(line);
    scroll();
    return line;
  }
  function printHTML(html, cls) {
    var line = document.createElement("div");
    line.className = "term-row" + (cls ? " " + cls : "");
    line.innerHTML = html;
    out.appendChild(line);
    scroll();
    return line;
  }
  function updatePrompt() { promptEl.innerHTML = promptHTML(); }

  // ---------- helpers for commands ----------
  function nameHTML(node) {
    var cls = node.type === "dir" ? "t-blue" : node.type === "app" ? "t-peach" : "";
    return '<span class="' + cls + '">' + escapeHTML(node.name + (node.type === "dir" ? "/" : "")) + "</span>";
  }

  // What's in a folder. In ~ that's everything on the desktop, in the desktop's order: the apps
  // (settings, the bin, the terminal, calculator, paint, notes) aren't files, but they're there
  // too, unless they've been binned or deleted. With `all`, hidden files as well.
  function desktopApp(name) {
    var b = TanOS.desktop.querySelector('.icons .icon[data-key="' + CSS.escape(name) + '"]');
    return b && !b._node && !b.parentNode.hidden ? { type: "app", name: name, app: name, desktop: true } : null;
  }
  function listDir(dir, all) {
    var files = fs.list(dir, all);
    if (dir !== fs.root || fs.isWiped()) return files;
    var out = [];
    TanOS.desktop.querySelectorAll(".icons .icon").forEach(function (b) {
      if (b.parentNode.hidden) return;
      if (b._node) { if (files.indexOf(b._node) !== -1) out.push(b._node); }
      else out.push({ type: "app", name: b.dataset.key, app: b.dataset.key, desktop: true });
    });
    files.forEach(function (n) { if (out.indexOf(n) === -1) out.push(n); });   // (hidden files, with -a)
    return out;
  }
  // A path, or (in ~) the name of a desktop app.
  function lookup(p) {
    var node = fs.resolve(p, cwd);
    if (node) return node;
    var m = String(p).replace(/\/+$/, "").match(/^(?:~\/|\/)?([^\/]+)$/);
    var inHome = /^(~\/|\/)/.test(p) || cwd === fs.root;
    return m && inHome ? desktopApp(m[1]) : null;
  }

  var shell = {
    print: print,
    printHTML: printHTML,
    escape: escapeHTML,
    clear: function () { out.innerHTML = ""; },
    get cwd() { return cwd; },
    resolve: function (p) { return fs.resolve(p, cwd); },
    input: input,
    body: body
  };
  TanOS.shell = shell;

  // ---------- core commands ----------
  TanOS.addCommand("help", {
    help: "list commands",
    run: function () {
      var names = Object.keys(commands).filter(function (n) { return !commands[n].hidden; });
      printHTML("TanOS shell. Commands:");
      names.forEach(function (n) {
        printHTML('  <span class="t-mauve">' + escapeHTML(n.padEnd(9)) + "</span>" + escapeHTML(commands[n].help || ""));
      });
      printHTML('<span class="t-dim">Tip: Tab completes names, ↑ and ↓ go through history.</span>');
    }
  });

  TanOS.addCommand("ls", {
    help: "list files",
    run: function (args) {
      var all = args.indexOf("-a") !== -1 || args.indexOf("-la") !== -1 || args.indexOf("-al") !== -1;
      var target = args.filter(function (a) { return a.charAt(0) !== "-"; })[0];
      var node = target ? lookup(target) : cwd;
      if (!node || (!node.desktop && fs.inBin(node))) return print("ls: " + (target || ".") + ": No such file or directory", "t-red");
      if (node.type !== "dir") return printHTML(nameHTML(node));
      if (TanOS.perms.isBlocked(fs.pathOf(node))) return print("ls: " + (target || ".") + ": Permission denied", "t-red");
      var items = listDir(node, all);
      if (!items.length) return all ? null : print("(empty)", "t-dim");
      printHTML(items.map(nameHTML).join("  "));
    }
  });

  TanOS.addCommand("cd", {
    help: "change folder",
    run: function (args) {
      var target = args[0] || "~";
      var node = shell.resolve(target);
      if (!node) return print("cd: " + target + ": No such file or directory", "t-red");
      if (node.type !== "dir") return print("cd: " + target + ": Not a directory", "t-red");
      if (TanOS.perms.isBlocked(fs.pathOf(node))) return print("cd: " + target + ": Permission denied", "t-red");
      cwd = node;
    }
  });

  TanOS.addCommand("pwd", {
    help: "show the current folder",
    run: function () { print(fs.pathOf(cwd)); }
  });

  TanOS.addCommand("cat", {
    help: "print a file",
    run: function (args) {
      if (!args.length) return print("usage: cat <file>", "t-dim");
      args.forEach(function (a) {
        var node = shell.resolve(a);
        if (!node) return print("cat: " + a + ": No such file or directory", "t-red");
        if (node.type === "dir") return print("cat: " + a + ": Is a directory", "t-red");
        if (TanOS.perms.isBlocked(fs.pathOf(node))) return print("cat: " + a + ": Permission denied", "t-red");
        if (node.cat) return print(node.cat(), "t-dim");
        if (node.type === "app") return print("cat: " + a + ": binary file (try: open " + a + ")", "t-red");
        print(fs.read(node), "t-file");
      });
    }
  });

  TanOS.addCommand("open", {
    help: "open a file, folder or app in its window",
    run: function (args) {
      if (!args.length) return print("usage: open <file|folder>", "t-dim");
      var node = lookup(args[0]);
      if (!node) return print("open: " + args[0] + ": No such file or directory", "t-red");
      var opened = node.desktop ? TanOS.apps[node.app].open() : TanOS.openPath(fs.pathOf(node));
      if (!opened) print("open: " + args[0] + ": nothing can open this yet", "t-red");
    }
  });

  TanOS.addCommand("clear", { help: "clear the screen", run: function () { shell.clear(); } });

  TanOS.addCommand("whoami", {
    help: "who is this?",
    run: function () {
      print("tan");
      print("Tan Kap: BSc Computer Science student at UCL, working on HoloRepository, playing Rachmaninoff and Scriabin.", "t-dim");
    }
  });

  TanOS.addCommand("echo", {
    help: "print some text",
    run: function (args) { print(args.join(" ")); }
  });

  TanOS.addCommand("date", {
    help: "show the date and time",
    run: function () {
      print(new Date().toLocaleString("en-GB", {
        weekday: "long", day: "numeric", month: "long", year: "numeric",
        hour: "2-digit", minute: "2-digit", second: "2-digit"
      }));
    }
  });


  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ---------- rm -rf / ----------
  // Deletes every file (as far as TanOS is concerned): they stay gone until a reload.
  var wiping = false;
  TanOS.addCommand("rm", {
    help: "rm <name> deletes a file, folder or app straight away, without the bin",
    run: async function (args, line) {
      var s = shell;
      var names = args.filter(function (a) { return a.charAt(0) !== "-"; });
      if (!names.length) { s.print("usage: rm <name>", "t-dim"); return; }
      // A plain rm deletes things for good, without the bin (bin.js); rm -rf is something else
      // entirely. (A reload brings everything back.)
      if (!/-\w*r\w*f|-\w*f\w*r/.test(line)) {
        names.forEach(function (a) {
          var node = shell.resolve(a), key = node ? fs.pathOf(node) : a.replace(/^(\.\/|~\/)/, "");
          if (node === fs.root) return s.print("rm: refusing to remove '~' (try one thing at a time)", "t-red");
          if (TanOS.bin && TanOS.bin.destroy(key)) s.print("removed " + (node ? node.name : key), "t-dim");
          else s.print("rm: cannot remove '" + a + "': No such file or directory", "t-red");
        });
        return;
      }
      if (fs.isWiped()) { s.print("rm: there's nothing left to remove", "t-dim"); return; }
      if (wiping) return;
      wiping = true;
      var victims = [];
      (function walk(dir) {
        fs.list(dir, true).forEach(function (n) {
          victims.push(fs.pathOf(n));
          if (n.type === "dir") walk(n);
        });
      })(fs.root);
      var icons = Array.prototype.slice.call(document.querySelectorAll(".icon"));
      for (var i = 0; i < victims.length; i++) {
        s.print("removed '" + victims[i] + "'", "t-dim");
        if (icons[i]) icons[i].classList.add("dusted");
        await sleep(70);
      }
      icons.forEach(function (el) { el.classList.add("dusted"); });
      fs.wipe();
      // Close every window except the terminal itself.
      TanOS.closeAllExcept("terminal");
      s.print("removed '~'", "t-red");
      await sleep(600);
      s.print("Everything is gone. Reload the page if you want it back.", "t-dim");
      wiping = false;
    }
  });

  // ---------- chmod ----------
  // chmod -x <thing> stops a file, folder or app opening; chmod +x <thing> allows it again.
  // Nothing is saved, so a reload allows everything again (see perms.js). Some files have their
  // own rules (ransom.exe, in apps/ransom.js).
  TanOS.addCommand("chmod", {
    help: "chmod +x <name> lets a file, folder or app open; chmod -x <name> stops it",
    run: async function (args) {
      var mode = args[0], target = args[1];
      if (!mode || !target) return print("usage: chmod +x <name>   or   chmod -x <name>", "t-dim");
      if (mode !== "+x" && mode !== "-x") return print("chmod: invalid mode: '" + mode + "' (try +x or -x)", "t-red");
      var node = shell.resolve(target), key, name;
      if (node) { key = fs.pathOf(node); name = node === fs.root ? "~" : node.name; }
      else {
        // Apps that aren't files (terminal, settings, calculator, paint, notes).
        var app = target.replace(/^(\.\/|~\/)/, "");
        if (!TanOS.apps[app] || !document.querySelector('.icon[data-target="' + CSS.escape(app) + '"]')) {
          return print("chmod: cannot access '" + target + "': No such file or directory", "t-red");
        }
        key = name = app;
      }
      var hook = TanOS.perms.hooks[key];
      if (hook) return hook[mode === "+x" ? "plus" : "minus"](print);
      if (mode === "-x") {
        if (TanOS.perms.isBlocked(key)) return print(name + " already can't be opened.", "t-dim");
        TanOS.perms.block(key);
        print(name + " can no longer be opened.", "t-dim");
        print("(chmod +x " + name + " allows it again, and so does reloading the page.)", "t-dim");
      } else {
        if (!TanOS.perms.isBlocked(key)) return print(name + " can already be opened.", "t-dim");
        TanOS.perms.allow(key);
        if (TanOS.perms.isBlocked(key)) print(name + " is inside a folder that still can't be opened.", "t-dim");
        else print(name + " can be opened again.", "t-green");
      }
    }
  });

  // ---------- matrix ----------
  // Turns TanOS black and green. [exit] next to the logo in the top bar brings back whichever
  // Catppuccin theme you had before (tanos.js remembers it).
  TanOS.addCommand("matrix", {
    help: "turn TanOS black and green, like a 90s hacker film",
    run: async function () {
      if (TanOS.getTheme() === "matrix") {
        print("You're already in the Matrix.", "t-dim");
        return;
      }
      var lines = ["Wake up, Neo…", "The Matrix has you…", "Follow the white rabbit.", "Knock, knock, Neo."];
      for (var i = 0; i < lines.length; i++) {
        print(lines[i], "t-green");
        await sleep(700);
      }
      TanOS.setTheme("matrix");
    }
  });

  // TanOS logo: "TANOS" in blocks.
  var LOGO = [
    "█████  ███  █   █  ███   ████",
    "  █   █   █ ██  █ █   █ █    ",
    "  █   █████ █ █ █ █   █  ███ ",
    "  █   █   █ █  ██ █   █     █",
    "  █   █   █ █   █  ███  ████ "
  ];

  function uptime() {
    var s = Math.floor((Date.now() - bootTime) / 1000);
    var m = Math.floor(s / 60);
    return m ? m + " min " + (s % 60) + " s" : s + " s";
  }

  TanOS.addCommand("neofetch", {
    help: "system info",
    run: function () {
      var theme = TanOS.getTheme() === "matrix" ? "Matrix" : "Catppuccin Mocha";
      var info = [
        '<span class="t-mauve">tan</span>@<span class="t-mauve">tanos</span>',
        '<span class="t-dim">-------------</span>',
        '<span class="t-mauve">OS</span>      TanOS (in a browser)',
        '<span class="t-mauve">Host</span>    tankap.com',
        '<span class="t-mauve">Uptime</span>  ' + uptime(),
        '<span class="t-mauve">Shell</span>   tsh',
        '<span class="t-mauve">Theme</span>   ' + theme,
        '<span class="t-mauve">Font</span>    JetBrains Mono',
        '<span class="t-mauve">Uni</span>     BSc Computer Science, UCL',
        '<span class="term-swatches"><i class="s1"></i><i class="s2"></i><i class="s3"></i><i class="s4"></i><i class="s5"></i><i class="s6"></i></span>'
      ];
      var html = '<div class="neofetch"><pre class="neofetch-logo">' +
        LOGO.map(escapeHTML).join("\n") + '</pre><div class="neofetch-info">' +
        info.join("<br>") + "</div></div>";
      printHTML(html);
    }
  });

  // ---------- running commands ----------
  function run(line) {
    printHTML(promptHTML() + escapeHTML(line), "term-echo");
    var trimmed = line.trim();
    if (!trimmed) return;
    var parts = trimmed.split(/\s+/);
    var name = parts[0];
    var cmd = commands[name] || commands[name.toLowerCase()];
    if (!cmd) {
      print("tsh: command not found: " + name, "t-red");
      print("type help to see what's available", "t-dim");
      return;
    }
    try { cmd.run(parts.slice(1), trimmed); }
    catch (e) { print(name + ": something went wrong", "t-red"); }
    updatePrompt();
  }
  TanOS.runCommand = function (line) { run(line); updatePrompt(); };

  // ---------- Tab completion ----------
  function commonPrefix(list) {
    if (!list.length) return "";
    return list.reduce(function (a, b) {
      var i = 0;
      while (i < a.length && i < b.length && a[i] === b[i]) i++;
      return a.slice(0, i);
    });
  }

  function complete() {
    var value = input.value;
    var parts = value.split(/\s+/);
    var word = parts[parts.length - 1];
    var options;

    if (parts.length === 1) {
      options = Object.keys(commands).filter(function (n) { return !commands[n].hidden && n.indexOf(word) === 0; });
      if (options.length === 1) options = [options[0] + " "];
    } else {
      var slash = word.lastIndexOf("/");
      var dirPart = slash === -1 ? "" : word.slice(0, slash + 1);
      var namePart = slash === -1 ? word : word.slice(slash + 1);
      var dir = dirPart ? shell.resolve(dirPart) : cwd;
      if (!dir || dir.type !== "dir") return;
      var showHidden = namePart.charAt(0) === ".";
      options = listDir(dir, showHidden)
        .filter(function (n) { return n.name.indexOf(namePart) === 0; })
        .map(function (n) { return dirPart + n.name + (n.type === "dir" ? "/" : ""); });
      if (options.length === 1 && options[0].slice(-1) !== "/") options = [options[0] + " "];
    }

    if (!options.length) return;
    if (options.length === 1) {
      parts[parts.length - 1] = options[0];
      input.value = parts.join(" ");
      return;
    }
    var prefix = commonPrefix(options);
    if (prefix.length > word.length) {
      parts[parts.length - 1] = prefix;
      input.value = parts.join(" ");
    } else {
      printHTML(promptHTML() + escapeHTML(value), "term-echo");
      print(options.map(function (o) { return o.split("/").filter(Boolean).pop() + (o.slice(-1) === "/" ? "/" : ""); }).join("  "));
    }
  }

  // ---------- keyboard (only inside the terminal's own input) ----------
  input.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;   // leave browser shortcuts alone
    if (TanOS.onTerminalKey) TanOS.onTerminalKey(e);
    if (e.key === "Enter") {
      var line = input.value;
      input.value = "";
      if (line.trim()) { history.push(line); }
      histIndex = history.length;
      run(line);
      updatePrompt();
    } else if (e.key === "ArrowUp") {
      if (!history.length) return;
      e.preventDefault();
      histIndex = Math.max(0, histIndex - 1);
      input.value = history[histIndex];
      input.setSelectionRange(input.value.length, input.value.length);
    } else if (e.key === "ArrowDown") {
      if (!history.length) return;
      e.preventDefault();
      histIndex = Math.min(history.length, histIndex + 1);
      input.value = history[histIndex] || "";
    } else if (e.key === "Tab") {
      e.preventDefault();
      complete();
    } else if (e.key === "Escape") {
      // Esc in the terminal closes it (the global shortcut ignores typing fields).
      e.preventDefault();
      e.stopPropagation();   // so the global Esc doesn't close the next window too
      if (!input.value) TanOS.closeWindow(win);
      else input.value = "";
    }
  });

  // Clicking anywhere in the terminal (except on selected text) puts the cursor in the input.
  body.addEventListener("mouseup", function () {
    if (!String(window.getSelection())) input.focus({ preventScroll: true });
  });

  // ---------- open ----------
  var greeted = false;
  function open(opener) {
    win = TanOS.openWindow({
      id: "terminal",
      title: "terminal",
      body: body,
      width: 640,
      opener: opener,
      onclose: function () { win = null; }
    });
    win.el.classList.add("window-terminal");
    // The first time the terminal opens, it starts with neofetch.
    if (!greeted) {
      greeted = true;
      run("neofetch");
      printHTML('Welcome to <span class="t-mauve">TanOS</span>. Type <span class="t-green">help</span> to see the commands.');
    }
    updatePrompt();
    setTimeout(function () { input.focus({ preventScroll: true }); }, 0);
    return win;
  }

  TanOS.register("terminal", { title: "Terminal", open: open });
})();
