/* Ring True: the picture. Everything is a ring: warped copper when wrong, plain pale gold when true. */
(function (G) {
  'use strict';
  const RT = G.RT = G.RT || {};
  const TAU = Math.PI * 2, PI = Math.PI;
  const COPPER = [168, 78, 30], MID = [204, 134, 84], GOLD = [248, 230, 180], GREEN = [88, 148, 136], INK = [13, 12, 10];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const css = (c, a, k) => `rgba(${Math.round(Math.min(255, c[0] * (k || 1)))},${Math.round(Math.min(255, c[1] * (k || 1)))},${Math.round(Math.min(255, c[2] * (k || 1)))},${a === undefined ? 1 : a})`;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const FONT = 'Baskerville, "Baskerville Old Face", "Libre Baskerville", "Palatino Linotype", Palatino, Georgia, serif';

  /* e: -1 (cut far too low) .. 0 (true) .. 1 (far too high) */
  function tone(e) {
    const x = clamp(Math.abs(e), 0, 1);
    if (e < 0) return mix(GOLD, GREEN, Math.min(1, Math.pow(x, 0.6) * 1.15));
    const t = Math.pow(x, 0.55);
    return t < 0.5 ? mix(GOLD, MID, t * 2) : mix(MID, COPPER, t * 2 - 1);
  }

  /* Fixed lumpy outlines, one per ring. Same family as the shapes a mis-cast ring would take. */
  const N = 256, LUMP = [];
  for (let i = 0; i < 20; i++) {
    const r = RT.rng(i * 71 + 5), t = new Float32Array(N + 1), hs = [2, 3, 4, 5, 7, 9, 11].map(h => [h, (0.5 + r()) / Math.pow(h, 0.42), r() * TAU]);
    let m = 0; for (let k = 0; k <= N; k++) { let s = 0; for (const [h, a, p] of hs) s += a * Math.cos(h * k / N * TAU + p); t[k] = s; m = Math.max(m, Math.abs(s)); }
    for (let k = 0; k <= N; k++) t[k] /= m;
    LUMP.push(t);
  }
  const lump = (i, th) => { let x = (th / TAU) % 1; if (x < 0) x += 1; x *= N; const k = x | 0, f = x - k, t = LUMP[i % 20]; return t[k] * (1 - f) + t[k + 1] * f; };

  /* A closed band with its own centre line and width at every angle. */
  function band(g, cx, cy, n, rad, wid, k) {
    g.beginPath();
    for (let i = 0; i <= n; i++) { const a = i / n * TAU, r = rad[i] + wid[i] * k; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    for (let i = n; i >= 0; i--) { const a = i / n * TAU, r = rad[i] - wid[i] * k; g[i === n ? 'moveTo' : 'lineTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    g.closePath(); g.fill();
  }
  /* turned metal catches light in two opposite fans */
  function sheen(g, cx, cy, c, alpha, dim) {
    if (!g.createConicGradient) return css(c, alpha, 0.92);
    const q = g.createConicGradient(-0.95, cx, cy), lo = css(c, alpha, dim), hi = css(c, alpha, 1.04);
    q.addColorStop(0, hi); q.addColorStop(0.13, lo); q.addColorStop(0.37, lo); q.addColorStop(0.5, hi); q.addColorStop(0.63, lo); q.addColorStop(0.87, lo); q.addColorStop(1, hi);
    return q;
  }
  const R1 = new Float32Array(400), W1 = new Float32Array(400);

  /* where the five tuned rings sit, and the thin ones that belong to them */
  const RADII = [0.235, 0.415, 0.585, 0.755, 0.93];
  const WIDTH = [0.044, 0.030, 0.040, 0.038, 0.034];
  const THIN = [[1, -0.055], [1, 0.05], [4, -0.055], [4, -0.085], [3, 0.05], [0, 0.055], [2, 0.055], [4, 0.047], [0, 0.09]];

  let ground = null;
  function face(g, d) {
    const key = [d.cx, d.cy, d.R, g.canvas.width].join();
    if (!ground || ground.key !== key) {
      const c = document.createElement('canvas'), dpr = g.canvas.width / g.canvas.clientWidth || 1, S = Math.ceil(d.R * 2.16);
      c.width = c.height = Math.ceil(S * dpr); const q = c.getContext('2d'); q.scale(dpr, dpr); const m = S / 2;
      const f = q.createRadialGradient(m, m, d.R * 0.05, m, m, d.R * 1.04);
      f.addColorStop(0, '#060504'); f.addColorStop(0.55, '#15110d'); f.addColorStop(0.97, '#1e1812'); f.addColorStop(1, '#0d0c0a');
      q.fillStyle = f; q.beginPath(); q.arc(m, m, d.R * 1.04, 0, TAU); q.fill();
      if (q.createConicGradient) {
        const s = q.createConicGradient(-0.95, m, m);
        [[0, 0.15], [0.1, 0.02], [0.4, 0.01], [0.5, 0.11], [0.6, 0.01], [0.9, 0.02], [1, 0.15]].forEach(([p, a]) => s.addColorStop(p, `rgba(214,160,110,${a})`));
        q.fillStyle = s; q.beginPath(); q.arc(m, m, d.R * 1.04, 0, TAU); q.fill();
      }
      const r = RT.rng(9);
      for (let x = d.R * 0.1; x < d.R * 1.03; x += Math.max(1.6, d.R * 0.0075)) { q.strokeStyle = `rgba(${r() < 0.5 ? '0,0,0' : '230,180,130'},${0.03 + r() * 0.07})`; q.lineWidth = 0.8; q.beginPath(); q.arc(m, m, x, 0, TAU); q.stroke(); }
      ground = { key, c, S };
    }
    g.drawImage(ground.c, d.cx - ground.S / 2, d.cy - ground.S / 2, ground.S, ground.S);
  }

  /* one ring of the bell. e signed error 0..1, breath 0..1 the throb now, alive 0..1 loudness */
  function ring(g, d, r, w, e, o) {
    const n = o.fine ? 220 : 150, A = d.R * 0.05 * Math.pow(Math.min(1, Math.abs(e)), 0.75) * (o.gain || 1);
    const sway = A * (0.62 + 0.62 * (o.breath * 2 - 1) * o.alive), fat = 1 + 0.5 * (o.breath - 0.5) * o.alive * Math.min(1, Math.abs(e) * 6);
    for (let i = 0; i <= n; i++) {
      const a = i / n * TAU, l = lump(o.seed, a - o.rot);
      R1[i] = d.R * r + sway * l + (o.ripple ? o.ripple(a, r) : 0);
      W1[i] = Math.max(0.5, d.R * w * 0.5 * fat * (1 + 0.22 * Math.min(1, Math.abs(e)) * lump(o.seed + 3, a * 1 - o.rot)));
    }
    const c = tone(e), al = o.alpha === undefined ? 1 : o.alpha;
    g.fillStyle = sheen(g, d.cx, d.cy, c, al * 0.9, 0.5); band(g, d.cx, d.cy, n, R1, W1, 1);
    if (w > 0.012) { g.fillStyle = sheen(g, d.cx, d.cy, c, al, 0.8); band(g, d.cx, d.cy, n, R1, W1, 0.55); }
  }

  const err = hz => { const a = Math.abs(hz); return a < 0.12 ? 0 : Math.sign(hz) * Math.min(1, (a - 0.12) / 6.5); };

  /* The bell on the lathe, seen down its mouth. */
  function bench(g, d, s) {
    const b = s.bell, old = b.n === 6;
    if (!s.dark) face(g, d); else { g.fillStyle = 'rgba(8,7,6,1)'; g.beginPath(); g.arc(d.cx, d.cy, d.R * 1.04, 0, TAU); g.fill(); }
    const lit = s.dark ? Math.pow(s.level, 0.7) : 1, oldE = old ? b.split / RT.THROB : 0;
    const ripple = s.flash > 0 ? (a, r) => d.R * 0.012 * s.flash * Math.sin((r - (1 - s.flash) * 1.3) * 34) * Math.exp(-Math.pow((r - (1 - s.flash) * 1.3) * 5, 2)) : null;
    if (s.seam !== null && s.seam !== undefined) seam(g, d, s.seam, s.inSeam, s.reduced);
    THIN.forEach(([k, dr], j) => {
      const e = old ? oldE * 0.9 : err(RT.beat(b, k) * 0.8 + b.up[j] / 40), open = old || s.open.includes(k);
      ring(g, d, RADII[k] + dr, j > 5 ? 0.0055 : 0.008, e, { seed: j + 6, rot: s.rot, breath: old || k === s.sel ? s.throb : 0.5, alive: old || k === s.sel ? s.level : 0, alpha: lit * (open ? 0.85 : 0.35), ripple });
    });
    for (let k = 0; k < 5; k++) {
      const e = old ? oldE : err(RT.beat(b, k)), on = old || k === s.sel, open = old || s.open.includes(k);
      const seen = s.dark ? (on ? lit : lit * 0.35) : open ? (on ? 1 : 0.72) : 0.3;
      if (!old && open && !s.dark) { g.strokeStyle = css(GOLD, on ? 0.6 : 0.16); g.lineWidth = 1; g.beginPath(); g.arc(d.cx, d.cy, d.R * RADII[k], 0, TAU); g.stroke(); }
      ring(g, d, RADII[k], WIDTH[k] * (on && !old ? 1.12 : 1), e, { seed: k, rot: s.rot, breath: on ? s.throb : 0.5, alive: on ? s.level : 0, alpha: seen, fine: on, ripple });
      if (on && !old && s.dark) { g.strokeStyle = css(GOLD, 0.22 + 0.3 * lit); g.setLineDash([2, 7]); g.lineWidth = 1; g.beginPath(); g.arc(d.cx, d.cy, d.R * RADII[k], 0, TAU); g.stroke(); g.setLineDash([]); }
      if (on && !old && s.mark) { /* which ring has the ear: two small ticks either side */
        g.strokeStyle = css(GOLD, 0.75); g.lineWidth = 1.5;
        for (const a of [PI, 0]) { const x = Math.cos(a), r0 = d.R * (RADII[k] + 0.034), r1 = r0 + d.R * 0.028; g.beginPath(); g.moveTo(d.cx + x * r0, d.cy); g.lineTo(d.cx + x * r1, d.cy); g.stroke(); }
      }
    }
    if (s.tool !== null) tool(g, d, s.tool, old ? RADII[3] : RADII[s.sel], s.cutting, s.shake || 0);
  }

  function seam(g, d, a, hot, still) {
    g.save(); g.translate(d.cx, d.cy); g.rotate(a);
    g.fillStyle = hot ? 'rgba(255,190,140,0.20)' : 'rgba(150,170,175,0.07)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, d.R * 1.03, -0.2, 0.2); g.closePath(); g.fill();
    const r = RT.rng(4); g.lineWidth = 1.3;
    for (let q = 0; q < 3; q++) {
      g.strokeStyle = `rgba(190,205,205,${0.5 - q * 0.12})`; g.beginPath(); g.moveTo(d.R * 0.09, 0);
      for (let x = 0.12; x <= 1.03; x += 0.035) g.lineTo(d.R * x, (r() - 0.5) * d.R * 0.12 * (0.3 + x) + (q - 1) * d.R * 0.05 * x); g.stroke();
    }
    g.restore();
  }

  /* the boring bar, reaching out from the middle */
  function tool(g, d, a, r, cutting, shake) {
    g.save(); g.translate(d.cx, d.cy); g.rotate(a + shake * 0.01);
    const x = d.R * r + shake * 1.5, w = Math.max(3, d.R * 0.016);
    const f = g.createLinearGradient(0, -w, 0, w); f.addColorStop(0, '#5b5650'); f.addColorStop(0.35, '#a49c90'); f.addColorStop(1, '#23201d');
    g.fillStyle = f; g.beginPath(); g.moveTo(0, -w); g.lineTo(x - w * 3.4, -w); g.lineTo(x, -w * 0.25); g.lineTo(x, w * 0.25); g.lineTo(x - w * 3.4, w); g.lineTo(0, w); g.closePath(); g.fill();
    g.fillStyle = '#2b2723'; g.beginPath(); g.arc(0, 0, w * 2.6, 0, TAU); g.fill(); g.strokeStyle = '#7a7268'; g.lineWidth = 1; g.stroke();
    if (cutting) { const q = g.createRadialGradient(x, 0, 0, x, 0, d.R * 0.07); q.addColorStop(0, 'rgba(255,226,170,.95)'); q.addColorStop(0.25, 'rgba(255,170,90,.45)'); q.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, 0, d.R * 0.07, 0, TAU); g.fill(); }
    g.restore();
  }

  /* curls of bronze coming off the tool */
  class Swarf {
    constructor() { this.p = []; }
    add(x, y, a, n, S) { for (let i = 0; i < n && this.p.length < 130; i++) { const v = (0.35 + Math.random() * 0.8) * S, b = a + PI / 2 + (Math.random() - 0.5) * 1.1; this.p.push({ x, y, vx: Math.cos(b) * v, vy: Math.sin(b) * v - 0.2 * S, r: (0.006 + Math.random() * 0.014) * S, a: Math.random() * TAU, w: (Math.random() - 0.5) * 9, l: 0, m: 0.7 + Math.random() * 0.8, c: Math.random(), t: 2.5 + Math.random() * 3.5 }); } }
    step(dt, S) { for (const p of this.p) { p.l += dt; p.vy += 1.5 * S * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.w * dt; } this.p = this.p.filter(p => p.l < p.m); }
    draw(g) { g.lineCap = 'round'; for (const p of this.p) { const f = 1 - p.l / p.m; g.strokeStyle = css(mix(MID, GOLD, p.c), f); g.lineWidth = Math.max(0.8, p.r * 0.3); g.beginPath(); g.arc(p.x, p.y, p.r, p.a, p.a + p.t); g.stroke(); } g.lineCap = 'butt'; }
  }

  /* The ringing clock. One turn is one whole pull: twelve blows, and a breath at the top. */
  const slotAngle = s => -PI / 2 + (s + 1) * TAU / 13;
  const ease = x => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);

  function pullRing(g, d, r, w, pull, s, dim) {
    const n = 208, notes = s.byPull[pull]; if (!notes) return;
    const per = n / 13;
    /* value at each slot: roughness and colour of the bell that struck, displacement from my own error */
    const e = new Float32Array(13), off = new Float32Array(13), gone = new Float32Array(13);
    for (const q of notes) {
      const t = s.tune[q.bell]; e[q.slot] = t;
      if (q.hand >= 0 && q.done) { if (q.err === null) gone[q.slot] = 1; else { off[q.slot] = clamp(-q.err / 0.17, -1, 1); if (Math.abs(q.err) > 0.045) e[q.slot] = Math.max(t, Math.min(1, Math.abs(q.err) / 0.15)); } }
    }
    for (let i = 0; i <= n; i++) {
      const a = i / n * TAU - PI / 2, x = i / per - 1; let ee = 0, oo = 0, gg = 0, ws = 0;
      for (let k = Math.floor(x) - 1; k <= Math.floor(x) + 2; k++) { const kk = ((k % 13) + 13) % 13, q = Math.exp(-Math.pow((x - k) * 1.5, 2)); ee += e[kk] * q; oo += off[kk] * q; gg += gone[kk] * q; ws += q; }
      ee /= ws; oo /= ws; gg /= ws;
      const j = Math.round((i / n + 0.75) % 1 * n) % n; /* band() starts at angle 0 */
      R1[j] = d.R * r + d.R * 0.045 * oo * (s.scale || 1) + d.R * 0.02 * ee * lump(pull + 2, a * 1) * (s.scale || 1) + (s.pluck ? s.pluck(a, r) : 0);
      W1[j] = Math.max(0.4, d.R * w * 0.5 * (1 - 0.92 * Math.min(1, gg * 1.25)) * (1 + 0.35 * ee));
      if (j === 0) { R1[n] = R1[0]; W1[n] = W1[0]; }
    }
    let f = css(GOLD, dim);
    if (g.createConicGradient) { f = g.createConicGradient(-PI / 2, d.cx, d.cy); for (let k = 0; k <= 26; k++) { const x = k / 2 - 1, a = Math.floor(x), t = x - a, v = q => e[((q % 13) + 13) % 13]; f.addColorStop(k / 26, css(tone(v(a) * (1 - t) + v(a + 1) * t), dim)); } }
    g.fillStyle = f; band(g, d.cx, d.cy, n, R1, W1, 1);
  }

  function ringing(g, d, s) {
    /* s: t (seconds from first blow), pulls, byPull, tune[bell] 0..1, breath, hands, pluck, words */
    const turn = 13 * RT.BLOW, now = clamp(Math.floor((s.t + RT.BLOW * 0.5) / turn), 0, s.pulls), into = s.t - now * turn;
    const slide = Math.min(s.pulls, now + ease((into - 11.55 * RT.BLOW) / (0.9 * RT.BLOW)));
    const step = Math.min(0.062, 0.5 / Math.max(1, s.pulls - 1));
    const at = i => { const x = i - slide; return x >= 0 ? 0.86 + 0.14 * Math.min(1.6, x) : x > -1 ? 0.86 + 0.13 * x : 0.73 + (x + 1) * step; };
    const w = 0.012 * (1 + 0.55 * s.breath);
    for (let i = 0; i < s.pulls; i++) {
      const x = i - slide; if (x > 1.05) break;
      const dim = x > 0.02 ? 0.3 * (1.2 - x) : x > -1 ? 0.95 : 0.8;
      pullRing(g, d, at(i), x > -0.5 ? w * 0.8 : Math.min(w * 1.1, step * 0.72), i, s, dim);
    }
    /* marks for this pull and, faintly, the next */
    for (let i = Math.max(0, now); i <= Math.min(s.pulls - 1, now + 1); i++) {
      const x = i - slide, near = x < 0.02 ? 1 : clamp(1 - x, 0, 1), r = d.R * at(i);
      if (x < -0.98) continue;
      for (const q of s.byPull[i]) {
        const a = slotAngle(q.slot), px = d.cx + Math.cos(a) * r, py = d.cy + Math.sin(a) * r, mine = q.hand >= 0;
        const big = mine ? d.R * (0.052 + 0.012 * near) : d.R * 0.017;
        const age = s.t - q.at, hitT = q.err === null ? age : age - q.err;
        if (!mine) { g.fillStyle = css(tone(s.tune[q.bell]), age > 0 ? 0.95 : 0.35 + 0.35 * near); g.beginPath(); g.arc(px, py, big * (age > 0 && age < 0.3 ? 1 + 1.3 * (1 - age / 0.3) : 1), 0, TAU); g.fill(); continue; }
        const left = q.hand === 0, col = left ? MID : GOLD, al = 0.26 + 0.74 * near;
        if (!q.done) {
          /* closing circle: when it meets the mark, pull */
          const lead = q.at - s.t; if (lead < 0.72 && lead > -0.05 && near > 0.5) { g.strokeStyle = css(col, 0.75 * (1 - Math.max(0, lead) / 0.72)); g.lineWidth = 1.5; g.beginPath(); g.arc(px, py, big * (1 + 2.1 * Math.max(0, lead) / 0.72), 0, TAU); g.stroke(); }
          g.fillStyle = left ? css(col, al) : css(INK, 1); g.beginPath(); g.arc(px, py, big, 0, TAU); g.fill();
          if (!left) { g.strokeStyle = css(col, al); g.lineWidth = Math.max(2, d.R * 0.011); g.beginPath(); g.arc(px, py, big - g.lineWidth / 2, 0, TAU); g.stroke(); }
          g.fillStyle = left ? css(INK) : css(col, al); g.font = `${Math.round(big * 1.35)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(q.bell, px, py + big * 0.06);
        } else if (q.err === null) {
          g.strokeStyle = css(GREEN, 0.7); g.lineWidth = 1.2; g.setLineDash([3, 3]); g.beginPath(); g.arc(px, py, big * 0.8, 0, TAU); g.stroke(); g.setLineDash([]);
        } else {
          const aa = a + q.err / RT.BLOW * TAU / 13, v = RT.verdict(q.err), hx = d.cx + Math.cos(aa) * r, hy = d.cy + Math.sin(aa) * r, k = clamp(1 - hitT / 0.5, 0, 1);
          g.strokeStyle = css(GOLD, 0.35); g.lineWidth = 1; g.beginPath(); g.arc(px, py, big * 0.7, 0, TAU); g.stroke();
          g.fillStyle = css(v === 'true' ? GOLD : v === 'near' ? MID : COPPER); g.beginPath(); g.arc(hx, hy, big * (0.5 + 0.5 * k), 0, TAU); g.fill();
          if (k > 0) { g.strokeStyle = css(v === 'true' ? GOLD : MID, k * 0.8); g.lineWidth = v === 'true' ? 2 : 1; g.beginPath(); g.arc(hx, hy, big * (1 + 3.2 * (1 - k)), 0, TAU); g.stroke(); }
        }
      }
    }
    /* the hand */
    if (s.t < s.pulls * turn) {
      const a = -PI / 2 + (into / RT.BLOW + 1) * TAU / 13, r1 = d.R * 0.985, r0 = d.R * 0.155;
      const q = g.createLinearGradient(d.cx + Math.cos(a) * r0, d.cy + Math.sin(a) * r0, d.cx + Math.cos(a) * r1, d.cy + Math.sin(a) * r1);
      q.addColorStop(0, css(GOLD, 0.05)); q.addColorStop(0.6, css(GOLD, 0.35)); q.addColorStop(1, css(GOLD, 0.95));
      g.strokeStyle = q; g.lineWidth = Math.max(1.6, d.R * 0.007); g.beginPath(); g.moveTo(d.cx + Math.cos(a) * r0, d.cy + Math.sin(a) * r0); g.lineTo(d.cx + Math.cos(a) * r1, d.cy + Math.sin(a) * r1); g.stroke();
    }
    /* the bell that has just sounded, as it was tuned */
    if (s.mid) {
      const rc = d.R * (0.70 - (s.pulls - 1) * step - 0.03), q = { cx: d.cx, cy: d.cy, R: Math.max(d.R * 0.16, Math.min(d.R * 0.42, rc)) }, b = s.mid.bell, al = (0.3 + 0.7 * s.mid.level) * (1 - 0.88 * (s.word ? s.word.k : 0));
      for (let k = 0; k < 5; k++) ring(g, q, RADII[k] * (1 + 0.035 * s.mid.level), 0.05, b.n === 6 ? 0.55 * b.split / RT.THROB : err(RT.beat(b, k)), { seed: k, rot: b.n, breath: b.n === 6 ? s.breath : 0.5, alive: b.n === 6 ? 1 : 0, alpha: al });
    }
    if (s.word && s.word.k > 0) { g.fillStyle = css(s.word.c === 'true' ? GOLD : MID, s.word.k); g.font = `italic ${Math.round(Math.max(15, d.R * 0.075))}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.word.t, d.cx, d.cy); }
  }

  /* The title: the whole game in one image. Wrong on the left, true on the right. */
  function cover(g, d, t, calm) {
    const n = 230, rs = [0.17, 0.355, 0.47, 0.53, 0.575, 0.62, 0.655, 0.71, 0.755, 0.8, 0.85, 0.885, 0.93, 0.97], ws = [0.034, 0.055, 0.022, 0.06, 0.026, 0.03, 0.02, 0.028, 0.03, 0.022, 0.016, 0.014, 0.01, 0.007];
    rs.forEach((r, j) => {
      const beat = calm ? 0 : Math.cos(TAU * t * (0.32 + j * 0.045) + j);
      for (let i = 0; i <= n; i++) {
        const a = i / n * TAU, x = 0.5 - 0.5 * Math.cos(a), bad = ease((x - 0.28) / 0.62);
        R1[i] = d.R * r + d.R * 0.062 * bad * lump(j, a + (calm ? 0 : Math.sin(t * 0.11 + j) * 0.05)) * (0.8 + 0.34 * beat);
        W1[i] = d.R * ws[j] * 0.5 * (1 + bad * 0.25 * lump(j + 5, a));
      }
      const col = k => { let q; if (!g.createConicGradient) return css(GOLD, 1, k); q = g.createConicGradient(0, d.cx, d.cy); for (let i = 0; i <= 16; i++) { const x = 0.5 - 0.5 * Math.cos(i / 16 * TAU), b = ease((x - 0.2) / 0.62); q.addColorStop(i / 16, css(b < 0.5 ? mix(GOLD, MID, b * 2) : mix(MID, COPPER, b * 2 - 1), 1, k)); } return q; };
      g.fillStyle = col(0.72); band(g, d.cx, d.cy, n, R1, W1, 1); g.fillStyle = col(1); band(g, d.cx, d.cy, n, R1, W1, 0.6);
    });
  }

  /* bell in outline, mouth down. s = height */
  function bellPath(g, x, y, s) {
    g.beginPath(); g.moveTo(x - s * 0.55, y + s);
    g.bezierCurveTo(x - s * 0.5, y + s * 0.8, x - s * 0.37, y + s * 0.72, x - s * 0.33, y + s * 0.35);
    g.bezierCurveTo(x - s * 0.31, y + s * 0.1, x - s * 0.26, y, x, y);
    g.bezierCurveTo(x + s * 0.26, y, x + s * 0.31, y + s * 0.1, x + s * 0.33, y + s * 0.35);
    g.bezierCurveTo(x + s * 0.37, y + s * 0.72, x + s * 0.5, y + s * 0.8, x + s * 0.55, y + s);
    g.quadraticCurveTo(x, y + s * 1.06, x - s * 0.55, y + s); g.closePath();
  }

  /* Cold Hythe at night: tower cut open, wall, sea. s.hung[n] = 0..1 roughness or undefined; s.next = bell now on the lathe */
  function village(g, b, t, s) {
    const { x, y, w, h } = b, X = u => x + u * w, Y = v => y + v * h, line = (c, a, lw) => { g.strokeStyle = css(c, a); g.lineWidth = lw; };
    const calm = s.reduced; g.save(); g.lineJoin = 'round';
    const heard = Object.keys(s.hung).filter(n => n < 7), sour = heard.reduce((a, n) => a + s.hung[n], 0) / Math.max(1, heard.length), hub = { cx: X(0.315), cy: Y(0.4), R: Math.max(w, h) * 0.95 };
    for (let i = 0; i < 9; i++) { const z = (i + (calm ? 0 : (t * 0.09) % 1)) / 9; ring(g, hub, (0.2 + z * 0.75) * (1 + 0.012 * (s.breath || 0)), 0.0026, sour, { seed: 4, rot: 0, breath: 0.5, alive: 0, alpha: (0.17 + 0.3 * (s.loud || 0) * (1 + 0.6 * (s.breath || 0))) * Math.sin(z * PI) }); }
    /* sea */
    for (let i = 0; i < 9; i++) { const yy = Y(0.865 + i * 0.016 + i * i * 0.0012); line(MID, 0.42 - i * 0.035, 1); g.beginPath(); for (let u = 0.665; u <= 1.0001; u += 0.01) { const q = yy + Math.sin(u * 46 + i * 1.7 + (calm ? 0 : t * (0.5 + i * 0.06))) * h * 0.0032 * (1 + i * 0.12); g[u === 0.665 ? 'moveTo' : 'lineTo'](X(u), q); } g.stroke(); }
    /* wall */
    const wx = 0.61, wt = 0.785; g.fillStyle = '#17130f'; g.beginPath(); g.moveTo(X(wx), Y(0.9)); g.lineTo(X(wx + 0.012), Y(wt)); g.lineTo(X(wx + 0.036), Y(wt)); g.lineTo(X(wx + 0.066), Y(1)); g.lineTo(X(wx), Y(1)); g.closePath(); g.fill(); line(GOLD, 0.6, 1.2); g.stroke();
    line(MID, 0.35, 1); for (let i = 1; i < 6; i++) { const q = wt + i * 0.034; g.beginPath(); g.moveTo(X(wx + 0.006), Y(q)); g.lineTo(X(wx + 0.036 + i * 0.0049), Y(q)); g.stroke(); }
    /* ground and houses */
    line(MID, 0.55, 1.2); g.beginPath(); g.moveTo(X(0), Y(0.9)); g.lineTo(X(wx), Y(0.9)); g.stroke();
    [[0.012, 0.07, 0.07], [0.09, 0.06, 0.085], [0.527, 0.042, 0.085], [0.57, 0.036, 0.06]].forEach(([hx, hw, hh], i) => {
      g.fillStyle = '#12100d'; g.beginPath(); g.moveTo(X(hx), Y(0.9)); g.lineTo(X(hx), Y(0.9 - hh)); g.lineTo(X(hx + hw / 2), Y(0.9 - hh - 0.045)); g.lineTo(X(hx + hw), Y(0.9 - hh)); g.lineTo(X(hx + hw), Y(0.9)); g.fill(); line(MID, 0.55, 1); g.stroke();
      if ((s.lit || 0) > i) { g.fillStyle = css(GOLD, 0.9); g.fillRect(X(hx + hw * 0.56), Y(0.9 - hh * 0.72), Math.max(3, w * 0.011), Math.max(4, h * 0.02)); }
    });
    /* tower */
    const l = 0.165, r = 0.465, top = 0.2; g.fillStyle = '#0f0d0b'; g.beginPath(); g.rect(X(l), Y(top), (r - l) * w, (0.9 - top) * h); g.fill(); line(GOLD, 0.75, 1.4); g.stroke();
    g.beginPath(); g.moveTo(X(l - 0.012), Y(top)); g.lineTo(X((l + r) / 2), Y(0.06)); g.lineTo(X(r + 0.012), Y(top)); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(X((l + r) / 2), Y(0.06)); g.lineTo(X((l + r) / 2), Y(0.02)); g.stroke();
    line(MID, 0.6, 1); [0.435, 0.7].forEach(v => { g.beginPath(); g.moveTo(X(l), Y(v)); g.lineTo(X(r), Y(v)); g.stroke(); });
    g.beginPath(); g.moveTo(X(0.29), Y(0.9)); g.lineTo(X(0.29), Y(0.83)); g.quadraticCurveTo(X(0.315), Y(0.785), X(0.34), Y(0.83)); g.lineTo(X(0.34), Y(0.9)); g.stroke();
    /* six places */
    const u = Math.min(w * 0.082, h * 0.135), px = [0, 0.215, 0.31, 0.409, 0.215, 0.304, 0.405], py = [0, 0.275, 0.265, 0.255, 0.53, 0.52, 0.49], sz = [0, 0.72, 0.79, 0.87, 0.9, 0.98, 1.24];
    for (let n = 1; n <= 6; n++) {
      const cx = X(px[n]), cy = Y(py[n]), size = u * sz[n], has = s.hung[n] !== undefined, sw = s.swing && s.swing[n] ? s.swing[n] : 0;
      line(MID, 0.6, 1); g.beginPath(); g.moveTo(cx - size * 0.55, cy - size * 0.08); g.lineTo(cx + size * 0.55, cy - size * 0.08); g.stroke();
      g.save(); g.translate(cx, cy - size * 0.08); g.rotate(sw); bellPath(g, 0, size * 0.08, size);
      if (has) { const c = tone(s.hung[n]); const f = g.createLinearGradient(-size * 0.5, 0, size * 0.5, 0); f.addColorStop(0, css(c, 1, 0.45)); f.addColorStop(0.36, css(c, 1, 1)); f.addColorStop(1, css(c, 1, 0.35)); g.fillStyle = f; g.fill(); }
      else { g.setLineDash([3, 4]); line(n === s.next ? GOLD : MID, n === s.next ? 0.95 : 0.5, n === s.next ? 1.5 : 1); g.stroke(); g.setLineDash([]); }
      g.restore();
      if (has && s.rope !== false) { line(MID, 0.28, 0.8); g.beginPath(); g.moveTo(cx + size * 0.55, cy); g.lineTo(cx + size * 0.55, Y(0.78)); g.stroke(); }
    }
    /* Edda, back to the tower */
    if (s.edda) { line(GOLD, 0.9, 1.6); const ex = X(r + 0.004), ey = Y(0.9), q = h * 0.075; g.beginPath(); g.arc(ex + q * 0.24, ey - q * 0.92, q * 0.17, 0, TAU); g.moveTo(ex + q * 0.2, ey - q * 0.74); g.lineTo(ex + q * 0.16, ey - q * 0.28); g.lineTo(ex + q * 0.62, ey - q * 0.28); g.lineTo(ex + q * 0.62, ey); g.moveTo(ex + q * 0.05, ey - q * 0.24); g.lineTo(ex + q * 0.75, ey - q * 0.24); g.stroke(); }
    g.restore();
  }

  Object.assign(RT, { draw: { bench, ringing, cover, village, bellPath, Swarf, RADII, tone, err, css, GOLD, MID, COPPER, GREEN, FONT, slotAngle, pullRing, TAU, clamp, ease } });
})(typeof globalThis !== 'undefined' ? globalThis : window);
