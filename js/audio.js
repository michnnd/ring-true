/* Ring True: all sound. Every call takes an explicit audio-clock time, so the same calls can be
   replayed into an OfflineAudioContext for measuring and for the video. No samples, no files. */
(function (G) {
  'use strict';
  const RT = G.RT = G.RT || {};
  const TAU = Math.PI * 2;

  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  const ringTime = strike => Math.min(9, 8.6 * Math.pow(247 / strike, 0.8));

  /* One struck bell, stereo. Each partial is a decaying resonator; an uneven one is a pair,
     in step at the moment of the blow (see hungPartials). */
  function renderStrike(sr, bell, opt) {
    opt = opt || {};
    const T = ringTime(bell.strike) * (opt.damp || 1), dur = Math.min(opt.max || 7, T);
    const n = Math.floor(dur * sr), L = new Float32Array(n), R = new Float32Array(n), r = rng(bell.n * 977);
    const vel = opt.vel || 0.8, size = Math.pow(bell.strike / 440, -0.35) * 0.26;
    RT.hungPartials(bell).forEach((p, j) => {
      if (p.f > sr * 0.42 || p.f > 15000) return;
      const amp = p.a * size * Math.pow(vel, 0.7 + 0.35 * Math.log2(p.f / bell.strike + 1)) / (1 + Math.pow(p.f / 9000, 2));
      const k = Math.exp(-6.908 / (T * p.d * sr));
      const keep = 1 + 0.4 * p.share, list = p.share > 0.001 ? [[p.f, (1 - p.share) * keep], [p.twin, p.share * keep]] : [[p.f, 1]];
      const pan = (j % 2 ? 0.16 : -0.16) * (j < 2 ? 0.3 : 1), ph = r() * TAU;
      const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
      const stop = Math.min(n, Math.ceil(-Math.log(1e-5) / 6.908 * T * p.d * sr * 1.2));
      for (const [f, share] of list) {
        const w = TAU * f / sr, c = 2 * k * Math.cos(w), kk = k * k, a = amp * share;
        let y1 = a * Math.sin(ph - w) / k, y2 = a * Math.sin(ph - 2 * w) / kk;
        for (let i = 0; i < stop; i++) { const y = c * y1 - kk * y2; y2 = y1; y1 = y; L[i] += y * gl; R[i] += y * gr; }
      }
    });
    /* the clapper: a few milliseconds of soft noise */
    let lp = 0; const kc = Math.exp(-TAU * (1500 + 3800 * vel) / sr), nb = Math.floor(0.03 * sr);
    for (let i = 0; i < nb && i < n; i++) { lp = lp * kc + (1 - kc) * (r() * 2 - 1); const x = lp * Math.exp(-i / (0.004 * sr)) * 0.34 * vel; L[i] += x; R[i] += x; }
    const a = Math.floor(0.0012 * sr), z = Math.floor(0.25 * sr);
    for (let i = 0; i < a; i++) { const g = 0.5 - 0.5 * Math.cos(Math.PI * i / a); L[i] *= g; R[i] *= g; }
    for (let i = 0; i < z; i++) { const g = 0.5 - 0.5 * Math.cos(Math.PI * i / z); L[n - 1 - i] *= g; R[n - 1 - i] *= g; }
    return [L, R];
  }

  /* A small stone room, made of decaying noise that darkens as it dies. */
  function room(sr, seconds, seed) {
    const n = Math.floor(sr * seconds), out = [], pre = Math.floor(0.018 * sr);
    for (let ch = 0; ch < 2; ch++) {
      const r = rng(seed + ch), x = new Float32Array(n); let a = 0, b = 0, e = 0;
      for (let i = pre; i < n; i++) {
        const t = (i - pre) / sr, w = r() * 2 - 1;
        const k = 0.62 * Math.exp(-t * 1.3) + 0.06;
        a += k * (w - a); b += 0.02 * (a - b);
        x[i] = (a - b) * Math.min(1, t / 0.04) * Math.exp(-6.908 * t / (seconds * 0.95));
        e += x[i] * x[i];
      }
      const g = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) x[i] *= g;
      out.push(x);
    }
    return out;
  }

  class Engine {
    constructor(ctx, dest) {
      this.ctx = ctx; this.log = null; this.live = new Set(); this.buffers = {}; this.t60 = 7;
      const g = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
      this.dry = g(1); this.send = g(0.2); this.sum = g(0.9);
      const conv = ctx.createConvolver(); conv.normalize = false;
      const ir = room(ctx.sampleRate, 2.3, 7), ib = ctx.createBuffer(2, ir[0].length, ctx.sampleRate);
      ib.copyToChannel(ir[0], 0); ib.copyToChannel(ir[1], 1); conv.buffer = ib;
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.16;
      const post = g(0.78);
      const clip = ctx.createWaveShaper(), N = 2049, c = new Float32Array(N);
      for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 2 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.22 * Math.tanh((a - 0.7) / 0.22)); }
      clip.curve = c;
      this.out = g(1); this.vol = 1;
      this.dry.connect(this.sum); this.dry.connect(this.send); this.send.connect(conv); conv.connect(this.sum);
      this.sum.connect(lim); lim.connect(post); post.connect(clip); clip.connect(this.out); this.out.connect(dest || ctx.destination);
      this._bench();
      const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = nb.getChannelData(0), r = rng(31);
      for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
      this.noise = nb;
    }
    _rec(name, args) { if (this.log) this.log.push([name, args]); }

    /* ---- the bell on the lathe: 14 oscillators that never stop, and five guide notes ---- */
    _bench() {
      const c = this.ctx;
      this.bench = c.createGain(); this.bench.gain.value = 1; this.bench.connect(this.dry);
      this.pair = []; this.osc = []; this.guide = []; this.env = [];
      const warm = c.createWaveShaper(), N = 1025, cv = new Float32Array(N);
      /* a little curve, so the throb of a 150 Hz hum also reaches a phone speaker through its overtones */
      for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 2 - 1; cv[i] = Math.tanh(1.7 * x + 0.35) - Math.tanh(0.35); }
      warm.curve = cv;
      const dc = c.createBiquadFilter(); dc.type = 'highpass'; dc.frequency.value = 50;
      warm.connect(dc); dc.connect(this.bench);
      for (let j = 0; j < 14; j++) {
        const o = c.createOscillator(), g = c.createGain(); g.gain.value = 0; o.frequency.value = 200 + j; o.connect(g);
        if (j < 5) {
          const bus = c.createGain(), an = c.createAnalyser ? c.createAnalyser() : null;
          g.connect(bus); bus.connect(j === 2 ? warm : this.bench);
          if (an) { an.fftSize = 2048; bus.connect(an); }
          const go = c.createOscillator(), gg = c.createGain(); gg.gain.value = 0; go.connect(gg); gg.connect(bus); go.start();
          this.pair.push({ bus, an }); this.guide.push({ o: go, g: gg, env: { v: 0, t: 0, to: 0, tau: 1 } });
        } else g.connect(this.bench);
        o.start(); this.osc.push({ o, g, env: { v: 0, t: 0, to: 0, tau: 1 } });
      }
      this.sel = -1;
    }
    /* A gain we can always read back: it is only ever moved by exponentials whose state we keep. */
    _at(e, t) { return e.to + (e.v - e.to) * Math.exp(-Math.max(0, t - e.t) / e.tau); }
    _go(node, t, to, tau, jump) {
      const e = node.env, p = node.g.gain; let v = this._at(e, t);
      p.cancelScheduledValues(t); p.setValueAtTime(v, t);
      if (jump !== undefined) { v = jump; p.linearRampToValueAtTime(v, t + 0.004); t += 0.004; }
      p.setTargetAtTime(to, t, tau);
      node.env = { v, t, to, tau };
    }
    tune(t, freqs, guides, strike, now) {
      this._rec('tune', [t, freqs, guides, strike, now]);
      const tau = now ? 0.0005 : 0.012;
      freqs.forEach((f, j) => this.osc[j].o.frequency.setTargetAtTime(f, t, tau));
      this.gf = guides;
      guides.forEach((f, j) => this.guide[j].o.frequency.setTargetAtTime(f, t, now ? tau : 0.1));
      this.t60 = ringTime(strike);
    }
    /* equal loudness, roughly: a high ring needs less than a low one */
    _lean(k) { return Math.max(0.7, Math.min(1.5, Math.pow(480 / this.gf[k], 0.45))); }
    /* Strike the bell on the lathe. The ring being listened to is held up, and its guide note answers it at the same strength. */
    knock(t, amps, decs, sel, vel) {
      this._rec('knock', [t, amps, decs, sel, vel]);
      this.sel = sel;
      for (let j = 0; j < 14; j++) {
        const on = j === sel, up = on ? this._lean(sel) : 1, lean = sel < 0 || on ? 1 : 0.5;
        const peak = on ? 0.105 * up : amps[j] * 0.15 * lean * vel, tau = on ? 1.9 : this.t60 * decs[j] / 6.908 * (sel < 0 ? 1 : 0.7);
        this._go(this.osc[j], t, 0, tau, Math.min(0.2, this._at(this.osc[j].env, t) * 0.25 + peak));
      }
      for (let k = 0; k < 5; k++) {
        if (k === sel) this._go(this.guide[k], t, 0, 1.9, Math.min(0.2, this._at(this.osc[k].env, t + 0.004)));
        else this._go(this.guide[k], t, 0, 0.05);
      }
      this._click(t, 2600, 0.10 * vel, 0.012);
    }
    /* The warbling old bell on the lathe: every low partial has its twin. */
    knockOld(t, amps, decs, vel) {
      this._rec('knockOld', [t, amps, decs, vel]);
      for (let j = 0; j < 14; j++) this._go(this.osc[j], t, 0, this.t60 * decs[j] / 6.908, amps[j] * 0.12 * vel);
      for (let k = 0; k < 5; k++) this._go(this.guide[k], t, 0, this.t60 * decs[k] / 6.908, amps[k] * 0.10 * vel);
      this.sel = 0; this._click(t, 1800, 0.12 * vel, 0.016);
    }
    cutOn(t, sel, old) {
      this._rec('cutOn', [t, sel, old]);
      this.sel = sel; const hold = old ? 0 : 0.085 * this._lean(sel);
      for (let j = 0; j < 14; j++) {
        if (old && j < 5) this._go(this.osc[j], t, 0.07, 0.12);
        else if (j === sel) this._go(this.osc[j], t, hold, 0.05);
        else this._go(this.osc[j], t, j < 5 ? 0.010 : 0.005, 0.25);
      }
      for (let k = 0; k < 5; k++) this._go(this.guide[k], t, old ? 0.058 : k === sel ? hold : 0, old ? 0.12 : 0.05);
      this._scrapeOff(t);
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(1500 + sel * 420, t);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.012, t + 0.05);
      s.connect(f); f.connect(g); g.connect(this.bench); s.start(t);
      this.scr = { s, f, g };
    }
    /* force 0..1, and whether the tool is in the hard seam */
    press(t, force, seam) {
      this._rec('press', [t, force, seam]);
      if (!this.scr) return;
      this.scr.g.gain.setTargetAtTime(seam ? 0.16 : 0.012 + 0.03 * force, t, seam ? 0.01 : 0.04);
      this.scr.f.frequency.setTargetAtTime(seam ? 700 : 1500 + this.sel * 420 + 900 * force, t, 0.03);
    }
    _scrapeOff(t) {
      if (!this.scr) return;
      const { s, g } = this.scr; this.scr = null;
      g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.025); s.stop(t + 0.25);
    }
    cutOff(t) {
      this._rec('cutOff', [t]);
      this._scrapeOff(t);
      for (let j = 0; j < 14; j++) this._go(this.osc[j], t, 0, 1.9);
      for (let k = 0; k < 5; k++) this._go(this.guide[k], t, 0, 1.9);
    }
    hush(t, tau) {
      this._rec('hush', [t, tau]);
      this._scrapeOff(t);
      for (const n of this.osc) this._go(n, t, 0, tau || 0.12);
      for (const n of this.guide) this._go(n, t, 0, tau || 0.12);
    }
    /* What the listened-to pair is really doing now: {level, throb}, both 0..1, measured from the sound. */
    listen(t) {
      const k = this.sel; if (k < 0 || !this.pair[k].an) return { level: 0, throb: 1 };
      const a = this.pair[k].an, b = this._scope || (this._scope = new Float32Array(2048)); a.getFloatTimeDomainData(b);
      let s = 0; const N = 1200; for (let i = 2048 - N; i < 2048; i++) s += b[i] * b[i];
      const have = Math.sqrt(2 * s / N), full = this._at(this.osc[k].env, t) + this._at(this.guide[k].env, t);
      return { level: Math.min(1, full / 0.17), throb: full > 0.002 ? Math.min(1, have / full) : 1 };
    }

    /* ---- hung bells ---- */
    hang(n, bell, opt) { /* render once, after the bell is tuned */
      this._rec('hang', [n, JSON.parse(JSON.stringify(bell)), opt]);
      const sr = this.ctx.sampleRate, [L, R] = renderStrike(sr, bell, opt), b = this.ctx.createBuffer(2, L.length, sr);
      b.copyToChannel(L, 0); b.copyToChannel(R, 1); this.buffers[n] = b;
    }
    /* strength 0..1: a lighter blow is duller as well as quieter */
    toll(t, n, vel, pan, strength) {
      this._rec('toll', [t, n, vel, pan, strength]);
      const c = this.ctx, b = this.buffers[n]; if (!b) return;
      const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = vel;
      let tail = g;
      if (strength !== undefined && strength < 0.98) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = 500 * Math.pow(2, 5.2 * strength); g.connect(f); tail = f; }
      if (c.createStereoPanner && pan) { const p = c.createStereoPanner(); p.pan.value = pan; tail.connect(p); tail = p; }
      s.connect(g); tail.connect(this.dry); s.start(t);
      const v = { s, g }; this.live.add(v); s.onended = () => { this.live.delete(v); tail.disconnect(); };
      return v;
    }
    /* stop every hung bell, sounding or still to come */
    still(t, tau) {
      this._rec('still', [t, tau]);
      for (const v of this.live) { const p = v.g.gain; if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { const now = p.value; p.cancelScheduledValues(t); p.setValueAtTime(now, t); } p.setTargetAtTime(0, t, tau || 0.06); v.s.stop(t + (tau || 0.06) * 6); }
    }
    /* rope tick for counting in */
    tick(t, strong) { this._rec('tick', [t, strong]); this._click(t, strong ? 900 : 620, strong ? 0.34 : 0.22, 0.02); }
    _click(t, hz, amp, len) {
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise; f.type = 'lowpass'; f.frequency.value = hz;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.0015); g.gain.setTargetAtTime(0, t + 0.0015, len);
      s.connect(f); f.connect(g); g.connect(this.dry); s.start(t, (hz % 7) / 10); s.stop(t + len * 9);
    }
    /* the hums of the hung bells, held very quietly under the last peal */
    drone(t, freqs, points) { /* points: [[time, level], ...], the first reached half a second after t */
      this._rec('drone', [t, freqs, points]);
      const c = this.ctx, g = c.createGain(), end = points[points.length - 1][0]; g.gain.setValueAtTime(0, t);
      points.forEach(([at, v]) => g.gain.linearRampToValueAtTime(v, Math.max(at, t + 0.5))); g.connect(this.dry);
      const os = freqs.map((f, i) => { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = f; a.gain.value = 1 / freqs.length; o.connect(a); a.connect(g); o.start(t); o.stop(end + 0.1); return o; });
      const v = { s: { stop: x => os.forEach(o => o.stop(x)) }, g }; this.live.add(v); os[0].onended = () => { this.live.delete(v); g.disconnect(); };
    }
    /* how much of the room is heard */
    space(t, level, tau) { this._rec('space', [t, level, tau]); this.send.gain.cancelScheduledValues(t); this.send.gain.setTargetAtTime(level, t, tau || 0.6); }
    /* the sea beyond the wall: two loops of dulled noise, rising and falling out of step */
    sea(t, level) {
      this._rec('sea', [t, level]);
      const c = this.ctx;
      if (!this.sg) {
        this.sg = c.createGain(); this.sg.gain.value = 0; this.sg.connect(this.dry);
        [[0.31, 0.083, 420], [0.47, 0.127, 900]].forEach(([rate, slow, hz]) => {
          const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), d = c.createGain();
          s.buffer = this.noise; s.loop = true; s.playbackRate.value = rate; f.type = 'lowpass'; f.frequency.value = hz; g.gain.value = 0.55; l.frequency.value = slow; d.gain.value = 0.4;
          s.connect(f); f.connect(g); g.connect(this.sg); l.connect(d); d.connect(g.gain); s.start(t); l.start(t);
        });
      }
      this.sg.gain.cancelScheduledValues(t); this.sg.gain.setTargetAtTime(level, t, 0.8);
    }
    volume(t, v) { this._rec('volume', [t, v]); this.vol = v; this.out.gain.setTargetAtTime(v, t, 0.03); }
  }

  /* the drone's shape from a given whole pull on, so a pause in the last peal does not lose it */
  function dronePoints(t0, from) { const o = []; for (let p = from; p <= 20; p++) o.push([t0 + p * 13 * RT.BLOW, RT.arc(6, p).drone]); return o; }
  /* A whole piece struck perfectly, with the same strokes, room and drone as the game. For measuring. */
  function perform(e, id, S, t0, bells) {
    S.notes.forEach(q => { const k = RT.stroke(id, q); e.toll(t0 + q.at, q.bell, k.gain, k.pan, k.strength); });
    for (let p = 0; p < S.pulls; p++) e.send.gain.setTargetAtTime(RT.arc(id, p).room, t0 + p * 13 * RT.BLOW, 1.2);
    if (id === 6) e.drone(t0, [6, 5, 4, 3, 2, 1].map(n => RT.freq(bells[n - 1], 2)), dronePoints(t0, 0));
  }
  RT.perform = perform; RT.dronePoints = dronePoints;
  RT.Engine = Engine; RT.renderStrike = renderStrike; RT.ringTime = ringTime; RT.rng = rng;
})(typeof globalThis !== 'undefined' ? globalThis : window);
