# tankap.com

My personal website, built as **TanOS**: a small, original desktop OS that runs in the browser.
My intro, projects and experience are files you open, there's a terminal to explore with, and
there's a piano, because why not.

**Live at [tankap.com](https://tankap.com)**

## About

I'm Tan Kap, a BSc Computer Science student at UCL, currently working on
[HoloRepository](https://github.com/HoloRepository/HoloRepository). Outside of code
I play the piano: Rachmaninoff and Scriabin are my favourites.

## What's inside

### The desktop
- A top bar with the TanOS logo (it opens the `/` menu), the focused window's name, a live heartbeat line (click it for a hard beat; click it ten times fast and it flatlines), and a clock in your time zone. TanOS is always dark (Catppuccin Mocha)
- A desktop with icons for every file and folder, plus the apps (settings, the bin, the terminal, about_me.md and my resume come first; those three apps stay put and can't be moved or binned, only deleted with `rm`); one click or tap opens them, windows grow out of the icon you clicked, and on big screens you can drag icons to any spot on an invisible grid (a reload puts them back)
- Selecting several icons at once: hold the right (or left) mouse button on an empty part of the desktop and drag a box over them; dragging any of them brings the rest along (to another spot, into a folder or into the bin), right-clicking one offers "move N items to bin", and clicking the empty desktop lets go (mouse only, not on phones)
- Flat windows you can drag, resize from any edge or corner, minimise to the top bar (`[_]`), maximise (`[□]` or double-click the title bar) and close (`[x]` or `Esc`)
- Drag a window to the left or right edge to snap it to half the screen, or to the top to maximise it
- A `/` menu to open any file, folder or app by typing part of its name
- Right-click menus nearly everywhere, each for what is under the pointer: the desktop (new folder, new note, terminal, wallpaper, screensaver, settings), icons (open, move to…, move to desktop, copy link, move to bin), folder windows (new folder, up, open in terminal), the bin (restore, delete forever, empty bin), window title bars, sticky notes, Paint's canvas and the terminal. On touch screens, press and hold instead
- Files and folders can be moved anywhere: drag them between folder windows, onto folder icons, onto the desktop or into the bin (on phones, "move to…" in the press-and-hold menu). A reload puts everything back
- Wallpapers drawn as subtle CSS patterns: waves (the default), grid, dots, heartbeat, diagonal, or plain
- The Matrix theme (the terminal's `matrix` command) has its own falling-code wallpaper and "digital rain" screensaver, and the logo becomes "Matrix"; typing `matrix` again leaves it (it isn't remembered after a reload); while it's on, Settings only offers those two, and exiting the Matrix brings back your own choices
- A screensaver after two minutes idle or when you click the clock (a starfield by default, or a heartbeat monitor, bouncing logo or clock); a click, tap or key press closes it

### Apps
- **Reader:** shows the `.md` files, with links between them; `about_me.md` opens when you arrive
- **Resume:** `Tan_Kap_Resume.pdf` (linked from `about_me.md`) shows my resume's pages, with a download PDF button in the window's path bar
- **Folders:** each opens in its own window as a little desktop of icons, like a Mac; click a folder inside to go into it, `[..]` to go back up
- **Paint:** draw with the current theme's palette (the 26 Catppuccin Mocha colours, or greens and blacks in Matrix). Entering or leaving the Matrix repaints the whole drawing in the new colours. Brush, eraser, four sizes, undo (even after clearing) and new. **save** keeps the drawing in Paint's own saved drawings (in your browser; nothing is downloaded or uploaded), where you can open or delete it later
- **Calculator:** follows normal maths order (× and ÷ before + and −), shows the answer as you type, and works with the keyboard while it's focused
- **Bin:** delete any file, folder or app by dragging it onto the bin (or into its window), or right-clicking it ("move to bin"); `rm <name>` in the terminal skips the bin and deletes it straight away. The bin's window is a little desktop of what's inside: right-click something to restore it or delete it forever, or drag it back out onto the desktop or into a folder (on phones each item has restore and delete forever buttons). Things in the bin can't be opened ("…is in the bin. Restore it first?"). Paint's deleted drawings go there too. Nothing is saved: a reload puts everything back
- **ransom:** a suspicious file that starts in the bin. Restore it and TanOS still won't open it ("can't be verified") until you run `chmod +x ransom` in the terminal (`cat ransom` hints at it), then open it or run `./ransom`; its icon trembles until you play it once or reload. The game closes every window and locks everything else (including the `/` menu, the right-click menu and the screensaver): a skull wants 1000 coins in one minute. Coins keep appearing on free spots of the desktop; drag them onto the skull's window, 100 each, or into the bin to clear space, while copies of the skull keep popping up all over the screen (never on or under the skull's window, which always stays in view; on smaller screens they shrink to fit). Pop-ups like to land on coins, and coins like to turn up under pop-ups. Win and everything unlocks; lose and every file, folder and app stays locked until you refresh. In the Matrix everything glitches and it's far harder despite 90 seconds: many more pop-ups, and fake coins with a skull on them that take 200 away. Beating it puts a skull next to the logo (green once you've beaten the Matrix mode), remembered in your browser. Not on phones
- **Sticky notes:** stick notes on the desktop, drag them around, resize them and change their colour; they stack with windows (click one to bring it to the front) and are kept in your browser. On phones the Notes app lists them
- **Settings:** wallpaper, and which screensaver to use and when it starts
- **Physics:** a playground for the whole desktop, with a small rigid-body engine (boxes that tumble, stack, slide and bounce). Pick a world: gravity (everything falls and piles up; icons pile on each other, windows and notes each drop to the floor on their own), moon (a sixth of the pull, floaty and bouncy), upside down (everything falls up), sideways (everything falls to the right), bouncy (everything is rubber), jupiter (two and a half times heavier), zero gravity (everything drifts and bounces off the edges) or a black hole that follows the pointer and swallows everything. Grab an icon, a window by its title bar or a note by its top strip: it swings from where you hold it, and letting go mid-swing throws it. Extras on top: snow that settles on top of windows, notes, icons and the floor (move a window and its snow slides off; wave the pointer and the flakes blow about), a thunderstorm (rain, thunder, and lightning that burns a few desktop icons, which land in the bin), wind, a tornado that sucks things up and flings them out, a flood (everything floats, then it drains), a meteor shower, an earthquake, explode, and slow motion (everything at a quarter speed). It keeps going with the window closed; normal floats everything back, and starting ransom stops all of it at once. Phones: only the icons move
- **Terminal:** `help` (`help <command>` for more), `ls`, `cd`, `pwd`, `cat`, `open`, `clear`, `whoami`, `echo`, `date`, `rm` (deletes a file, folder or app straight away, without the bin; even settings, the terminal or the bin itself), `chmod` (read, write and execute permissions like on Linux, with `+r -r +w -w +x -x`, `=` or numbers like `644`: a file needs r to be read or opened and x to run with `./name`; a folder needs r to be listed, w for anything to be added, moved or deleted in it, and x to be entered; an app needs x to run. `rm` asks before deleting something without w, unless it's `rm -f`. Anything that can't be opened gets a yellow warning sign; `help chmod` explains it, `ls -l` shows them, and a reload resets everything), `matrix` (turns TanOS black and green; `matrix` again brings back Catppuccin Mocha), `calc` (e.g. `calc 12*(3+4)`), `paint`, `note`, `settings` and `neofetch`, with Tab completion and ↑/↓ history
- **Piano:** the keyboard at the top and, underneath it, the pieces I play. Two playable octaves, or three when the window is wide; click, tap, glide with the mouse, or use your keyboard. Notes ring while you hold them and stop when you let go. The sound is recordings of a real grand piano (see below), played with the Web Audio API; softer notes are darker, like a real hammer. Until the recordings have loaded, a small synthesised piano fills in

### The files

```
~/
├── about_me.md
├── Tan_Kap_Resume.pdf
├── projects/
│   ├── holorepository.md
│   ├── bioreactor.md
│   ├── tankap-com.md
│   ├── grade-manager.md
│   ├── patient-dashboard.md
│   ├── tetris-ai.md
│   ├── meallogger.md
│   └── marker-robot.md
├── experience/
│   ├── gantek.md
│   └── first-robotics.md
├── tips.md
└── piano          (the Piano app: the keyboard, with my repertoire under it)
```

`tips.md` lists the handy things that are easy to miss. Every file can be linked to directly: `tankap.com/#projects/holorepository` opens that file
(and `tankap.com/#piano` the Piano), and the address bar follows
whichever window you're looking at.

### Smaller screens
On a computer screen smaller than 1280 × 800, all of TanOS shrinks in proportion (down to 65%), like zooming the page out, so you get the same desktop with the same room, just smaller.

### Phones
On small screens the desktop becomes a home screen with an app grid. Apps open full screen
with a `‹ back` button, and your phone's back gesture works too.

### Accessibility
- All the content is real HTML underneath, so search engines, screen readers and visitors without JavaScript get it as a plain page
- Everything works with a mouse or touch alone; keyboard shortcuts are plain keys only (no Ctrl, Cmd or Alt) and stay out of the way while you type
- Animations switch off for visitors who prefer reduced motion

## Built with

- Plain HTML, CSS and JavaScript: no framework, no build step
- [Catppuccin](https://catppuccin.com) Mocha colours
- Piano sound: the [Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3) by Alexander Holm, licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) (one sample every three notes, converted to MP3)
- [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono) for the interface, [Instrument Serif](https://fonts.google.com/specimen/Instrument+Serif) for headings and [Inter](https://fonts.google.com/specimen/Inter) for body text, from Google Fonts

## Files

| File | What it is |
| --- | --- |
| `public/index.html` | Page shell that loads TanOS, plus every file's content as plain HTML |
| `public/css/tanos.css` | Colours, fonts, top bar, desktop, wallpapers, screensavers, the `/` menu and the right-click menu |
| `public/css/wm.css` | Window and desktop icon styles |
| `public/css/doc.css` | Reader and document styles, and the plain no-JavaScript page |
| `public/css/files.css` | Folder and bin windows (little desktops) |
| `public/css/terminal.css` | Terminal styles |
| `public/css/piano.css` | Piano app styles |
| `public/css/settings.css` | Settings app styles |
| `public/css/calculator.css` | Calculator styles |
| `public/css/paint.css` | Paint app styles |
| `public/css/notes.css` | Sticky note styles |
| `public/css/physics.css` | The physics app, the black hole, earthquakes and snow |
| `public/css/ransom.css` | ransom: the skull, its pop-ups, the coins, the Matrix glitches and the achievement |
| `public/css/bin.css` | Bin styles |
| `public/js/tanos.js` | TanOS core: shared state, themes and app registration |
| `public/js/zoom.js` | Shrinks everything in proportion on screens smaller than 1280 × 800 (down to 65%), and converts mouse positions to match |
| `public/js/settings.js` | Saved settings: wallpaper and screensaver |
| `public/js/topbar.js` | Top bar: the logo and `/` menu button, minimised windows, heartbeat and clock |
| `public/js/audio.js` | Plays the piano recordings (with a synth as a fallback) |
| `public/js/fs.js` | The pretend file system |
| `public/js/router.js` | Shareable links to files and folders |
| `public/js/wm.js` | Window manager: windows, resizing, snapping, minimising, system warnings and phone back navigation |
| `public/js/icons.js` | Desktop icons, glyphs and the desktop ripple |
| `public/js/keys.js` | Keyboard shortcuts |
| `public/js/apps/reader.js` | Reader app |
| `public/js/apps/files.js` | Folder windows: little desktops of icons |
| `public/js/apps/terminal.js` | Terminal app |
| `public/js/apps/piano.js` | Piano app: the keyboard and my repertoire |
| `public/js/apps/settings.js` | Settings app |
| `public/js/apps/calculator.js` | Calculator, and the `calc` command |
| `public/js/apps/paint.js` | Paint app, its theme palettes and saved drawings |
| `public/js/apps/notes.js` | Sticky notes |
| `public/js/apps/physics.js` | The physics app: picks the world and the extras |
| `public/js/apps/bin.js` | The bin |
| `public/js/apps/ransom.js` | ransom: the warning, its `chmod` rules, the game and the achievement |
| `public/js/minis.js` | Small touches inside documents (the mini terminal, the spinning photo) |
| `public/js/physics.js` | The physics engine: a small rigid-body engine (after Box2D Lite) with worlds (gravity, moon, upside down, sideways, bouncy, jupiter, zero gravity, black hole), earthquakes, explosions and slow motion |
| `public/js/snow.js` | Snow that settles on top of windows, notes, icons and the floor |
| `public/js/weather.js` | The physics app's weather: thunderstorm (lightning bins icons), wind, tornado, flood and meteor shower, drawn on one canvas over the desktop |
| `public/js/select.js` | Selecting several desktop icons with a box, to move them together |
| `public/js/perms.js` | Read, write and execute permissions (`chmod`), and what they allow (forgotten on reload) |
| `public/js/menu.js` | The `/` menu |
| `public/js/contextmenu.js` | Right-click (and press-and-hold) menus for everything |
| `public/js/dnd.js` | Dragging things between the desktop, folders and the bin |
| `public/js/boot.js` | Start-up: desktop icons and the first windows |
| `public/js/screensaver.js` | The screensavers, and starting one when TanOS is left idle or the clock is clicked |
| `public/audio/piano/` | Piano recordings: 17 notes from the Salamander Grand Piano (CC BY 3.0) |
| `public/tan.jpg` | Profile photo |
| `public/Tan_Kap_Resume.pdf` | My resume, for download |
| `public/resume/` | The resume's pages as pictures, shown in TanOS and on the plain page |
| `public/og.png` | Link-preview image for when the site is shared (a capture of the TanOS desktop) |
| `public/favicon.ico`, `public/favicon-32.png`, `public/apple-touch-icon.png` | "TK" monogram icon |
| `wrangler.jsonc` | Cloudflare config: serves `public/` as a static site |
| `src/worker.js` | Redirects www.tankap.com to tankap.com |

## Deployment

Hosted on Cloudflare Workers, connected to this repo. Every push to `main` deploys automatically.
