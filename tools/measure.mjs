// Measures the last peal: loudness over time, and how much the tuning is heard.
// node tools/measure.mjs [folder with an index.html, default this game]
import path from 'node:path'; import { browser, HOME } from '../tests/lib.mjs'; import http from 'node:http'; import fs from 'node:fs';
const root = path.resolve(process.argv[2] || HOME), srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html' }); r.end(fs.readFileSync(f)); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const b = await browser(), p = await b.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/?sim`);
const r = await p.evaluate(async () => {
  const SR = 48000, S = RT.score(6), len = S.length + 6;
  const bells = kind => [1, 2, 3, 4, 5, 6].map(n => { const b = RT.pour(n); if (kind === 'true' && n < 6) { /* as a careful player leaves it: only cuts, and the third brought down */
    const cut = o => { let g = 0; for (let q = 0; q < 40; q++) for (const k of o) while (RT.beat(b, k) > 0.25 && g++ < 1e5) RT.shave(b, k, Math.min(0.05, RT.beat(b, k) * 0.3)); }; cut([4, 3, 1, 2, 0].filter(k => RT.BELLS[n - 1].open.includes(k))); for (let i = 0; i < 4 && RT.flattest(b) < -RT.STILL; i++) { RT.bringDown(b); cut([4, 3, 1, 2, 0]); } } return b; });
  const render = async kind => { const c = new OfflineAudioContext(2, Math.ceil(len * SR), SR), e = new RT.Engine(c), B = bells(kind);
    if (RT.perform) { B.forEach(x => e.hang(x.n, x, RT.HUNG(x.n))); RT.perform(e, 6, S, 0.3, B); }
    else { B.forEach(x => e.hang(x.n, x, { damp: x.n === 6 ? 0.8 : 0.62, max: 6, vel: 0.8 })); S.notes.forEach(q => e.toll(0.3 + q.at, q.bell, q.hand >= 0 ? 1 : q.bell === 6 ? 0.95 : 0.82, (3.5 - q.bell) * 0.14)); e.drone(0.3 + 117 * RT.BLOW, B.map(x => RT.freq(x, 2)), 0.09, 130 * RT.BLOW); }
    const a = await c.startRendering(); return [a.getChannelData(0), a.getChannelData(1)]; };
  const biquad = (x, b0, b1, b2, a1, a2) => { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  /* ITU-R BS.1770 weighting at 48 kHz */
  const K = x => biquad(biquad(x, 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585), 1, -2, 1, -1.99004745483398, 0.99007225036621);
  const turn = 13 * RT.BLOW, loud = ([l, r]) => { const a = K(l), c = K(r), o = []; for (let t = 0.3; t + turn <= len - 1; t += turn) { let s = 0, n = 0; for (let i = Math.round(t * SR); i < (t + turn) * SR; i++) { s += a[i] * a[i] + c[i] * c[i]; n++; } o.push(-0.691 + 10 * Math.log10(s / n + 1e-12)); } return o; };
  /* An ear, simply: 24 bands from 100 Hz to 6 kHz. In each, the envelope; then how strongly it flutters. Slow 3.6 to 13 Hz is heard as throbbing, 15 to 90 Hz as roughness.
     The strokes themselves come at 2.78 Hz and its multiples in both versions, so the comparison is what counts. */
  const ear = ([l, r], from, to) => { const x = l.subarray(from * SR, to * SR).map((v, i) => (v + r[from * SR + i]) / 2), D = 200, FS = SR / D; let slow = 0, rough = 0, tot = 0; const spec = [];
    for (let q = 0; q < 24; q++) { const f = 100 * Math.pow(60, q / 23), w = 2 * Math.PI * f / SR, Q = 6, al = Math.sin(w) / 2 / Q, a0 = 1 + al; let y = biquad(x, al / a0, 0, -al / a0, -2 * Math.cos(w) / a0, (1 - al) / a0); y = biquad(y, al / a0, 0, -al / a0, -2 * Math.cos(w) / a0, (1 - al) / a0);
      const n = Math.floor(y.length / D), env = new Float32Array(n); let e2 = 0; for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < D; j++) s += Math.abs(y[i * D + j]); env[i] = s / D; e2 += env[i] * env[i]; } spec.push(10 * Math.log10(e2 / n + 1e-14));
      const bp = (lo, hi) => { let z = env; const one = (z, f, hp) => { const w = 2 * Math.PI * f / FS, c = Math.cos(w), al = Math.sin(w) / 1.4142, a0 = 1 + al; return hp ? biquad(z, (1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, -2 * c / a0, (1 - al) / a0) : biquad(z, (1 - c) / 2 / a0, (1 - c) / a0, (1 - c) / 2 / a0, -2 * c / a0, (1 - al) / a0); }; z = one(one(z, lo, true), hi, false); let s = 0; for (let i = 60; i < n; i++) s += z[i] * z[i]; return s; };
      slow += bp(3.6, 13); rough += bp(15, 90); tot += e2; } return { slow: Math.sqrt(slow / tot), rough: Math.sqrt(rough / tot), spec }; };
  /* a single hung bell: depth of the throb in its own notes, 0.25 to 2 s after the blow */
  const depth = n => { const f = kind => { const x = bells(kind)[n - 1], [L] = RT.renderStrike(SR, x, RT.HUNG ? RT.HUNG(n) : { damp: 0.62, max: 6, vel: 0.8 }); return ear([L, L], 0, 2); }; const a = f('poured'), c = f('true'); return [a.slow, c.slow, a.rough, c.rough]; };
  const A = await render('true'), P = await render('poured'), ea = ear(A, 20, 80), ep = ear(P, 20, 80); let pk = 0; for (const z of [A, P]) for (const c of z) for (const v of c) pk = Math.max(pk, Math.abs(v));
  return { loudTrue: loud(A), loudPoured: loud(P), throb: [ea.slow, ep.slow], rough: [ea.rough, ep.rough], spec: Math.sqrt(ea.spec.reduce((s, v, i) => s + (v - ep.spec[i]) ** 2, 0) / 24), bells: [1, 2, 3, 4, 5].map(depth), pk };
});
const f = a => a.map(x => x.toFixed(1)).join(' '), pc = ([t, u]) => `as tuned ${t.toFixed(4)}, as poured ${u.toFixed(4)}, difference ${((u / t - 1) * 100).toFixed(0)}%`;
console.log('loudness of each whole pull, LUFS (tuned):  ' + f(r.loudTrue)); console.log('loudness of each whole pull, LUFS (poured): ' + f(r.loudPoured));
console.log('last peal, throbbing: ' + pc(r.throb)); console.log('last peal, roughness: ' + pc(r.rough)); console.log('last peal, spectrum distance: ' + r.spec.toFixed(2) + ' dB'); r.bells.forEach((x, i) => console.log(`bell ${i + 1} alone: throbbing ${pc([x[1], x[0]])}; roughness ${pc([x[3], x[2]])}`)); console.log('peak ' + (20 * Math.log10(r.pk)).toFixed(1) + ' dBFS');
await b.close(); srv.close();
