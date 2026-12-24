/* Ring True: the bell, the cutting, the ringing and the marks. Pure functions, no browser needed. */
(function (G) {
  'use strict';
  const RT = G.RT = G.RT || {};

  /* ------------------------------------------------------------ the bell --- */
  /* Five tuned partials, ordered by the height of wall that lowers them most:
     shoulder (middle of the picture) to lip (outside edge). */
  const RINGS = [
    { name: 'prime', where: 'shoulder', ratio: 1 },
    { name: 'quint', where: 'upper waist', ratio: 1.5 },
    { name: 'hum', where: 'waist', ratio: 0.5 },
    { name: 'tierce', where: 'above the lip', ratio: 1.2 },
    { name: 'nominal', where: 'lip', ratio: 2 },
  ];
  const AMP = [0.90, 0.25, 0.45, 0.75, 1.00];
  const DEC = [0.70, 0.40, 1.00, 0.60, 0.50];
  /* Upper partials: whole numbers once the ring they belong to is true. All start sharp. */
  const UP = [
    { ratio: 2.5, raw: 2.62, ring: 1, amp: 0.26, dec: 0.30 },
    { ratio: 3, raw: 3.10, ring: 1, amp: 0.40, dec: 0.22 },
    { ratio: 4, raw: 4.166, ring: 4, amp: 0.45, dec: 0.16 },
    { ratio: 5, raw: 5.32, ring: 4, amp: 0.36, dec: 0.11 },
    { ratio: 6, raw: 6.55, ring: 3, amp: 0.28, dec: 0.08 },
    { ratio: 8, raw: 8.5, ring: 0, amp: 0.20, dec: 0.06 },
    { ratio: 9, raw: 9.69, ring: 2, amp: 0.14, dec: 0.045 },
    { ratio: 10, raw: 10.9, ring: 4, amp: 0.09, dec: 0.035 },
    { ratio: 12, raw: 13.1, ring: 0, amp: 0.05, dec: 0.03 },
  ];
  /* DRAG[h][k]: cents that partial k falls when a cut at height h lowers its own partial by one cent. */
  const DRAG = [
    [1, 0.10, 0.06, 0.02, 0.02],
    [0.08, 1, 0.10, 0.05, 0.03],
    [0.05, 0.10, 1, 0.08, 0.03],
    [0.02, 0.04, 0.08, 1, 0.06],
    [0.01, 0.03, 0.05, 0.30, 1],
  ];
  const TENOR = 247;               // Hz, the old bell's strike note
  const JUST = [5 / 3, 3 / 2, 4 / 3, 5 / 4, 9 / 8, 1];
  const BLOW = 0.36;               // seconds between bells
  const THROB = 1 / BLOW;          // Hz, the tenor's own warble

  /* cut: cents of cutting each ring needs (order as RINGS). flat: cents a ring was cast below its note. */
  const BELLS = [
    { n: 1, open: [4], cut: [0, 0, 0, 0, 15] },
    { n: 2, open: [4, 3], cut: [0, 0, 0, 17, 14] },
    { n: 3, open: [4, 2, 0], cut: [0, 0, 36, 0, 14], flat: [12, 0, 0, 0, 0] },
    { n: 4, open: [3, 1, 2], cut: [0, 17, 42, 20, 0], dark: true },
    { n: 5, open: [4, 3, 2, 1, 0], cut: [22, 15, 36, 18, 13], seam: true },
    { n: 6, open: [0], cut: [0, 0, 0, 0, 0], old: true },
  ];

  function pour(n) {
    const B = BELLS[n - 1];
    const off = [0, 0, 0, 0, 0];
    for (let h = 0; h < 5; h++) for (let k = 0; k < 5; k++) off[k] += B.cut[h] * DRAG[h][k];
    if (B.flat) for (let k = 0; k < 5; k++) if (B.flat[k]) off[k] = -B.flat[k];
    const up = UP.map(u => {
      const raw = 1200 * Math.log2(u.raw / u.ratio);
      return B.old ? raw * 0.8 : off[u.ring] < 0 ? off[u.ring] : raw * Math.min(1, Math.abs(off[u.ring]) / 12);
    });
    return { n, strike: TENOR * JUST[n - 1], shift: 0, off, up, start: off.slice(),
      split: B.old ? THROB : 0, cuts: 0, taken: [0, 0, 0, 0, 0] };
  }

  const target = (b, k) => b.strike * RINGS[k].ratio * Math.pow(2, b.shift / 1200);
  const freq = (b, k) => target(b, k) * Math.pow(2, b.off[k] / 1200);
  /* Throb in Hz against the guide. Positive: still too high. Negative: cut too far. */
  const beat = (b, k) => freq(b, k) - target(b, k);

  /* All 14 partials as {f, a, d}; same list feeds the ear, the tests and the picture. */
  function partials(b) {
    const out = [];
    for (let k = 0; k < 5; k++) out.push({ f: freq(b, k), a: AMP[k], d: DEC[k] });
    const base = b.strike * Math.pow(2, b.shift / 1200);
    UP.forEach((u, j) => out.push({ f: base * u.ratio * Math.pow(2, b.up[j] / 1200), a: u.amp, d: u.dec }));
    return out;
  }

  /* A hung bell has no guide note beside it. What it does have is the unevenness left in the wall:
     an untrue ring sounds as a pair, its own note and the note it should have had, so the throb left on the
     lathe is the throb heard in the tower, at the same rate. The upper partials of that ring split in the same
     proportion, which up there is a roughness. A true ring is round and sounds as one. (A simplification: a real
     bell's pairs come from its lopsidedness, not from its tuning.) */
  function hungPartials(b) {
    const old = BELLS[b.n - 1].old;
    return partials(b).map((p, j) => {
      if (old) return Object.assign(p, j < 5 && b.split > 0.02 ? { f: p.f + b.split / 2, twin: p.f - b.split / 2, share: 0.44 } : { share: 0 });
      const k = j < 5 ? j : UP[j - 5].ring;
      /* in the open tower the upper partials carry further than they do on the bench, clean or not */
      if (j >= 5) { p.a *= 1.45; p.d *= 1.9; }
      return Object.assign(p, { twin: p.f * Math.pow(2, -b.off[k] / 1200), share: 0.48 * Math.min(1, Math.max(0, Math.abs(beat(b, k)) - 0.1) / 1.3) });
    });
  }
  /* how a bell is rendered once it hangs */
  const HUNG = n => ({ damp: n === 6 ? 0.95 : 1.1, max: 7, vel: 0.8 });

  /* Feather light for the first quarter second, then heavier the longer it is held (Hz of throb per second). */
  function cutSpeed(held) {
    const x = Math.min(1, Math.max(0, (held - 0.25) / 1.9));
    return 0.55 + 2.55 * x * x * (3 - 2 * x);
  }

  /* Take metal off at ring h. Everything only ever goes down. */
  function shave(b, h, hz) {
    if (!(hz > 0)) return;
    if (BELLS[b.n - 1].old) {
      const was = b.split;
      b.split = Math.max(0, b.split - hz * 0.5);
      const r = was > 0 ? b.split / was : 1;
      for (let j = 0; j < b.up.length; j++) b.up[j] *= r;
      b.taken[h] += was - b.split;
      return;
    }
    const own = 1200 * Math.log2(1 + hz / freq(b, h));
    b.taken[h] += own;
    for (let k = 0; k < 5; k++) {
      const x = own * DRAG[h][k], o = b.off[k];
      UP.forEach((u, j) => {
        if (u.ring !== k) return;
        const pull = o > 0.3 ? Math.max(1, b.up[j] / o) : 1;
        b.up[j] -= x * pull;
      });
      b.off[k] = o - x;
    }
  }

  /* Meet the flattest ring: the guide notes come down, the bell itself is untouched. */
  function bringDown(b) {
    const m = Math.min(0, ...b.off);
    b.shift += m;
    for (let k = 0; k < 5; k++) b.off[k] -= m;
    for (let j = 0; j < b.up.length; j++) b.up[j] -= m;
    return m;
  }

  const STILL = 0.45, CLOSE = 1.2;   // Hz
  function ringState(b, k) {
    const x = Math.abs(beat(b, k));
    return x <= STILL ? 'still' : x <= CLOSE ? 'close' : 'out';
  }
  const flattest = b => Math.min(...[0, 1, 2, 3, 4].map(k => beat(b, k)));

  /* 0 to 100. Being out with itself costs most; sitting low among the others costs a little. */
  function bellMark(b) {
    if (BELLS[b.n - 1].old) return 100;
    let s = 0;
    for (let k = 0; k < 5; k++) s += Math.min(1, Math.max(0, Math.abs(beat(b, k)) - STILL) / 5);
    const cast = BELLS[b.n - 1].flat ? 18 : 0;   // the third was poured flat; that is not your doing
    const low = Math.max(0, -b.shift - cast) * 0.4;
    return Math.round(Math.max(0, 100 - s * 45 - Math.min(20, low)));
  }
  const centsOut = b => b.off.reduce((a, x) => a + Math.abs(x), 0) / 5;

  /* ----------------------------------------------------------- the ringing --- */
  /* Plain hunt on n bells: rounds, 2n-1 changes, rounds again. */
  function plainHunt(n) {
    let r = Array.from({ length: n }, (_, i) => i + 1);
    const rows = [r];
    for (let c = 0; c < 2 * n; c++) {
      r = r.slice();
      for (let i = c % 2; i + 1 < n; i += 2) { const t = r[i]; r[i] = r[i + 1]; r[i + 1] = t; }
      rows.push(r);
    }
    return rows;
  }
  const pad = r => { const x = r.slice(); while (x.length < 5) x.push(0); x.push(6); return x; };

  function piece(id) {
    const rows = [], mine = [];
    const add = (list, hands) => list.forEach(r => { rows.push(pad(r)); mine.push(hands); });
    const round = n => plainHunt(n)[0];
    if (id === 1) add(Array(4).fill([1]), [1]);
    if (id === 2) { add(Array(4).fill([1, 2]), [1, 2]); add(Array(4).fill([2, 1]), [1, 2]); add(Array(2).fill([1, 2]), [1, 2]); }
    if (id === 3) { add([round(3), round(3)], [2, 3]); add(plainHunt(3).slice(1), [2, 3]); add([round(3), round(3)], [2, 3]); }
    if (id === 4) { add([round(4), round(4)], [1, 4]); add(plainHunt(4).slice(1), [1, 4]); }
    if (id === 6) {
      [[1, 2], [3, 4], [[3, 5], 6]].forEach(h => { add([round(5), round(5)], h); add(plainHunt(5).slice(1), h); });
      add(Array(4).fill(round(5)), [[1, 3, 5], [2, 4, 6]]);   // rounds, every blow the player's
      rows.push([0, 0, 0, 0, 0, 6]); mine.push([[], 6]);       // and the tenor alone, in its own place
    }
    return { rows, mine, pulls: Math.ceil(rows.length / 2) };
  }

  /* Two rows make a whole pull: twelve blows and one blow of silence before the next. */
  const blowAt = (row, place) => Math.floor(row / 2) * 13 + (row % 2) * 6 + place;

  function score(id) {
    const p = piece(id), notes = [];
    p.rows.forEach((r, i) => r.forEach((bell, place) => {
      if (!bell) return;
      const hand = p.mine[i].findIndex(h => [].concat(h).includes(bell));
      notes.push({ bell, row: i, place, pull: i >> 1, slot: (i % 2) * 6 + place, at: blowAt(i, place) * BLOW, hand, err: null, done: false });
    }));
    return { notes, pulls: p.pulls, hands: p.mine[0].length, length: p.pulls * 13 * BLOW };
  }

  /* How the ringing grows. strength 0..1 is how hard the bells are struck; room how far the tower opens; drone the hums under it. */
  function arc(id, pull) {
    if (id !== 6) { const n = piece(id).pulls; return { strength: 0.78 + 0.14 * pull / Math.max(1, n - 1), room: 0.2, drone: 0 }; }
    const x = Math.min(1, pull / 18), e = x * x * (3 - 2 * x);
    return { strength: pull >= 20 ? 0.95 : 0.5 + 0.18 * x + 0.32 * e, room: 0.07 + 0.35 * e, drone: pull < 5 || pull >= 20 ? 0 : 0.105 * Math.pow((pull - 5) / 14, 1.3) };
  }
  /* one blow: gain and strength. The tenor gathers weight, and your own bells sit a little forward. */
  function stroke(id, q) {
    const s = arc(id, q.pull).strength, grow = id === 6 ? Math.min(1, q.pull / 12) : 0;
    return { gain: 0.84 * Math.pow(s, 1.75) * (q.hand >= 0 ? 1 : 0.84) * (q.bell === 6 ? 1.04 + 0.2 * grow : 1), strength: s, pan: (3.5 - q.bell) * 0.14 };
  }

  const REACH = 0.17;    // seconds: beyond this a pull belongs to no blow. Just under half a blow.
  /* Which of my blows does a pull at time t (from the first blow) belong to? */
  function match(notes, hand, t) {
    let best = null, d = REACH;
    for (const n of notes) {
      if (n.hand < 0 || n.done || (hand >= 0 && n.hand !== hand)) continue;
      const e = Math.abs(t - n.at);
      if (e <= d) { d = e; best = n; }
    }
    return best;
  }
  const verdict = e => { const a = Math.abs(e); return a <= 0.045 ? 'true' : a <= 0.095 ? 'near' : 'wide'; };
  /* One pull: full marks inside 20 ms, falling to a fifth at the edge. */
  const pullMark = e => e === null ? 0 : 1 - 0.8 * Math.min(1, Math.max(0, Math.abs(e) - 0.02) / (REACH - 0.02));

  function strikingMark(notes, extra) {
    const m = notes.filter(n => n.hand >= 0);
    if (!m.length) return { mark: 0, ms: 0, missed: 0, total: 0, hit: 0 };
    const hit = m.filter(n => n.err !== null);
    const sum = m.reduce((a, n) => a + pullMark(n.err), 0);
    const over = Math.max(0, (extra || 0) - 1);
    return {
      mark: Math.round(100 * Math.max(0, sum - over * 0.5) / m.length),
      ms: hit.length ? Math.round(1000 * hit.reduce((a, n) => a + Math.abs(n.err), 0) / hit.length) : 0,
      missed: m.length - hit.length, hit: hit.length, total: m.length, extra: extra || 0,
    };
  }
  /* Steady lateness is the speakers, not the ringer. Only trusted when the pulls agree with each other. */
  function steadyLag(errs) {
    if (errs.length < 4) return 0;
    const s = errs.slice().sort((a, b) => a - b), mid = s[s.length >> 1];
    const spread = s.map(e => Math.abs(e - mid)).sort((a, b) => a - b)[s.length >> 1];
    return errs.length < 6 ? (mid > 0.05 && spread < 0.012 ? mid : 0) : mid > 0.03 && spread < 0.026 ? mid : 0;
  }

  Object.assign(RT, { RINGS, UP, DRAG, BELLS, TENOR, JUST, BLOW, THROB, STILL, CLOSE, REACH, pour, target, freq, beat,
    partials, hungPartials, HUNG, arc, stroke, cutSpeed, shave, bringDown, ringState, flattest, bellMark, centsOut, plainHunt, piece, blowAt, score, match,
    verdict, pullMark, strikingMark, steadyLag });
})(typeof globalThis !== 'undefined' ? globalThis : window);
