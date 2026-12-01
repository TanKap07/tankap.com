// Sound: the piano, played with the Web Audio API.
//
// Notes come from real recordings of a grand piano: the Salamander Grand Piano by Alexander
// Holm (CC BY 3.0), one sample every three semitones in public/audio/piano/, each tuned up or
// down to the notes around it. Softer notes are also a little darker, like a real hammer.
// They load the first time sound is needed; until they're ready (or if they can't load),
// a small synthesised piano plays instead.
//
// The fallback synth builds each note the way a real piano string sounds:
//  - a stack of partials (overtones), slightly sharp the higher they go, like a stiff steel string
//  - the overtones a hammer brings out depend on how hard it hits, and fade faster than the fundamental
//  - two strings per note, a hair out of tune with each other, so the tone gently shimmers
//  - a bright attack that settles into a softer, long tail (the two-stage decay of a real piano)
//  - a tiny felt "thump" from the hammer, and a short room reverb around everything
//  - when you let go of a key the damper stops the string, except at the very top, which has none
//
// TanOS.audio.play(midi, options) plays one note and returns { release() }.
//   options: { volume (0-1), length (seconds before the key is let go), hold (true: wait for
//              release()), at (seconds from now) }
(function () {
  "use strict";

  var ctx = null, bus = null, noise = null, wet = null;
  var voices = [];
  var MAX_VOICES = 28;

  function freq(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  // A short, soft room: decaying stereo noise used as a reverb impulse.
  function room(c) {
    var len = Math.floor(c.sampleRate * 2.2), buf = c.createBuffer(2, len, c.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch), prev = 0;
      for (var i = 0; i < len; i++) {
        var t = i / c.sampleRate;
        // Smoothed noise (darker tail), fading out exponentially.
        prev = prev * 0.6 + (Math.random() * 2 - 1) * 0.4;
        d[i] = prev * Math.exp(-t * 3.2) * (t < 0.012 ? t / 0.012 : 1);
      }
    }
    return buf;
  }

  function context() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      // Everything goes through one bus: dry, plus a little reverb.
      bus = ctx.createGain();
      bus.gain.value = 0.7;
      var squash = ctx.createDynamicsCompressor();   // keeps big chords from clipping
      squash.threshold.value = -18;
      squash.knee.value = 12;
      squash.ratio.value = 5;
      squash.attack.value = 0.002;
      squash.release.value = 0.25;
      var verb = ctx.createConvolver();
      verb.buffer = room(ctx);
      wet = ctx.createGain();
      wet.gain.value = 0.22;
      bus.connect(squash);
      bus.connect(verb).connect(wet).connect(squash);
      squash.connect(ctx.destination);
      // The hammer's felt thump: a little shared burst of noise.
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.08), ctx.sampleRate);
      var n = noise.getChannelData(0);
      for (var i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume();
    load();
    return ctx;
  }

  // ---------- the recorded piano ----------
  var SAMPLES = { 45: "A2", 48: "C3", 51: "Ds3", 54: "Fs3", 57: "A3", 60: "C4", 63: "Ds4", 66: "Fs4",
    69: "A4", 72: "C5", 75: "Ds5", 78: "Fs5", 81: "A5", 84: "C6", 87: "Ds6", 90: "Fs6", 93: "A6" };
  var buffers = {};            // midi -> { buffer, start } once loaded
  var loading = null;

  function load() {
    if (loading || !ctx || !window.fetch) return loading;
    loading = Promise.all(Object.keys(SAMPLES).map(function (m) {
      var url = "/audio/piano/" + SAMPLES[m] + ".mp3";
      function get() {
        return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); });
      }
      // One retry, in case a connection drops.
      return get().catch(function () { return new Promise(function (ok) { setTimeout(ok, 800); }).then(get); })
        .then(function (data) {
          return new Promise(function (ok, fail) { ctx.decodeAudioData(data, ok, fail); });
        })
        .then(function (buffer) {
          // Skip the bit of silence MP3 files start with, so notes sound the moment you press.
          var d = buffer.getChannelData(0), i = 0;
          while (i < d.length && Math.abs(d[i]) < 0.003) i++;
          buffers[m] = { buffer: buffer, start: Math.max(0, i / buffer.sampleRate - 0.002) };
        })
        .catch(function () { /* that note falls back to the synth */ });
    })).then(function () {
      // The recordings already have their own room, so less added reverb.
      if (Object.keys(buffers).length) wet.gain.value = 0.12;
    });
    return loading;
  }

  // The closest recorded note to this one.
  function nearest(midi) {
    var best = null;
    Object.keys(buffers).forEach(function (m) {
      if (best === null || Math.abs(m - midi) < Math.abs(best - midi)) best = +m;
    });
    return best !== null && Math.abs(best - midi) <= 6 ? best : null;
  }

  function playSample(midi, base, vel, t, options) {
    var c = ctx, s = buffers[base];
    var src = c.createBufferSource();
    src.buffer = s.buffer;
    src.playbackRate.value = Math.pow(2, (midi - base) / 12);
    // Softer playing is quieter and darker.
    var tone = c.createBiquadFilter();
    tone.type = "lowpass";
    tone.Q.value = 0.3;
    tone.frequency.value = 900 + 19000 * vel * vel;
    var g = c.createGain();
    g.gain.value = 1.4 * Math.pow(vel, 1.5);
    src.connect(tone).connect(g);
    if (c.createStereoPanner) {
      var pan = c.createStereoPanner();
      pan.pan.value = Math.max(-0.35, Math.min(0.35, (midi - 64) / 70));
      g.connect(pan).connect(bus);
    } else g.connect(bus);
    src.start(t, s.start);
    var end = t + (s.buffer.duration - s.start) / src.playbackRate.value;

    var voice = { done: false, midi: midi };
    voice.release = function (when) {
      if (voice.done) return;
      voice.done = true;
      var at = Math.max(c.currentTime, when || 0);
      // Dampers stop the string quickly; the top of a real piano has none.
      var damp = midi >= 89 ? 0.9 : 0.09;
      g.gain.cancelScheduledValues(at);
      g.gain.setValueAtTime(g.gain.value, at);
      g.gain.setTargetAtTime(0, at, damp);
      try { src.stop(Math.min(end, at + damp * 8)); } catch (e) {}
    };
    src.onended = function () {
      voice.done = true;
      var i = voices.indexOf(voice);
      if (i !== -1) voices.splice(i, 1);
      try { g.disconnect(); } catch (e) {}
    };
    voices.push(voice);
    if (voices.length > MAX_VOICES) voices[0].release();
    if (!options.hold) voice.release(t + (options.length || 1.6));
    return voice;
  }

  function play(midi, options) {
    var c = context();
    if (!c) return { release: function () {} };
    options = options || {};
    var vel = Math.max(0.05, Math.min(1, options.volume == null ? 0.85 : options.volume));
    var t = c.currentTime + (options.at || 0) + 0.005;
    var base = nearest(midi);
    if (base !== null) return playSample(midi, base, vel, t, options);
    var f0 = freq(midi);
    var high = Math.max(0, Math.min(1, (midi - 36) / 60));     // 0 = low bass, 1 = top of the keyboard

    // How long the string rings: long in the bass, short at the top.
    var ring = 7 * Math.pow(2, -(midi - 40) / 18);
    ring = Math.max(0.5, Math.min(9, ring));
    // String stiffness: overtones get sharper further up the keyboard.
    var B = 0.00006 * Math.pow(2, (midi - 40) / 14);
    // The brighter you play, the more overtones the hammer brings out.
    var count = Math.max(1, Math.min(14, Math.floor(7500 / f0)));

    var note = c.createGain();          // the damper acts on this
    note.gain.value = 1;
    var pan = c.createStereoPanner ? c.createStereoPanner() : null;
    var tone = c.createBiquadFilter();  // brightness that mellows as the note rings on
    tone.type = "lowpass";
    tone.Q.value = 0.4;
    var bright = Math.min(14000, f0 * (5 + 14 * vel));
    tone.frequency.setValueAtTime(bright, t);
    tone.frequency.setTargetAtTime(Math.max(f0 * 2.5, 500), t + 0.02, ring * 0.35);
    note.connect(tone);
    if (pan) { pan.pan.value = (midi - 60) / 60; tone.connect(pan).connect(bus); }
    else tone.connect(bus);

    var level = 0.8 * Math.pow(vel, 1.4) * (1.15 - 0.4 * high);
    var oscs = [];
    var weights = [], total = 0;
    for (var n = 1; n <= count; n++) {
      // Hammer strikes about 1/8 along the string, which softens every 8th overtone.
      var w = Math.abs(Math.sin(Math.PI * n / 8.3)) / Math.pow(n, 1.35 - 0.55 * vel);
      if (n === 1) w *= 0.8 + 0.5 * high;             // bass notes are rich in overtones
      weights.push(w);
      total += w;
    }

    weights.forEach(function (w, i) {
      var n = i + 1;
      var fn = n * f0 * Math.sqrt(1 + B * n * n);
      if (fn > 16000) return;
      var amp = level * w / total;
      var decay = ring / (1 + 0.45 * (n - 1));        // higher overtones fade sooner
      var g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.002 + 0.004 * (1 - high));
      // First a quick drop as the attack settles, then the long tail.
      g.gain.setTargetAtTime(amp * 0.35, t + 0.006, 0.06 + 0.25 * decay / ring);
      g.gain.setTargetAtTime(0, t + 0.25, decay);
      g.connect(note);
      // Two strings for the lower overtones, a few cents apart, for that slow shimmer.
      var strings = n <= 4 && midi > 30 ? [-0.9, 0.9] : [0];
      strings.forEach(function (cents) {
        var o = c.createOscillator();
        o.type = "sine";
        o.frequency.value = fn * Math.pow(2, cents / 1200);
        var s = c.createGain();
        s.gain.value = 1 / strings.length;
        o.connect(s).connect(g);
        o.start(t);
        oscs.push(o);
      });
    });

    // The hammer's thump: a tiny burst of filtered noise.
    var thump = c.createBufferSource();
    thump.buffer = noise;
    var band = c.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = Math.min(3500, f0 * 3 + 200);
    band.Q.value = 0.9;
    var tg = c.createGain();
    tg.gain.setValueAtTime(0, t);
    tg.gain.linearRampToValueAtTime(0.06 * vel * vel, t + 0.001);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    thump.connect(band).connect(tg).connect(note);
    thump.start(t);
    thump.stop(t + 0.08);

    var end = t + Math.min(10, ring * 4);
    oscs.forEach(function (o) { o.stop(end); });

    var voice = { note: note, oscs: oscs, done: false, midi: midi };
    voice.release = function (when) {
      if (voice.done) return;
      voice.done = true;
      var at = Math.max(c.currentTime, when || 0);
      // The top of a real piano has no dampers, so those notes ring on by themselves.
      var damp = midi >= 89 ? ring * 0.5 : 0.07 + 0.08 * (1 - high);
      note.gain.cancelScheduledValues(at);
      note.gain.setValueAtTime(note.gain.value, at);
      note.gain.setTargetAtTime(0, at, damp);
      var stopAt = Math.min(end, at + damp * 8);
      oscs.forEach(function (o) { try { o.stop(stopAt); } catch (e) {} });
      setTimeout(function () {
        var i = voices.indexOf(voice);
        if (i !== -1) voices.splice(i, 1);
        try { note.disconnect(); } catch (e) {}
      }, (stopAt - c.currentTime) * 1000 + 100);
    };

    // Too many notes at once: let go of the oldest.
    voices.push(voice);
    if (voices.length > MAX_VOICES) voices[0].release();

    if (!options.hold) voice.release(t + (options.length || 1.6));
    else setTimeout(function () { voice.release(); }, (end - c.currentTime) * 1000);
    return voice;
  }

  TanOS.audio = {
    play: play, freq: freq,
    // A promise for when the recordings have loaded (null until loading starts).
    ready: function () { return loading; },
    // Start loading the recordings early (the Piano calls this when it opens).
    // (Browsers only allow sound after a click or key press, so before that it waits for one.)
    preload: function () {
      if (!navigator.userActivation || navigator.userActivation.hasBeenActive) { context(); return loading; }
      ["pointerdown", "keydown"].forEach(function (type) {
        window.addEventListener(type, function () { context(); }, { once: true, capture: true });
      });
      return null;
    }
  };
})();
