/* Sonsuz Yol — üretken müzik, motor ve ortam sesleri */
(function () {
  'use strict';
  const SY = window.SY;
  const U = SY.util;

  const A = (SY.audio = {
    ready: false, level: 0, playing: false, mode: 'gen', trackId: null,
    userIndex: -1, userTracks: [], vol: { master: 1, music: 0.7, engine: 0.6, ambient: 0.15 },
    listeners: [], freq: null,
  });

  let ctx = null, master, duckG, sfxBus, sfxLim, comp, analyser, musicBus, musicFilter, dry, duck, revSend, reverb, delaySend, delayNode, delayFb, delayFilter;
  let engineBus, ambBus, noiseBuf, crackleBuf;
  let timer = null, nextTime = 0, step = 0, track = null, crackle = null;
  let audioEl = null, mediaSrc = null;
  let eng = null, wind = null, amb = null;

  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const notify = () => A.listeners.forEach((f) => f());
  A.onChange = (f) => A.listeners.push(f);

  function makeNoise(sec) {
    const len = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function makeCrackle(sec) {
    const len = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        lp = lp * 0.97 + (Math.random() * 2 - 1) * 0.03;
        d[i] = lp * 0.6;
        if (Math.random() < 0.00035) {
          const amp = Math.random() * 0.9;
          for (let k = 0; k < 40 && i + k < len; k++) d[i + k] += amp * Math.exp(-k / 6) * (k % 2 ? -1 : 1);
        }
      }
    }
    return b;
  }
  function makeIR(dur, decay) {
    const len = Math.floor(ctx.sampleRate * dur);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  }

  A.init = function () {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9 * A.vol.master;
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.006;
    comp.release.value = 0.25;
    duckG = ctx.createGain();            // efekt anında müzik/motoru kısa süre kısmak için
    master.connect(duckG);
    duckG.connect(comp);
    comp.connect(ctx.destination);
    // efekt sesleri (çarpışma vb.): müziğin sıkıştırıcısına girmez, yoksa altında kaybolur.
    // Ana ses ayarına bağlı; yalnız tepe sınırlayıcıdan geçer.
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.9 * A.vol.master;
    sfxLim = ctx.createDynamicsCompressor();
    sfxLim.threshold.value = -4;
    sfxLim.knee.value = 2;
    sfxLim.ratio.value = 20;
    sfxLim.attack.value = 0.002;
    sfxLim.release.value = 0.12;
    sfxBus.connect(sfxLim);
    sfxLim.connect(ctx.destination);

    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.8;
    A.freq = new Uint8Array(analyser.frequencyBinCount);

    musicBus = ctx.createGain();
    musicBus.gain.value = 0;
    musicFilter = ctx.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = 18000;
    musicFilter.Q.value = 0.5;
    musicBus.connect(musicFilter);
    musicFilter.connect(analyser);
    analyser.connect(master);

    dry = ctx.createGain();
    dry.connect(musicBus);
    duck = ctx.createGain();
    duck.connect(dry);

    reverb = ctx.createConvolver();
    reverb.buffer = makeIR(3.4, 2.6);
    revSend = ctx.createGain();
    const revRet = ctx.createGain();
    revRet.gain.value = 0.85;
    revSend.connect(reverb);
    reverb.connect(revRet);
    revRet.connect(musicBus);

    delaySend = ctx.createGain();
    delayNode = ctx.createDelay(2.0);
    delayFb = ctx.createGain();
    delayFb.gain.value = 0.36;
    delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2600;
    delaySend.connect(delayNode);
    delayNode.connect(delayFilter);
    delayFilter.connect(delayFb);
    delayFb.connect(delayNode);
    delayFilter.connect(musicBus);

    engineBus = ctx.createGain();
    engineBus.gain.value = A.vol.engine;
    engineBus.connect(master);
    ambBus = ctx.createGain();
    ambBus.gain.value = A.vol.ambient;
    ambBus.connect(master);

    noiseBuf = makeNoise(2);
    crackleBuf = makeCrackle(5);
    setupEngine();
    A.ready = true;
    if (A._pendingAmb) A.setAmbience(A._pendingAmb);
    if (A._pendingEngine) A.setEngine(A._pendingEngine);
  };

  /* ---------------- enstrümanlar ---------------- */
  function noiseSrc(t, dur) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur);
    return s;
  }
  function out(node, o) {
    o = o || {};
    node.connect(o.duck ? duck : dry);
    if (o.rev) {
      const s = ctx.createGain();
      s.gain.value = o.rev;
      node.connect(s);
      s.connect(revSend);
    }
    if (o.dly) {
      const s = ctx.createGain();
      s.gain.value = o.dly;
      node.connect(s);
      s.connect(delaySend);
    }
  }
  function osc(type, f, t) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    return o;
  }

  const I = {
    kick(t, v, o) {
      v = v || 0.9;
      const k = osc('sine', 150, t), g = ctx.createGain();
      k.frequency.exponentialRampToValueAtTime(44, t + 0.12);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      k.connect(g);
      g.connect(dry);
      k.start(t);
      k.stop(t + 0.5);
      if (!(o && o.noPump)) {
        duck.gain.setTargetAtTime(0.28, t, 0.008);
        duck.gain.setTargetAtTime(1, t + 0.06, 0.11);
      }
    },
    snare(t, v, o) {
      o = o || {};
      const n = noiseSrc(t, 0.35), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass';
      f.frequency.value = o.freq || 1900;
      f.Q.value = 0.8;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (o.decay || 0.22));
      n.connect(f);
      f.connect(g);
      out(g, { rev: o.rev != null ? o.rev : 0.25 });
      const tn = osc('triangle', 220, t), tg = ctx.createGain();
      tn.frequency.exponentialRampToValueAtTime(160, t + 0.08);
      tg.gain.setValueAtTime(v * 0.6, t);
      tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      tn.connect(tg);
      tg.connect(dry);
      tn.start(t);
      tn.stop(t + 0.15);
    },
    clap(t, v) {
      const n = noiseSrc(t, 0.35), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass';
      f.frequency.value = 1150;
      f.Q.value = 1.1;
      g.gain.setValueAtTime(0.0001, t);
      for (let k = 0; k < 3; k++) {
        const tk = t + k * 0.011;
        g.gain.setValueAtTime(v, tk);
        g.gain.exponentialRampToValueAtTime(v * 0.15, tk + 0.01);
      }
      g.gain.setValueAtTime(v * 0.8, t + 0.034);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      n.connect(f);
      f.connect(g);
      out(g, { rev: 0.45 });
    },
    hat(t, v, open) {
      const n = noiseSrc(t, 0.3), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'highpass';
      f.frequency.value = 7200;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (open ? 0.2 : 0.04));
      n.connect(f);
      f.connect(g);
      out(g, { rev: 0.05 });
    },
    shaker(t, v) {
      const n = noiseSrc(t, 0.15), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass';
      f.frequency.value = 5600;
      f.Q.value = 0.7;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      n.connect(f);
      f.connect(g);
      out(g, { rev: 0.08 });
    },
    bass(t, m, d, v, o) {
      o = o || {};
      const f = mtof(m);
      const a = osc(o.type || 'sawtooth', f, t), sub = osc('sine', f / 2, t);
      const fl = ctx.createBiquadFilter(), g = ctx.createGain(), sg = ctx.createGain();
      fl.type = 'lowpass';
      fl.Q.value = o.q != null ? o.q : 4;
      fl.frequency.setValueAtTime((o.cut || 400) + (o.env || 800), t);
      fl.frequency.setTargetAtTime(o.cut || 400, t, o.fd || 0.08);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + 0.006);
      g.gain.setTargetAtTime(v * 0.75, t + 0.01, 0.15);
      g.gain.setTargetAtTime(0.0001, t + d, 0.04);
      sg.gain.value = 0.55;
      a.connect(fl);
      fl.connect(g);
      sub.connect(sg);
      sg.connect(g);
      out(g, { duck: o.duck });
      a.start(t);
      sub.start(t);
      a.stop(t + d + 0.35);
      sub.stop(t + d + 0.35);
    },
    pad(t, notes, d, v, o) {
      o = o || {};
      const fl = ctx.createBiquadFilter(), g = ctx.createGain();
      fl.type = 'lowpass';
      fl.frequency.value = o.cut || 1500;
      fl.Q.value = 0.6;
      const att = o.att || 0.4, rel = o.rel || 0.9;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + att);
      g.gain.setTargetAtTime(0.0001, t + d, rel / 3);
      fl.connect(g);
      out(g, { duck: o.duck !== false, rev: o.rev != null ? o.rev : 0.35 });
      const per = 1 / Math.sqrt(notes.length);
      notes.forEach((n) => {
        [-7, 7].forEach((det) => {
          const s = osc(o.type || 'sawtooth', mtof(n), t);
          s.detune.value = det + (Math.random() - 0.5) * 4;
          const ng = ctx.createGain();
          ng.gain.value = per * 0.5;
          s.connect(ng);
          ng.connect(fl);
          s.start(t);
          s.stop(t + d + rel + 0.2);
        });
      });
    },
    pluck(t, m, d, v, o) {
      o = o || {};
      const s = osc(o.type || 'sawtooth', mtof(m), t);
      const fl = ctx.createBiquadFilter(), g = ctx.createGain();
      fl.type = 'lowpass';
      fl.Q.value = 3;
      fl.frequency.setValueAtTime(o.cut || 3200, t);
      fl.frequency.setTargetAtTime(300, t, 0.09);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + 0.003);
      g.gain.setTargetAtTime(0.0001, t + 0.004, o.dec || 0.12);
      s.connect(fl);
      fl.connect(g);
      out(g, { duck: o.duck, rev: o.rev, dly: o.dly });
      s.start(t);
      s.stop(t + Math.max(d, 0.6) + 0.3);
    },
    keys(t, notes, d, v, o) {
      o = o || {};
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + 0.006);
      g.gain.setTargetAtTime(v * 0.45, t + 0.01, 0.5);
      g.gain.setTargetAtTime(0.0001, t + d, 0.25);
      out(g, { rev: o.rev != null ? o.rev : 0.28 });
      const per = 1 / Math.sqrt(notes.length);
      notes.forEach((n) => {
        const f = mtof(n);
        const c = osc('sine', f, t), mo = osc('sine', f, t), mg = ctx.createGain(), cg = ctx.createGain();
        const det = (Math.random() - 0.5) * (o.detune || 0);
        c.detune.value = det;
        mo.detune.value = det;
        mg.gain.setValueAtTime(f * 1.3, t);
        mg.gain.setTargetAtTime(f * 0.18, t, 0.35);
        mo.connect(mg);
        mg.connect(c.frequency);
        cg.gain.value = per;
        c.connect(cg);
        cg.connect(g);
        c.start(t);
        mo.start(t);
        c.stop(t + d + 1.2);
        mo.stop(t + d + 1.2);
      });
    },
    bell(t, m, v) {
      const f = mtof(m);
      const c = osc('sine', f, t), mo = osc('sine', f * 3.5, t), mg = ctx.createGain(), g = ctx.createGain();
      mg.gain.setValueAtTime(f * 2.4, t);
      mg.gain.setTargetAtTime(0, t, 0.6);
      mo.connect(mg);
      mg.connect(c.frequency);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + 0.003);
      g.gain.setTargetAtTime(0.0001, t + 0.01, 0.9);
      c.connect(g);
      out(g, { rev: 0.55, dly: 0.25 });
      c.start(t);
      mo.start(t);
      c.stop(t + 4);
      mo.stop(t + 4);
    },
    mallet(t, m, v) {
      const f = mtof(m);
      const a = osc('sine', f, t), b = osc('sine', f * 4, t), g = ctx.createGain(), bg = ctx.createGain();
      bg.gain.setValueAtTime(0.35, t);
      bg.gain.setTargetAtTime(0, t, 0.04);
      b.connect(bg);
      bg.connect(g);
      a.connect(g);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + 0.003);
      g.gain.setTargetAtTime(0.0001, t + 0.005, 0.2);
      out(g, { rev: 0.25, dly: 0.22 });
      a.start(t);
      b.start(t);
      a.stop(t + 1.5);
      b.stop(t + 1.5);
    },
    lead(t, m, d, v) {
      const f = mtof(m);
      const fl = ctx.createBiquadFilter(), g = ctx.createGain();
      fl.type = 'lowpass';
      fl.frequency.value = 2600;
      fl.Q.value = 1.5;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + 0.025);
      g.gain.setTargetAtTime(v * 0.8, t + 0.03, 0.2);
      g.gain.setTargetAtTime(0.0001, t + d, 0.12);
      fl.connect(g);
      out(g, { rev: 0.3, dly: 0.32 });
      const lfo = osc('sine', 5.2, t), lg = ctx.createGain();
      lg.gain.setValueAtTime(0, t);
      lg.gain.linearRampToValueAtTime(14, t + 0.35);
      lfo.connect(lg);
      [-6, 6].forEach((det) => {
        const s = osc('sawtooth', f, t);
        s.detune.value = det;
        lg.connect(s.detune);
        s.connect(fl);
        s.start(t);
        s.stop(t + d + 0.8);
      });
      lfo.start(t);
      lfo.stop(t + d + 0.8);
    },
    sub(t, m, d, v) {
      const s = osc('sine', mtof(m), t), g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + 1.2);
      g.gain.setTargetAtTime(0.0001, t + d, 0.8);
      s.connect(g);
      g.connect(dry);
      s.start(t);
      s.stop(t + d + 4);
    },
  };

  function motif(seed, scale, o) {
    const r = U.seeded(seed);
    const notes = {};
    let idx = Math.floor(scale.length / 2);
    const len = o.len || 32;
    for (let s = 0; s < len;) {
      const strong = s % 4 === 0;
      if (r() < (strong ? o.pStrong : o.pWeak)) {
        idx = U.clamp(idx + Math.round((r() - 0.5) * 4), 0, scale.length - 1);
        const dur = [2, 2, 3, 4, 6][Math.floor(r() * 5)];
        notes[s] = { m: scale[idx], d: dur };
        s += dur;
      } else s += 1;
    }
    return notes;
  }

  /* ---------------- istasyonlar ---------------- */
  const TRACKS = (A.TRACKS = [
    {
      id: 'gece', name: 'Gece Yarısı Sürüşü', mood: 'Synthwave', bpm: 98, swing: 0,
      colors: ['#ff3ea5', '#6a1bb0'], desc: 'Neon ışıklar, ağır nabızlı synthler.', filter: 18000,
      prog: [{ r: 45, t: [57, 60, 64, 67] }, { r: 41, t: [57, 60, 65, 69] }, { r: 48, t: [55, 60, 64, 67] }, { r: 43, t: [55, 59, 62, 67] }],
      init() { this.lead = motif(11, [69, 72, 74, 76, 79, 81, 84], { pStrong: 0.6, pWeak: 0.15 }); },
      step(bar, s, t, spb) {
        const sec = Math.floor(bar / 8) % 4, ch = this.prog[bar % 4], barD = spb * 16;
        if (s === 0) I.pad(t, ch.t, barD * 0.98, 0.16, { cut: sec === 3 ? 900 : 1700, att: 0.35, rel: 0.7, rev: 0.35 });
        const drums = sec === 1 || sec === 2;
        if (drums) {
          if (s % 4 === 0) I.kick(t, 0.95);
          if (s === 4 || s === 12) I.snare(t, 0.36, { rev: 0.4 });
          if (s % 4 === 2) I.hat(t, 0.11, true); else if (s % 2 === 1) I.hat(t, 0.045);
        } else if (sec === 0 && bar % 8 >= 4 && s % 4 === 2) I.hat(t, 0.07, true);
        if (sec !== 0 && s % 2 === 0) I.bass(t, ch.r + (s % 4 === 2 ? 12 : 0), spb * 1.7, 0.3, { cut: 280, env: 900, q: 5, duck: true });
        const pat = [0, 1, 2, 3, 2, 1, 2, 3];
        I.pluck(t, ch.t[pat[s % 8]] + (s >= 8 ? 24 : 12), spb, sec === 3 ? 0.045 : 0.06, { type: 'sawtooth', cut: 2600, dly: 0.3, rev: 0.15, duck: true });
        if (sec === 2) { const n = this.lead[(bar % 2) * 16 + s]; if (n) I.lead(t, n.m, n.d * spb, 0.085); }
      },
    },
    {
      id: 'lofi', name: 'Yağmurlu Kahve', mood: 'Lo-fi', bpm: 76, swing: 0.17,
      colors: ['#d39a6a', '#4a3a6e'], desc: 'Camda yağmur, elde sıcak bir kahve.', filter: 3600, crackle: true,
      prog: [{ r: 41, t: [57, 60, 64, 67] }, { r: 40, t: [55, 59, 62, 64] }, { r: 38, t: [53, 57, 60, 64] }, { r: 36, t: [52, 55, 59, 62] }],
      init() { this.mel = motif(23, [72, 74, 76, 79, 81, 84], { pStrong: 0.45, pWeak: 0.12 }); },
      step(bar, s, t, spb) {
        const sec = Math.floor(bar / 8) % 4, ch = this.prog[bar % 4], barD = spb * 16;
        if (s === 0) I.keys(t, ch.t, barD * 0.55, 0.15, { detune: 9 });
        if (s === 10 && Math.random() < 0.6) I.keys(t, ch.t.slice(1), spb * 4, 0.08, { detune: 9 });
        if (sec > 0) {
          if (s === 0 || s === 10 || (s === 7 && Math.random() < 0.35)) I.kick(t, 0.75, { noPump: true });
          if (s === 4 || s === 12) I.snare(t, 0.2, { freq: 1500, decay: 0.18, rev: 0.15 });
          if (s % 2 === 0) I.hat(t, 0.05 + Math.random() * 0.04);
          if (s === 0) I.bass(t, ch.r, spb * 6, 0.36, { type: 'triangle', cut: 500, env: 200, q: 1 });
          if (s === 10) I.bass(t, ch.r + 7, spb * 4, 0.28, { type: 'triangle', cut: 500, env: 200, q: 1 });
        }
        if (sec >= 2) { const n = this.mel[(bar % 2) * 16 + s]; if (n) I.bell(t, n.m, 0.055); }
      },
    },
    {
      id: 'yildiz', name: 'Yıldız Tozu', mood: 'Ambient', bpm: 64, swing: 0,
      colors: ['#5ef2c4', '#2a3a8a'], desc: 'Yavaş nefes alan pedler, uzak çanlar.', filter: 9000,
      prog: [{ r: 36, t: [55, 60, 64, 71, 74] }, { r: 45, t: [57, 60, 64, 67, 72] }, { r: 41, t: [53, 57, 64, 71] }, { r: 43, t: [55, 60, 62, 64, 69] }],
      step(bar, s, t, spb) {
        const ch = this.prog[Math.floor(bar / 2) % 4], barD = spb * 16;
        if (bar % 2 === 0 && s === 0) {
          I.pad(t, ch.t, barD * 2, 0.15, { cut: 1200, att: 1.8, rel: 3, rev: 0.75, duck: false });
          I.sub(t, ch.r, barD * 2, 0.2);
        }
        if (s % 2 === 0 && Math.random() < 0.15) I.bell(t, U.pick([72, 74, 76, 79, 81, 84, 86, 88]), 0.05);
      },
    },
    {
      id: 'nabiz', name: 'Neon Nabız', mood: 'Outrun', bpm: 116, swing: 0,
      colors: ['#3ef0ff', '#ff3ea5'], desc: 'Gaza basmak için yazılmış bir gece.', filter: 18000,
      prog: [{ r: 40, t: [52, 55, 59, 64] }, { r: 36, t: [52, 55, 60, 64] }, { r: 43, t: [55, 59, 62, 67] }, { r: 38, t: [54, 57, 62, 66] }],
      init() { this.lead = motif(7, [76, 78, 79, 81, 83, 86, 88], { pStrong: 0.7, pWeak: 0.3 }); },
      step(bar, s, t, spb) {
        const sec = Math.floor(bar / 8) % 4, ch = this.prog[bar % 4], barD = spb * 16;
        if (s === 0) I.pad(t, ch.t.map((n) => n + 12), barD, 0.1, { cut: 2200, att: 0.05, rel: 0.3, rev: 0.3 });
        if (sec !== 3) {
          if (s % 4 === 0) I.kick(t, 1);
          if (s === 4 || s === 12) I.clap(t, 0.32);
          if (s % 4 === 2) I.hat(t, 0.13, true); else I.hat(t, 0.04);
        }
        const bp = [0, 0, 12, 0, 0, 12, 0, 12, 0, 0, 12, 0, 0, 12, 12, 0];
        if (sec !== 0) I.bass(t, ch.r + bp[s], spb * 0.9, 0.28, { cut: 350, env: 1400, q: 7, duck: true });
        if (s % 2 === 0 || sec === 3) I.pluck(t, ch.t[(s >> 1) % 4] + 24, spb * 0.8, 0.045, { type: 'square', cut: 3000, dly: 0.25, duck: true });
        if (sec === 1 || sec === 2) { const n = this.lead[(bar % 2) * 16 + s]; if (n) I.lead(t, n.m, n.d * spb, 0.075); }
      },
    },
    {
      id: 'kiyi', name: 'Kıyıda Gün Batımı', mood: 'Tropikal', bpm: 104, swing: 0.08,
      colors: ['#ffb36b', '#ff6b8a'], desc: 'Sıcak tahta sesleri, tuzlu bir esinti.', filter: 14000,
      prog: [{ r: 41, t: [53, 57, 60, 64] }, { r: 43, t: [55, 59, 62, 64] }, { r: 40, t: [52, 55, 59, 62] }, { r: 45, t: [55, 57, 60, 64] }],
      init() { this.mel = motif(31, [72, 74, 76, 79, 81, 84, 86], { pStrong: 0.65, pWeak: 0.3 }); },
      step(bar, s, t, spb) {
        const sec = Math.floor(bar / 8) % 4, ch = this.prog[bar % 4];
        if (sec !== 0) {
          if (s % 4 === 0) I.kick(t, 0.7, { noPump: true });
          if (s === 4 || s === 12) I.clap(t, 0.18);
          I.shaker(t, s % 2 ? 0.045 : 0.075);
        }
        if (s % 4 === 2) I.keys(t, ch.t.map((n) => n + 12), spb * 1.5, 0.07, {});
        if ((s === 0 || s === 3 || s === 8 || s === 11) && sec !== 0) I.bass(t, ch.r + 12, spb * 1.8, 0.3, { type: 'triangle', cut: 900, env: 600, q: 2 });
        if (sec >= 1) { const n = this.mel[(bar % 2) * 16 + s]; if (n) I.mallet(t, n.m, 0.15); }
        if (sec === 0 && s % 4 === 0) I.mallet(t, ch.t[(s >> 2) % 4] + 12, 0.09);
      },
    },
  ]);

  /* ---------------- zamanlayıcı ---------------- */
  function tick() {
    if (!track || !ctx) return;
    const spb = 60 / track.bpm / 4;
    if (nextTime < ctx.currentTime - 0.05) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + 0.16) {
      try { track.step(Math.floor(step / 16), step % 16, nextTime, spb); } catch (e) { console.error(e); }
      const sw = track.swing || 0;
      nextTime += spb * (step % 2 === 0 ? 1 + sw : 1 - sw);
      step++;
    }
  }

  function setCrackle(on) {
    if (crackle) {
      try { crackle.src.stop(); } catch (e) {}
      crackle = null;
    }
    if (on) {
      const src = ctx.createBufferSource();
      src.buffer = crackleBuf;
      src.loop = true;
      const g = ctx.createGain();
      g.gain.value = 0.22;
      src.connect(g);
      g.connect(musicBus);
      src.start();
      crackle = { src, g };
    }
  }

  function fadeMusic(to, tc) {
    if (!ctx) return;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setTargetAtTime(to, ctx.currentTime, tc || 0.15);
  }

  function stopGen() {
    clearInterval(timer);
    timer = null;
    setCrackle(false);
  }
  function stopUser() {
    if (audioEl) audioEl.pause();
  }

  A.playTrack = function (id) {
    A.init();
    if (!ctx) return;
    stopUser();
    clearInterval(timer);
    track = TRACKS.find((t) => t.id === id) || TRACKS[0];
    if (track.init && !track._ready) { track.init(); track._ready = true; }
    step = 0;
    nextTime = ctx.currentTime + 0.12;
    musicFilter.frequency.setTargetAtTime(track.filter || 18000, ctx.currentTime, 0.2);
    setCrackle(!!track.crackle);
    timer = setInterval(tick, 25);
    tick();
    fadeMusic(A.vol.music, 0.3);
    A.mode = 'gen';
    A.trackId = track.id;
    A.playing = true;
    notify();
  };

  A.playUser = function (i) {
    A.init();
    if (!ctx || !A.userTracks[i]) return;
    stopGen();
    if (!audioEl) {
      audioEl = new Audio();
      audioEl.addEventListener('ended', () => A.next());
      mediaSrc = ctx.createMediaElementSource(audioEl);
      mediaSrc.connect(musicBus);
    }
    musicFilter.frequency.setTargetAtTime(20000, ctx.currentTime, 0.05);
    audioEl.src = A.userTracks[i].url;
    audioEl.play().catch(() => {});
    fadeMusic(A.vol.music, 0.1);
    A.mode = 'user';
    A.userIndex = i;
    A.playing = true;
    notify();
  };

  A.addFiles = function (files) {
    let added = 0;
    Array.from(files || []).forEach((f) => {
      if (!f.type.startsWith('audio') && !/\.(mp3|wav|ogg|m4a|flac|aac|opus)$/i.test(f.name)) return;
      A.userTracks.push({ name: f.name.replace(/\.[^.]+$/, ''), url: URL.createObjectURL(f) });
      added++;
    });
    notify();
    return added;
  };
  A.removeUser = function (i) {
    const t = A.userTracks[i];
    if (!t) return;
    const wasPlaying = A.mode === 'user' && A.userIndex === i;
    URL.revokeObjectURL(t.url);
    A.userTracks.splice(i, 1);
    if (wasPlaying) {
      if (A.userTracks.length) A.playUser(Math.min(i, A.userTracks.length - 1));
      else A.playTrack(A.trackId || TRACKS[0].id);
    } else if (A.mode === 'user' && A.userIndex > i) A.userIndex--;
    notify();
  };

  A.pause = function () {
    if (!ctx) return;
    clearInterval(timer);
    timer = null;
    fadeMusic(0, 0.05);
    if (A.mode === 'user' && audioEl) audioEl.pause();
    A.playing = false;
    notify();
  };
  A.resume = function () {
    A.init();
    if (!ctx) return;
    if (A.mode === 'user' && audioEl && audioEl.src) {
      audioEl.play().catch(() => {});
      fadeMusic(A.vol.music, 0.1);
      A.playing = true;
      notify();
    } else A.playTrack(A.trackId || TRACKS[0].id);
  };
  A.toggle = () => (A.playing ? A.pause() : A.resume());
  A.next = function () {
    if (A.mode === 'user' && A.userTracks.length) A.playUser((A.userIndex + 1) % A.userTracks.length);
    else {
      const i = TRACKS.findIndex((t) => t.id === A.trackId);
      A.playTrack(TRACKS[(i + 1) % TRACKS.length].id);
    }
  };
  A.prev = function () {
    if (A.mode === 'user' && A.userTracks.length) A.playUser((A.userIndex - 1 + A.userTracks.length) % A.userTracks.length);
    else {
      const i = TRACKS.findIndex((t) => t.id === A.trackId);
      A.playTrack(TRACKS[(i - 1 + TRACKS.length) % TRACKS.length].id);
    }
  };
  A.current = function () {
    if (A.mode === 'user' && A.userTracks[A.userIndex]) return { title: A.userTracks[A.userIndex].name, sub: 'Senin müziğin' };
    const t = TRACKS.find((x) => x.id === A.trackId) || TRACKS[0];
    return { title: t.name, sub: t.mood + ' · ' + t.bpm + ' BPM', track: t };
  };

  // efekt sesleri için: ana ses düğmesine bağlı çıkış (ctx yalnız "Yola çık"tan sonra var)
  A.sfx = () => (ctx ? { ctx, out: sfxBus } : null);
  // müzik + motor + ortamı kısa süre kıs (depth: 0–1 arası kısma oranı, dur: saniye)
  A.duck = function (depth, dur) {
    if (!ctx) return;
    const now = ctx.currentTime, g = duckG.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(1 - depth, now + 0.03);
    g.setTargetAtTime(1, now + 0.03 + dur, dur * 0.6);
  };

  A.setVolume = function (kind, v) {
    A.vol[kind] = v;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (kind === 'master') {
      master.gain.setTargetAtTime(0.9 * v, now, 0.05);
      sfxBus.gain.setTargetAtTime(0.9 * v, now, 0.05);
    }
    if (kind === 'music' && A.playing) musicBus.gain.setTargetAtTime(v, now, 0.05);
    if (kind === 'engine') engineBus.gain.setTargetAtTime(v, now, 0.05);
    if (kind === 'ambient') ambBus.gain.setTargetAtTime(v, now, 0.05);
  };

  /* ---------------- motor ---------------- */
  const ENGINES = {
    v8: { f0: 34, f1: 118, filt: 1, wave: 'sawtooth', whine: 0 },
    turbo: { f0: 42, f1: 150, filt: 1.2, wave: 'sawtooth', whine: 0.6 },
    diesel: { f0: 28, f1: 88, filt: 0.75, wave: 'square', whine: 0.2 },
    classic: { f0: 30, f1: 100, filt: 0.85, wave: 'sawtooth', whine: 0 },
    ev: { f0: 0, f1: 0, filt: 0, wave: 'sine', whine: 1, ev: true },
  };
  /* Profil alanları (yalnız f0, f1, filt, wave zorunlu; diğerlerinin varsayılanı eski sesi verir):
     f0/f1   rölanti / tepe devirde temel frekans (Hz)
     filt    alçak geçiren filtre katsayısı (parlaklık), q: filtre rezonansı (2.5)
     wave    ana osilatör dalgası ('sawtooth' | 'square' | 'triangle' | 'sine')
     whine   turbo/şanzıman ıslığı düzeyi (0–1), ev: true → yalnız elektrik vınlaması
     o2      ikinci kare dalganın frekans oranı (1.007 = hafif detune), o2Gain (0.35)
     o3      alt oktav sinüsün oranı (0.5)
     pulse   ateşleme darbesi: genliği temel frekansın pulseRatio katında açıp kapatır (0 = yok).
             0.3–0.6 V8 homurtusu / boxer "tok tok"u verir. pulseRatio varsayılanı 0.5
     gears   vites sayısı (6), gain: toplam motor düzeyi çarpanı (1)
     Ek araba dosyaları kendi profilini SY.audio.ENGINES.ad = {...} ile ekler. */
  A.ENGINES = ENGINES;
  let engProfile = ENGINES.v8;

  function setupEngine() {
    eng = {
      o1: ctx.createOscillator(), o2: ctx.createOscillator(), o3: ctx.createOscillator(),
      f: ctx.createBiquadFilter(), g: ctx.createGain(), wh: ctx.createOscillator(), wg: ctx.createGain(),
      pm: ctx.createGain(), am: ctx.createOscillator(), amG: ctx.createGain(), g2: null,
    };
    eng.o1.type = 'sawtooth';
    eng.o2.type = 'square';
    eng.o3.type = 'sine';
    eng.f.type = 'lowpass';
    eng.f.Q.value = 2.5;
    eng.g.gain.value = 0;
    const g2 = (eng.g2 = ctx.createGain());
    g2.gain.value = 0.35;
    eng.o1.connect(eng.f);
    eng.o2.connect(g2);
    g2.connect(eng.f);
    eng.o3.connect(eng.f);
    // ateşleme darbesi: pm kazancı 1 ± pulse arasında salınır
    eng.pm.gain.value = 1;
    eng.am.type = 'triangle';
    eng.amG.gain.value = 0;
    eng.am.connect(eng.amG);
    eng.amG.connect(eng.pm.gain);
    eng.f.connect(eng.pm);
    eng.pm.connect(eng.g);
    eng.g.connect(engineBus);
    eng.wh.type = 'sine';
    eng.wg.gain.value = 0;
    eng.wh.connect(eng.wg);
    eng.wg.connect(engineBus);
    [eng.o1, eng.o2, eng.o3, eng.wh, eng.am].forEach((o) => o.start());

    const ns = ctx.createBufferSource();
    ns.buffer = noiseBuf;
    ns.loop = true;
    const wf = ctx.createBiquadFilter();
    wf.type = 'bandpass';
    wf.Q.value = 0.6;
    const wg = ctx.createGain();
    wg.gain.value = 0;
    ns.connect(wf);
    wf.connect(wg);
    wg.connect(ambBus);
    ns.start();
    wind = { f: wf, g: wg };
  }

  A.setEngine = function (type) {
    if (!ctx) { A._pendingEngine = type; return; }
    engProfile = ENGINES[type] || ENGINES.v8;
    const p = engProfile, now = ctx.currentTime;
    eng.o1.type = p.wave;
    eng.f.Q.setTargetAtTime(p.q != null ? p.q : 2.5, now, 0.05);
    eng.g2.gain.setTargetAtTime(p.o2Gain != null ? p.o2Gain : 0.35, now, 0.05);
    eng.amG.gain.setTargetAtTime(p.ev ? 0 : p.pulse || 0, now, 0.05);
  };

  A.setDrive = function (sn, throttle, braking) {
    if (!ctx || !eng) return;
    const now = ctx.currentTime;
    const p = engProfile;
    const gears = p.gears || 6;
    const sp = U.clamp(sn, 0, 1) * gears;
    const gear = Math.min(gears - 1, Math.floor(sp));
    const frac = sp - gear;
    let rpm = sn < 0.015 ? 0.15 : 0.28 + frac * 0.62 + gear * 0.015;
    rpm = U.clamp(rpm, 0, 1);
    if (!p.ev) {
      const f = p.f0 + rpm * (p.f1 - p.f0);
      eng.o1.frequency.setTargetAtTime(f, now, 0.05);
      eng.o2.frequency.setTargetAtTime(f * (p.o2 || 1.007), now, 0.05);
      eng.o3.frequency.setTargetAtTime(f * (p.o3 || 0.5), now, 0.05);
      eng.am.frequency.setTargetAtTime(f * (p.pulseRatio || 0.5), now, 0.05);
      eng.f.frequency.setTargetAtTime((240 + rpm * 900 + throttle * 700) * p.filt, now, 0.06);
      eng.g.gain.setTargetAtTime((0.06 + throttle * 0.07 + rpm * 0.05) * (p.gain || 1), now, 0.08);
    } else {
      eng.g.gain.setTargetAtTime(0, now, 0.1);
    }
    let wf = 0, wv = 0;
    if (p.ev) { wf = 160 + sn * 1500; wv = 0.012 + sn * 0.028 + throttle * 0.01; }
    else if (p.whine) { wf = 1500 + rpm * 1800; wv = throttle * 0.006 * p.whine; }
    if (wf) eng.wh.frequency.setTargetAtTime(wf, now, 0.08);
    eng.wg.gain.setTargetAtTime(wv, now, 0.1);
    wind.f.frequency.setTargetAtTime(300 + sn * 1500, now, 0.2);
    wind.g.gain.setTargetAtTime(Math.pow(sn, 1.6) * 0.32 + (braking ? 0.02 : 0), now, 0.2);
  };

  A.setEngineMute = function (m) {
    if (!ctx) return;
    engineBus.gain.setTargetAtTime(m ? 0 : A.vol.engine, ctx.currentTime, 0.2);
  };

  /* ---------------- ortam sesleri ---------------- */
  A.setAmbience = function (type) {
    if (!ctx) { A._pendingAmb = type; return; }
    if (amb) {
      const old = amb;
      old.g.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
      setTimeout(() => { old.nodes.forEach((n) => { try { n.stop(); } catch (e) {} }); clearInterval(old.timer); }, 2000);
      amb = null;
    }
    const g = ctx.createGain();
    g.gain.value = 0;
    g.connect(ambBus);
    const nodes = [];
    const noise = () => {
      const s = ctx.createBufferSource();
      s.buffer = noiseBuf;
      s.loop = true;
      s.start(0, Math.random());
      nodes.push(s);
      return s;
    };
    const filt = (type, f, q) => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q || 0.7;
      return b;
    };
    const lfo = (rate, depth, target) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.frequency.value = rate;
      og.gain.value = depth;
      o.connect(og);
      og.connect(target);
      o.start();
      nodes.push(o);
    };
    let target = 0.5, timerId = null;
    if (type === 'rain') {
      const n = noise(), h = filt('highpass', 900), l = filt('lowpass', 7500);
      n.connect(h); h.connect(l); l.connect(g);
      const n2 = noise(), l2 = filt('lowpass', 400), g2 = ctx.createGain();
      g2.gain.value = 0.6;
      n2.connect(l2); l2.connect(g2); g2.connect(g);
      target = 0.28;
    } else if (type === 'waves') {
      const n = noise(), l = filt('lowpass', 520), wg = ctx.createGain();
      wg.gain.value = 0.5;
      n.connect(l); l.connect(wg); wg.connect(g);
      lfo(0.11, 0.45, wg.gain);
      lfo(0.07, 220, l.frequency);
      target = 0.5;
    } else if (type === 'arctic') {
      const n = noise(), b = filt('bandpass', 620, 5);
      n.connect(b); b.connect(g);
      lfo(0.06, 260, b.frequency);
      target = 0.6;
    } else if (type === 'desert') {
      const n = noise(), b = filt('bandpass', 420, 1.4), wg = ctx.createGain();
      wg.gain.value = 0.5;
      n.connect(b); b.connect(wg); wg.connect(g);
      lfo(0.09, 0.4, wg.gain);
      target = 0.35;
    } else if (type === 'forest') {
      const n = noise(), b = filt('bandpass', 2200, 0.5), wg = ctx.createGain();
      wg.gain.value = 0.25;
      n.connect(b); b.connect(wg); wg.connect(g);
      lfo(0.13, 0.15, wg.gain);
      timerId = setInterval(() => {
        if (Math.random() > 0.35) return;
        const t0 = ctx.currentTime + 0.05;
        const base = U.rand(2400, 4200);
        const count = U.randInt(2, 5);
        for (let i = 0; i < count; i++) {
          const t = t0 + i * U.rand(0.09, 0.16);
          const o = ctx.createOscillator(), og = ctx.createGain();
          o.frequency.setValueAtTime(base, t);
          o.frequency.exponentialRampToValueAtTime(base * U.rand(1.2, 1.6), t + 0.06);
          og.gain.setValueAtTime(0.0001, t);
          og.gain.linearRampToValueAtTime(0.05, t + 0.01);
          og.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
          o.connect(og); og.connect(g);
          o.start(t); o.stop(t + 0.1);
        }
      }, 900);
      target = 0.6;
    } else {
      const o = ctx.createOscillator(), l = filt('lowpass', 180), og = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = 55;
      og.gain.value = 0.05;
      o.connect(l); l.connect(og); og.connect(g);
      o.start();
      nodes.push(o);
      target = 0.4;
    }
    g.gain.setTargetAtTime(target, ctx.currentTime + 0.3, 0.8);
    amb = { g, nodes, timer: timerId };
  };

  /* ---------------- analiz ---------------- */
  A.update = function (dt) {
    if (!analyser) return;
    analyser.getByteFrequencyData(A.freq);
    let s = 0;
    for (let i = 1; i < 6; i++) s += A.freq[i];
    const lvl = A.playing ? s / (5 * 255) : 0;
    A.level = U.damp(A.level, lvl, 12, dt);
  };

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else ctx.resume();
  });
})();
