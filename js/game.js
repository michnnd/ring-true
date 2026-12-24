/* Ring True: scenes, input, clock. */
(function (G) {
  'use strict';
  const RT = G.RT, S = RT.STORY, D = RT.draw, $ = id => document.getElementById(id);
  const cv = $('c'), g = cv.getContext('2d'), SIM = /[?&]sim\b/.test(location.search), TAU = Math.PI * 2;
  const KEY = 'ring-true-1';
  const TURN = 3.4;                       // seconds for one turn of the lathe
  const STEPS = ['title', 'intro', 't1', 'r1', 'c2', 't2', 'r2', 'c3', 't3', 'r3', 'c4', 't4', 'r4', 'c5', 't5', 'h5', 'c6', 't6', 'r6', 'after', 'end'];

  /* ---------------------------------------------------------------- saved */
  const fresh = () => ({ v: 1, step: 'title', bells: {}, marks: {}, peal: null, returning: false, bench: null, carry: null, best: 0, lag: 0, vol: 0.9, calm: !!(G.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), num: false });
  let sv = fresh();
  try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && x.step === 'c1') x.step = 't1'; if (x && x.v === 1 && STEPS.includes(x.step)) sv = Object.assign(sv, x); } catch (e) { /* private window: play without saving */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(sv)); } catch (e) { /* same */ } };

  /* ---------------------------------------------------------------- clock and sound */
  let vt = 0, ctx = null, eng = null, offs = null;
  const wall = () => SIM ? vt : performance.now() / 1000;
  const lat = () => SIM || !ctx ? 0 : (ctx.outputLatency || ctx.baseLatency || 0) + 0.006;  // the limiter looks ahead 6 ms
  const T = () => SIM ? vt : ctx ? ctx.currentTime : wall();                       // when a sound asked for now would start
  function steer() { if (SIM || !ctx || ctx.state !== 'running') return; const d = ctx.currentTime - wall(); if (offs === null || Math.abs(d - offs) > 0.06) offs = d; else offs += (d - offs) * 0.03; }
  const heardAt = ms => SIM ? vt : (offs === null ? T() : (Math.abs(performance.now() - ms) < 1500 ? ms / 1000 : wall()) + offs) - lat(); // audio-clock time reaching the ear
  const heard = () => SIM ? vt : heardAt(performance.now());

  /* A stand-in that only writes calls down; used for the frame-by-frame video, whose sound is rendered from the same calls. */
  class Notebook { constructor() { this.log = []; this.buffers = {}; this.sel = -1; const me = this; ['tune', 'knock', 'knockOld', 'cutOn', 'press', 'cutOff', 'hush', 'toll', 'still', 'tick', 'drone', 'sea', 'space', 'volume'].forEach(n => { me[n] = (...a) => { me.log.push([n, a]); }; }); }
    hang(n, b, o) { this.log.push(['hang', [n, JSON.parse(JSON.stringify(b)), o, vt]]); this.buffers[n] = 1; } }

  function wake() {
    if (!eng) {
      if (SIM) eng = new Notebook();
      else {
        const AC = G.AudioContext || G.webkitAudioContext;
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older Safari */ }
        ctx = new AC({ latencyHint: 'interactive' }); eng = new RT.Engine(ctx);
        ctx.onstatechange = () => { offs = null; if (ctx.state !== 'running' && live() && !document.hidden) pause(true); };
      }
      eng.volume(T(), sv.vol);
    }
    if (ctx && ctx.state !== 'running') { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); }
  }
  const hungBell = n => sv.bells[n] || (n === 6 ? RT.pour(6) : null);
  function ready(list) { for (const n of list) { const b = hungBell(n); if (b) { const sig = JSON.stringify([b.off, b.shift, b.split]); if (eng.buffers[n] === undefined || ready.sig[n] !== sig) { eng.hang(n, b, RT.HUNG(n)); ready.sig[n] = sig; } } } }
  ready.sig = {};
  /* The same bells as they came from the mould, kept beside the ones you made. */
  const pouredId = n => { const id = 'p' + n; if (eng.buffers[id] === undefined) eng.hang(id, RT.pour(n), RT.HUNG(n)); return id; };
  /* Hear one bell twice, or several rung down the scale twice. Returns the blows, so the picture can follow. */
  function compare(list, poured) {
    if (!poured) ready(list); const ids = list.map(n => poured && n < 6 ? pouredId(n) : n); if (list.includes(6)) ready([6]);
    eng.still(T(), 0.05); eng.space(T(), 0.2); const t = T() + 0.09, blows = [];
    for (let row = 0; row < 2; row++) list.forEach((n, i) => { const at = list.length === 1 ? row * 1.7 : (row * list.length + i) * RT.BLOW; eng.toll(t + at, ids[i], list.length === 1 ? 0.9 : 0.7, (3.5 - n) * 0.12); blows.push({ n, at: t + at, poured }); });
    return blows;
  }
  /* the bell in the middle of the clock: its rings swell at the rate of its worst throb */
  const worst = b => b.n === 6 ? b.split : Math.max(...[0, 1, 2, 3, 4].map(k => Math.abs(RT.beat(b, k))));
  const face1 = (b, age) => { const hz = worst(b); return { bell: b, level: Math.exp(-Math.max(0, age) / 0.55), breath: hz > 0.6 || b.n === 6 ? 0.5 + 0.5 * Math.cos(TAU * hz * Math.max(0, age)) : 0.5, ring: Math.exp(-Math.max(0, age) / 1.3) }; };
  const rough = b => !b ? 0 : b.n === 6 ? 0.3 * b.split / RT.THROB : Math.min(1, [0, 1, 2, 3, 4].reduce((a, k) => a + Math.max(0, Math.abs(RT.beat(b, k)) - RT.STILL * 0.6), 0) / 7);

  /* ---------------------------------------------------------------- layout and words */
  let step = 'title', W = 0, H = 0, wide = false, dpr = 1, disc = { cx: 0, cy: 0, R: 1 }, cap = 2;
  function size() {
    W = G.innerWidth; H = G.innerHeight; wide = W > H * 1.08; dpr = Math.min(cap, G.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    document.body.classList.toggle('wide', wide);
    const R = wide ? Math.min(W * 0.285, H * 0.445) : Math.min(W * 0.455, H * 0.30);
    disc = { cx: wide ? Math.max(W * 0.655, W - R * 1.16) : W / 2, cy: wide ? H * 0.5 : /^t\d/.test(step) ? 62 + (H - 250) / 2 : H * 0.475, R };
    if (wide) disc.cx = Math.min(disc.cx, W * 0.67);
  }
  G.addEventListener('resize', size);
  const kb = () => G.matchMedia && matchMedia('(hover: hover)').matches;
  let lastHint = '';
  const say = (h, small) => { const k = h + '|' + (small || ''); if (k === lastHint) return; lastHint = k; const e = $('hint'); e.textContent = h || ''; if (small) { const s = document.createElement('small'); s.textContent = small; e.appendChild(s); } };
  function words(head, paras) { $('head').textContent = head; const b = $('body'); b.textContent = ''; (paras || []).forEach(p => { const e = document.createElement('p'); e.textContent = p; b.appendChild(e); }); }
  let actKey = '';
  function acts(list) { const k = list.map(a => a[0] + (a[2] ? '*' : '')).join('|'); if (k === actKey) return; actKey = k; const box = $('acts'); box.textContent = ''; list.forEach(([t, f, main]) => { const b = document.createElement('button'); b.textContent = t; if (main) b.className = 'main'; b.addEventListener('click', () => { b.blur(); wake(); f(); }); box.appendChild(b); }); }

  /* ---------------------------------------------------------------- scenes */
  let sc = null, paused = false;
  const live = () => sc && (sc.kind === 'tune' || (sc.kind === 'ring' && sc.on));
  function go(next) {
    if (sc && sc.leave) sc.leave();
    step = next; actKey = '~'; lastHint = '~'; $('board').hidden = true; $('ui').hidden = false; $('menu').hidden = next === 'title' || next === 'end';
    if (next !== 'title') { sv.step = next; save(); }
    const n = +next[1];
    const mk = next === 'title' ? title : next === 'intro' ? intro : next === 'after' ? after : next === 'end' ? finish : { c: card, t: tune, h: allUp, r: ring }[next[0]];
    document.body.classList.toggle('title', next === 'title');
    sc = mk(n);
    document.body.classList.toggle('pic', !!sc.pic);
    if (eng && !(sc.kind === 'title')) eng.sea(T(), { card: 0.045, up: 0.03, after: 0.04, end: 0.03, ring: 0.012 }[sc.kind] || 0); else if (eng) eng.sea(T(), 0);
    size(); if (sc.enter) sc.enter();
  }
  const onward = () => go(STEPS[STEPS.indexOf(step) + 1]);
  const hungState = () => { const h = {}; for (let n = 1; n <= 6; n++) { const b = hungBell(n); if (b) h[n] = rough(b); } if (h[6] > 0) h[6] += 0.12; return h; };
  const cap1 = s => s[0].toUpperCase() + s.slice(1);
  const cents = x => (x < 0.95 ? x.toFixed(1) : Math.round(x * 10) / 10 + '') + (Math.abs(x - 1) < 0.05 ? ' cent' : ' cents');

  function title() {
    const more = sv.step !== 'title' && sv.step !== 'intro';
    const t0 = wall();
    return { kind: 'title', enter() { words('Ring True', ['Tune the bells. Then ring them, exactly as you left them.']); say('');
      const begin = () => { sv = Object.assign(fresh(), { vol: sv.vol, calm: sv.calm, num: sv.num, lag: sv.lag, best: sv.best }); go('intro'); };
      acts(more ? [['Go on', () => go(sv.step), true], ['Begin again', begin]] : [['Begin', begin, true]]); },
    draw() { const d = wide ? { cx: W * 0.64, cy: H * 0.47, R: Math.min(H * 0.5, W * 0.33) } : { cx: W / 2, cy: H * 0.37, R: Math.min(W * 0.47, H * 0.32) }; D.cover(g, d, wall() - t0, sv.calm); } };
  }

  /* Two strokes on the old bell. The first sounds as Begin is pressed. */
  function intro() {
    let i = -1, hit = -9; const b = RT.pour(6);
    function strike() { hit = heard() + lat(); ready([6]); eng.toll(T() + 0.01, 6, 0.95, 0); i++; words('Cold Hythe', S.intro.slice(0, i ? 4 : 2)); say(i < 1 ? 'Tap the bell.' : ''); acts(i >= 1 ? [['Hear the first one', () => { const p = pouredId(1); go('t1'); eng.toll(T() + 0.02, p, 0.95, 0); sc.rung(); }, true]] : []); }
    return { kind: 'intro', enter: strike, tap() { if (i < 1) strike(); else { hit = heard() + lat(); eng.toll(T() + 0.01, 6, 0.95, 0); } },
      key(k) { if (k === 'Enter' && i >= 1) $('acts').querySelector('.main').click(); else if (k === ' ' || k === 'Enter') this.tap(); }, leave() { eng.still(T(), 0.3); },
      draw() { const a = Math.max(0, heard() - hit), lv = Math.exp(-a / 2.2);
        D.bench(g, face(), { bell: b, open: [], sel: 0, level: lv, throb: 0.5 + 0.5 * Math.cos(TAU * RT.THROB * a), rot: 0, tool: null, flash: sv.calm ? 0 : Math.max(0, 1 - a / 0.9), seam: null }); } };
  }
  const face = () => wide ? disc : { cx: disc.cx, cy: sc && sc.kind === 'intro' ? H * 0.60 : disc.cy, R: sc && sc.kind === 'intro' ? Math.min(disc.R, H * 0.235) : disc.R };

  function scene(b, extra) { return Object.assign({ hung: hungState(), reduced: sv.calm }, extra); }
  const townBox = () => wide ? { x: W * 0.42, y: H * 0.06, w: W * 0.58, h: H * 0.94 } : { x: W * 0.02, y: H * 0.07, w: W * 0.98, h: H * 0.48 };
  function card(n) {
    const toll = () => { if (n === 6) { ready([6]); eng.toll(T() + 0.02, 6, 0.9, 0); } };
    return { kind: 'card', pic: true, tap: toll, leave() { if (n === 6) eng.still(T(), 0.3); }, enter() { toll(); words('The ' + S.names[n].toLowerCase(), S.bells[n].card); say(''); acts([[n === 6 ? 'Go to the lathe' : 'Put it on the lathe', onward, true]]); },
      key(k) { if (k === 'Enter') onward(); },
      draw() { const h = hungState(); if (n < 6 && !sv.returning) delete h[n]; if (n === 6) delete h[6]; D.village(g, townBox(), wall(), { hung: h, next: n, lit: n - 1, reduced: sv.calm, edda: n === 6 }); } };
  }

  /* The fifth is up: all five, before and after, before the old bell's turn. */
  function allUp() {
    let blows = []; const five = [1, 2, 3, 4, 5], lit = () => { const q = blows.filter(x => x.at <= heard()).pop(); return q || null; };
    const hear = v => { blows = compare(five, v); };
    return { kind: 'up', pic: true, enter() { const c = RT.centsOut(sv.bells[5]); words('All five are up', [`The fifth is ${c < 0.05 ? 'dead true' : cents(c) + ' out'}. Hear them down the scale, as they came from the mould and as you left them.`]); say(''); acts([['Go on', onward, true], ['As poured', () => hear(true)], ['As you left them', () => hear(false)]]); hear(false); five.forEach(n => setTimeout(() => { if (step === 'h5') pouredId(n); }, 900 + n * 300)); },
      key(k) { if (k === 'Enter') onward(); }, leave() { eng.still(T(), 0.3); },
      draw() { const q = lit(), h = hungState(), a = q ? Math.max(0, heard() - q.at) : 9; delete h[6]; if (q && q.poured) five.forEach(n => { h[n] = rough(RT.pour(n)); });
        D.village(g, townBox(), wall(), { hung: h, next: 6, lit: 5, reduced: sv.calm, loud: Math.exp(-a / 0.8), swing: q && !sv.calm ? { [q.n]: 0.2 * Math.exp(-a) * Math.sin(a * 4) } : null }); } };
  }

  /* ------------------------------ the lathe */
  const swarf = new D.Swarf();
  function tune(n) {
    const B = RT.BELLS[n - 1], old = !!B.old;
    let b, open, sel, cutting = false, cutT = 0, down = null, ang = -0.6, phase = 0, lastHit = -9, flash = 0, lvl = 0, thr = 1, inSeam = false, shake = 0, told = 0, torn = 0, was = {}, lowered = 0, simF = null, simG = null, rang = -9, tip = '', tipT = 0;
    function begin(keep) { const k = keep === true && sv.bench && sv.bench.n === n ? sv.bench : null;
      b = k ? k.b : RT.pour(n); open = k ? k.open : B.open.slice(); sel = open[0]; cutting = false; down = null; was = {}; lowered = k ? k.lowered : 0; told = k ? 2 : 0; torn = 0; sv.bench = { n, b, open, lowered }; save(); push(true); actKey = '~'; hintFirst(); if (k && (b.cuts || lowered)) say2('Still on the lathe, as you left it.'); buttons(); }
    const guides = () => old ? [0, 1, 2, 3, 4].map(k => RT.freq(b, k) - b.split / 2) : [0, 1, 2, 3, 4].map(k => RT.target(b, k));
    const freqs = () => RT.partials(b).map((p, j) => old && j < 5 ? p.f + b.split / 2 : p.f);
    const push = now => eng.tune(T(), freqs(), guides(), b.strike, !!now);
    const parts = RT.partials(RT.pour(n)), A = parts.map(p => p.a), E = parts.map(p => p.d);
    function knock() { const t = T() + 0.004; if (old) eng.knockOld(t, A, E, 1); else eng.knock(t, A, E, sel, 0.8); lastHit = T(); if (!sv.calm) flash = 1; if (told === 0) { told = 1; buttons(); } }
    const say2 = (a, s) => { tip = a; tipT = wall(); say(a, s); };
    function hintFirst() {
      const keys = kb() && n <= 2 ? 'Or use the arrow keys, Enter to strike, Space to cut.' : '';
      if (n === 1) say2('Tap the outer ring, and listen.', keys);
      if (n === 2) say2('Two copper rings. Cutting the lip pulls the ring inside it down as well.', 'Start with the lip and finish on the other.');
      if (n === 3) say2('The green ring is already too low. Cutting it can only make it worse.', 'Tap each ring to hear it.');
      if (n === 4) say2('Tap the bell to see it. The light lasts as long as the sound.', 'Three rings need you. Work by the throb.');
      if (n === 5) say2('Five rings, from the lip inwards. Lift the tool when the seam comes round.');
      if (n === 6) say2('Tap it. It throbs in step with the ringing, once for every bell.', S.tenor.ask);
    }
    const allStill = () => open.every(k => RT.ringState(b, k) !== 'out');
    function buttons() {
      if (old) { acts([[b.cuts ? 'Hang it' : 'Hang it as it is', hang, true]]); return; }
      const list = [], ok = allStill(), flat = RT.flattest(b) < -RT.STILL;
      if (b.cuts || ok) list.push([ok ? 'Hang it' : 'Hang it as it is', hang, ok]);
      if (flat && told) list.push(['Bring the rest down to it', lower, !ok && n === 3 && !lowered]);
      if (b.cuts || lowered) list.push(['Pour it again', () => { eng.hush(T()); begin(); }]);
      acts(list);
    }
    function lower() { const m = RT.bringDown(b); lowered += m; open = [4, 3, 2, 1, 0]; sv.bench = { n, b, open, lowered }; push(); knock(); say2(`The guide notes came down ${cents(-m)} to meet it.`, 'The other rings have further to go now, and the whole bell will sit low beside its neighbours.'); buttons(); save(); }
    function hang() { if (cutting) stop(); eng.hush(T(), 0.4); b.cuts = b.cuts || 0; sv.bells[n] = b; sv.marks[n] = RT.bellMark(b); sv.bench = null; const back = sv.returning; sv.returning = false; save(); if (back) go('r6'); else onward(); }
    let from = 0;
    function start() { cutting = true; from = old ? 0 : RT.beat(b, sel); cutT = 0; b.cuts++; eng.cutOn(T(), sel, old); if (told < 2) told = 2; if (n === 1) say2('The throb slows as the note comes down. Let go when it stops.'); if (old && b.cuts === 1) say2(S.tenor.begun); }
    function stop() {
      cutting = false; inSeam = false; eng.cutOff(T()); lastHit = T(); push();
      if (old) { if (b.split < 0.05) { b.split = 0; say2(S.tenor.gone); flash = 1; } else say2('Slower. It no longer keeps time with the others.', 'You can stop here or go on.'); buttons(); return; }
      const z = RT.beat(b, sel), st = RT.ringState(b, sel), name = cap1(RT.RINGS[sel].where);
      if (st === 'still') { flash = 1; const left = open.filter(k => RT.ringState(b, k) === 'out'), low = left.some(k => RT.beat(b, k) < 0);
        if (!left.length) say2(open.length > 1 ? 'Every ring is still.' : 'Still. The bell and the guide are one note.'); else say2('That ring is still.', low ? 'A green ring is too low. Bring the rest down to it, or leave it sour.' : `${left.length === 1 ? 'One more' : left.length + ' more'} to go.`); }
      else if (z < 0) say2('Too far. It throbs again, and metal can’t be put back.');
      else if (st === 'close') say2('Nearly. One short touch.');
      else if (torn > 0.05) { say2('The seam tore. Lift off before it reaches the tool.'); torn = 0; }
      else say2('Still throbbing. Hold again.', b.cuts < 4 && n < 3 ? 'The longer you hold, the faster it cuts. Short touches take very little.' : '');
      buttons(); save();
    }
    const ringAt = (x, y) => { const r = Math.hypot(x - disc.cx, y - disc.cy) / disc.R; if (r > 1.13) return -1; if (old) return 0; let best = -1, m = 9; for (const k of open) { const q = Math.abs(D.RADII[k] - r); if (q < m) { m = q; best = k; } } return best; };
    function choose(k) { if (k !== sel) { sel = k; } knock(); down = { t: wall() }; }
    return { kind: 'tune', n, get bell() { return b; }, get open() { return open; }, get sel() { return sel; }, get cutting() { return cutting; }, get seamGap() { return B.seam ? gap() : 9; }, get throb() { return thr; }, get level() { return lvl; },
      enter() { words((old ? 'The tenor' : 'The ' + S.names[n].toLowerCase()) + (old ? ', 1702' : '')); swarf.p = []; begin(true); }, rung() { rang = lastHit = T(); if (!sv.calm) flash = 1; },
      leave() { eng.hush(T(), 0.3); },
      restart: old ? null : ['Pour this bell again', () => { eng.hush(T()); begin(); }],
      down(x, y, id) { if (down) return; const k = ringAt(x, y); if (k < 0) return; if (!old || true) ang = Math.atan2(y - disc.cy, x - disc.cx); choose(k); down.id = id; },
      move(x, y, id) { if (down && down.id === id) ang = Math.atan2(y - disc.cy, x - disc.cx); },
      up(id) { if (!down || (id !== undefined && down.id !== id)) return; down = null; if (cutting) stop(); else if (n === 1 && told < 2) { told = 1.5; say2('Two notes, almost the same: the bell, and the note it should be.', 'Now hold the ring, to shave it.'); } },
      key(k, isUp) {
        if (k === ' ') { if (isUp) this.up('key'); else if (!down) { choose(sel); down.id = 'key'; } return true; }
        if (isUp) return;
        if (k === 'Enter') { if (!down) { knock(); if (n === 1 && told < 2) say2('Two notes, almost the same: the bell, and the note it should be.', 'Now hold Space, to shave it.'); } return true; }
        const o = open.slice().sort(), i = o.indexOf(sel), v = k === 'ArrowUp' || k === 'ArrowRight' ? 1 : k === 'ArrowDown' || k === 'ArrowLeft' ? -1 : 0;
        if (v && !down && !old) { sel = o[RT.draw.clamp(i + v, 0, o.length - 1)]; knock(); return true; }
      },
      halt() { if (cutting) stop(); down = null; eng.hush(T(), 0.08); },
      tick(dt) {
        if (down && !cutting && wall() - down.t > 0.24) start();
        const rot = wall() / TURN * TAU;
        if (cutting) {
          cutT += dt; let v = RT.cutSpeed(cutT);
          const hot = B.seam && gap() < 0.22; if (hot) { v = 2.2 + v * 2.2; torn += dt; } if (hot !== inSeam) { inSeam = hot; }
          shake = hot && !sv.calm ? (Math.random() - 0.5) * 3 : 0;
          RT.shave(b, old ? 0 : sel, v * dt); eng.press(T(), Math.min(1, v / 3), hot); push();
          const r = disc.R * (old ? D.RADII[3] : D.RADII[sel]), px = disc.cx + Math.cos(ang) * r, py = disc.cy + Math.sin(ang) * r;
          if (Math.random() < dt * (12 + v * 14)) swarf.add(px, py, ang, hot ? 3 : 1, disc.R);
          if (old && b.split <= 0.001) { b.split = 0; }
          if (!old && RT.beat(b, sel) < -RT.STILL && from > -RT.STILL) { from = -9; say2('Too far. Let go.'); }
        } else { inSeam = false; shake = 0; }
        swarf.step(dt, disc.R); flash = Math.max(0, flash - dt / 0.9);
        /* the throb you see is measured from the sound itself; the sum below is only for a browser without it */
        const t = T(); lvl = cutting ? 1 : Math.exp(-Math.max(0, t - lastHit) / 1.9); if (lvl < 0.015) lvl = 0;
        const F = freqs(), Q = guides(); if (!simF) { simF = F.slice(); simG = Q.slice(); }
        const k1 = Math.exp(-dt / 0.012), k2 = Math.exp(-dt / 0.1);
        simF[sel] = F[sel] + (simF[sel] - F[sel]) * k1; simG[sel] = Q[sel] + (simG[sel] - Q[sel]) * (old ? k1 : k2); phase += TAU * (simF[sel] - simG[sel]) * dt;
        if (rang === lastHit) thr = Math.abs(Math.cos(Math.PI * RT.beat(b, sel) * (t - rang)));   /* rung in the tower, not on the lathe */
        else if (!SIM && ctx && ctx.state === 'running' && eng.listen) thr = lvl > 0 ? eng.listen(t).throb : 0.5; else thr = Math.abs(Math.cos(phase / 2));
        if (sv.num && !(tip && wall() - tipT < 2.5)) say(old ? `${b.split.toFixed(1)} throbs a second` : `${cap1(RT.RINGS[sel].where)}: ${Math.abs(RT.beat(b, sel)).toFixed(1)} throbs a second${RT.beat(b, sel) < -0.12 ? ', too low' : RT.beat(b, sel) > 0.12 ? ', too high' : ''}`);
      },
      draw() {
        const dark = !!B.dark, rot = sv.calm && !B.seam ? 0 : wall() / TURN * TAU;
        D.bench(g, disc, { bell: b, open, sel, level: sv.calm ? lvl * 0.35 : lvl, throb: thr, rot, tool: (down || cutting || B.seam) && !(dark && lvl === 0) ? ang : null, cutting, dark, flash: sv.calm ? 0 : flash, seam: B.seam ? seamAt() : null, inSeam, shake, reduced: sv.calm, mark: lvl > 0 || !down });
        swarf.draw(g);
      } };
    function seamAt() { return (wall() / TURN * TAU + 2.2) % TAU; }
    function gap() { let d = Math.abs(seamAt() - ((ang % TAU) + TAU) % TAU) % TAU; return Math.min(d, TAU - d); }
  }

  /* ------------------------------ the tower */
  function ring(n) {
    const [head, lead] = S.rings[n]; let on = false, done = null, cmp = null, born = wall(), lagFound = 0, p, t0 = 0, next = 0, tickN = 0, extra = 0, word = { t: '', c: '', k: 0 }, plucks = [], by = {}, tuneOf = {}, cur = [0, 0], turnAt = 0, stopAt = 0, notesBy = [];
    const who = n === 6 ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4].slice(0, n).concat(6);
    function setUp() { p = RT.score(n); notesBy = []; p.notes.forEach(q => { (notesBy[q.pull] = notesBy[q.pull] || []).push(q); }); extra = 0; next = 0; plucks = []; done = null; for (let i = 1; i <= 6; i++) tuneOf[i] = rough(hungBell(i)); }
    const COUNT = 6; let roomAt = -1;
    function startAt(pull) { /* count in, then the first blow of this whole pull */
      t0 = T() + 0.35 + COUNT * RT.BLOW - pull * 13 * RT.BLOW; tickN = 0; stopAt = pull;
      p.notes.forEach(q => { if (q.pull >= pull) { q.done = false; q.err = null; q.sent = false; } }); next = p.notes.findIndex(q => q.pull === pull); plucks = [];
      for (let i = 0; i < COUNT; i++) eng.tick(t0 + (pull * 13 - COUNT + i) * RT.BLOW, i % 2 === 0);
      roomAt = -1; if (n === 6) eng.drone(T() + 0.05, [6, 5, 4, 3, 2, 1].map(i => RT.freq(hungBell(i), 2)), RT.dronePoints(t0, pull));
    }
    const comparing = () => !!cmp && T() < (cmp.until || 0);   /* a stray tap must not cut the comparison short */
    const hear = poured => { const blows = compare([n], poured); cmp = { blows, until: blows[blows.length - 1].at + 1.6 }; };
    function begin() { cmp = null; lagFound = 0; ready(who); eng.still(T(), 0.08); setUp(); on = true; acts([]); words(head); say(S.count[0]); startAt(0); }
    const rel = () => heard() - t0;
    function pull(hand, when) {
      if (!on || paused) return; const t = when - t0 - sv.lag, q = RT.match(p.notes, hand, t);
      if (t < stopAt * 13 * RT.BLOW - 0.3) return;
      if (q) { q.err = t - q.at; q.done = true; const k = RT.stroke(n, q); eng.toll(T(), q.bell, k.gain, k.pan, k.strength); const v = RT.verdict(q.err); word = { t: v === 'true' ? '' : q.err < 0 ? 'early' : 'late', c: v, k: 1 }; plucks.push({ a: D.slotAngle(q.slot), t: heard(), m: 1.5 }); if (sv.carry) carried(); }
      else { extra++; const mine = p.notes.filter(x => x.hand >= 0 && (hand < 0 || x.hand === hand)); let near = mine[0]; for (const x of mine) if (Math.abs(x.at - t) < Math.abs(near.at - t)) near = x; if (near) { const k = RT.stroke(n, near); eng.toll(T(), near.bell, 0.4 * k.gain, k.pan, 0.6); } word = { t: 'not yet', c: 'wide', k: 1 }; }
    }
    const errs = () => p.notes.filter(q => q.hand >= 0 && q.err !== null && q.err !== undefined).map(q => q.err);
    /* Four pulls are few to judge the speakers by, so the first ringing hands its pulls on, and the next one settles it as soon as eight agree. */
    function carried() {
      const all = sv.carry.map(e => e - sv.lag).concat(errs()); if (all.length < 8) return;
      const L = RT.steadyLag(all); if (L) { sv.lag = Math.min(0.3, sv.lag + L); p.notes.forEach(q => { if (q.hand >= 0 && q.err !== null && q.err !== undefined) q.err -= L; }); lagFound = L; }
      if (L || all.length >= 14) sv.carry = null;
    }
    function end() {
      on = false; const lagNow = RT.steadyLag(errs()); let note = ''; sv.carry = n === 1 && !lagNow ? errs().map(e => e + sv.lag) : null;
      if (lagNow) { sv.lag = Math.min(0.3, sv.lag + lagNow); p.notes.forEach(q => { if (q.err !== null) q.err -= lagNow; }); note = `Your pulls all came ${Math.round(lagNow * 1000)} thousandths late, which is usually the speakers. From now on that is allowed for.`; }
      else if (lagFound) note = `Your pulls were coming ${Math.round(lagFound * 1000)} thousandths late, which is usually the speakers. That is now allowed for.`;
      const m = RT.strikingMark(p.notes, extra); done = m; sv.marks['r' + n] = m; save();
      if (n === 6) { sv.peal = { notes: p.notes.map(q => [q.bell, q.slot, q.pull, q.hand, q.err === null ? null : Math.round(q.err * 1000) / 1000]), m, tune: tuneOf }; save(); }
      words(S.struck(m.mark), [`On average ${m.ms} thousandths of a second out${m.missed ? `, ${m.missed} missed` : ''}.`].concat(note ? [note] : []).concat(n === 1 ? S.bells[1].card : []));
      say(''); acts([['Go on', onward, true], ['Ring it again', begin]]);
    }
    return { kind: 'ring', n, get on() { return on; }, get notes() { return p && p.notes; }, get t0() { return t0; }, get done() { return done; }, rel, get lag() { return sv.lag; }, get extra() { return extra; },
      enter() { setUp(); ready(who); eng.space(T(), 0.2); if (n < 6) cmp = { t: T(), blows: [{ n, at: T() + 0.25 }] }, eng.toll(T() + 0.25, n, 0.85, 0); const b = n < 6 ? sv.bells[n] : null, paras = [lead];
        if (b) { const c = RT.centsOut(b); paras.unshift(`The ${S.names[n].toLowerCase()} is up, ${c < 0.05 ? 'dead true' : cents(c) + ' out'}${b.shift < -1 ? ` and ${cents(-b.shift)} low` : ''}.`); }
        words(head, paras); say(n === 1 ? (kb() ? 'Click, or press any key, to begin and to pull.' : 'Tap anywhere to begin, and to pull.') : n === 6 ? '' : kb() ? 'F is your left hand, J your right. With a mouse, any click rings the one that is due.' : 'Left side of the screen, right side of the screen.'); acts([[n === 1 ? 'Take the rope' : 'Take the ropes', begin, true]].concat(n < 6 ? [['As poured', () => hear(true)], ['As you left it', () => hear(false)]] : [])); },
      leave() { on = false; if (eng) { eng.still(T(), n === 6 ? 0.9 : 0.35); eng.space(T(), 0.2); } },
      restart: ['Start this ringing again', () => { eng.still(T()); begin(); }],
      down(x, y, id, type, ms) { if (!on && !done && wall() - born > 0.4) { if (!comparing()) begin(); return; } if (on) pull(p.hands === 1 || type === 'mouse' ? -1 : x < disc.cx ? 0 : 1, heardAt(ms)); },
      key(k, isUp, ms) { if (!isUp && !on && !done && wall() - born > 0.4 && !comparing() && k.length < 6 && (n === 1 || /^[ fj]$/i.test(k))) { begin(); return true; } if (isUp || !on) return; const h = p.hands === 1 || k === ' ' ? -1 : /^(f|a|s|d|ArrowLeft)$/i.test(k) ? 0 : /^(j|k|l|ArrowRight)$/i.test(k) ? 1 : null; if (h === null) return; pull(h, heardAt(ms)); return true; },
      halt() { if (on) { eng.still(T()); } }, resume() { if (on) { const at = Math.max(0, Math.min(p.pulls - 1, Math.floor(rel() / (13 * RT.BLOW)))); startAt(Math.max(stopAt, at)); } },
      tick(dt) {
        word.k = Math.max(0, word.k - dt / 0.55); if (!on) return;
        const now = T() + 0.3, r = rel(), pn = Math.max(0, Math.floor(r / (13 * RT.BLOW)));
        if (pn !== roomAt && pn < p.pulls) { roomAt = pn; eng.space(T(), RT.arc(n, pn).room, 1.2); }
        for (const q of p.notes) { if (q.hand < 0 && !q.sent && t0 + q.at < now) { q.sent = true; const j = ((q.row * 7 + q.bell * 13) % 11 - 5) * 0.0016; const k = RT.stroke(n, q); eng.toll(Math.max(T(), t0 + q.at + j), q.bell, k.gain, k.pan, k.strength); }
          if (q.hand < 0 && !q.done && q.at <= r) { q.done = true; plucks.push({ a: D.slotAngle(q.slot), t: heard(), m: q.bell === 6 ? 1.2 : 0.8 }); }
          if (q.hand >= 0 && !q.done && r - sv.lag > q.at + RT.REACH) q.done = true; }
        const c = (r - stopAt * 13 * RT.BLOW) / RT.BLOW; if (c < 0) say(S.count[c < -4 ? 0 : c < -2 ? 1 : 2]); else {
          const row = Math.floor(r / (13 * RT.BLOW)) * 2, hands = (RT.piece(n).mine[Math.min(p.pulls * 2 - 1, row)] || []);
          const nm = h => [].concat(h).map(x => S.names[x].toLowerCase()).join(' and the ');
          say(p.hands === 1 ? 'You have the treble.' : n === 6 && r > 20 * 13 * RT.BLOW - 1 ? 'Now the tenor alone. Count five.' : [].concat(hands[0]).length === 3 ? 'All six are yours. Left, right, left, right.' : `Left, the ${nm(hands[0])}. Right, the ${nm(hands[1])}.`);
        }
        while (plucks.length && heard() - plucks[0].t > 1.3) plucks.shift();
        if (r > p.length + (n === 6 ? 4.5 : 1.6)) end();
      },
      draw() {
        const now = heard(), r = on ? rel() - 0 : done ? p.length + 5 : -6 * RT.BLOW, last = on ? p.notes.filter(q => q.bell === 6 && q.done && q.at <= r).pop() : null, b6 = hungBell(6);
        const age = last ? r - last.at : 0, breath = last && b6.split > 0.05 ? Math.exp(-age / 3) * (0.5 + 0.5 * Math.cos(TAU * b6.split * age)) : 0;
        const pl = plucks.map(q => ({ a: q.a, g: now - q.t, m: q.m })).filter(q => q.g >= 0);
        const pluck = sv.calm || !pl.length ? null : (a, rr) => { let s = 0; for (const q of pl) { let d = Math.abs(a - q.a) % TAU; if (d > Math.PI) d = TAU - d; if (d < 0.95) s += q.m * Math.exp(-q.g * 3.4 - d * d * 9) * Math.sin(q.g * 26 + rr * 16 - 13.8); } return s * disc.R * 0.011; };
        D.ringing(g, disc, { t: r, pulls: p.pulls, byPull: notesBy, tune: tuneOf, breath: sv.calm ? breath * 0.4 : breath, pluck, word: on ? word : null, mid: middle(now) });
        if (on && p.hands === 2 && !wide) hands();
      } };
    function middle(now) { if (!on && cmp) { const h = cmp.blows.filter(x => x.at <= now).pop(); if (h) return face1(h.poured ? RT.pour(h.n) : hungBell(h.n), now - h.at); }
      let q = null; for (const x of p.notes) if (x.done && x.err !== undefined && (x.hand < 0 || x.err !== null) && on && (!q || x.at > q.at)) q = x; if (!q) return { bell: hungBell(n < 6 ? n : 6), level: on ? 0 : 0.35, breath: 0.5, ring: 0 }; return face1(hungBell(q.bell), rel() - q.at); }
    function hands() { const y = H - 74, f = `${Math.round(Math.min(30, W * 0.06))}px ${D.FONT}`; g.globalAlpha = 0.7; g.font = f; g.textAlign = 'left'; g.fillStyle = D.css(D.MID); g.beginPath(); g.arc(44, y, 11, 0, TAU); g.fill(); g.strokeStyle = D.css(D.GOLD); g.lineWidth = 3; g.beginPath(); g.arc(W - 44, y, 10, 0, TAU); g.stroke(); g.globalAlpha = 1; }
  }

  /* ------------------------------ the peal board */
  function picture(q, d) {
    const pe = sv.peal; if (!pe) return; const by = []; pe.notes.forEach(([bell, slot, pull, hand, err]) => { (by[pull] = by[pull] || []).push({ bell, slot, pull, hand, err, done: true }); });
    const n = by.length; for (let i = 0; i < n; i++) D.pullRing(q, d, 0.98 - (n - 1 - i) * (0.80 / (n - 1)), 0.0215 + 0.006 * ((i * 7) % 3), i, { byPull: by, tune: pe.tune, scale: 1.25 }, 1);
  }
  const allMark = () => { const t = Math.round([1, 2, 3, 4, 5].reduce((a, n) => a + (sv.marks[n] || 0), 0) / 5), s = sv.peal ? sv.peal.m.mark : 0; return { tuning: t, striking: s, both: Math.round((t + s) / 2) }; };
  function endWords() {
    const b6 = hungBell(6), k = b6.split > RT.THROB * 0.97 ? 'kept' : b6.split < 0.05 ? 'cut' : 'part', out = [S.edda[k]];
    const list = [1, 2, 3, 4, 5].map(n => ({ n, m: sv.marks[n] || 0 })), bad = list.filter(x => x.m < 82);
    const show = [2].concat(bad.map(x => x.n)).concat([4, 1, 3, 5]).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3).sort();
    show.forEach(n => out.push((sv.marks[n] || 0) >= 82 ? S.bells[n].good : S.bells[n].bad));
    return out;
  }
  /* After the peal: the tenor alone, and who was listening. */
  function after() {
    let hit = heard(), i = 0, t0 = wall(); const lines = endWords(), b6 = hungBell(6);
    const toll = () => { ready([6]); eng.toll(T() + 0.02, 6, 0.95, 0); hit = heard() + 0.02; };
    return { kind: 'after', pic: true, enter() { words('Cold Hythe', [lines[0]]); say(''); acts([]); toll(); },
      tap: toll, key(k) { if (k === ' ') { toll(); return true; } }, tick() { const n = Math.min(lines.length, 1 + Math.floor((wall() - t0) / 2.6)); if (n - 1 > i) { i = n - 1; words('Cold Hythe', lines.slice(0, n)); toll(); if (n === lines.length) acts([['See the peal board', onward, true]]); } },
      draw() { const a = Math.max(0, heard() - hit), th = b6.split > 0.05 ? Math.exp(-a / 3) * Math.cos(TAU * b6.split * a) : 0;
        D.village(g, townBox(), wall(), { hung: hungState(), lit: 5, edda: true, reduced: sv.calm, breath: sv.calm ? 0 : th, loud: Math.exp(-a / 2.4), swing: sv.calm ? null : { 6: 0.2 * Math.exp(-a / 2) * Math.sin(a * 3.6) } }); } };
  }
  function finish() {
    return { kind: 'end', pic: true, enter() {
      if (!sv.peal) { go('r6'); return; }
      $('ui').hidden = true; const a = allMark(), box = $('board'); sv.best = Math.max(sv.best || 0, a.both); save(); box.textContent = ''; box.hidden = false; box.scrollTop = 0;
      const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
      const p = el('div', 'panel'); p.append(el('h1', '', 'COLD HYTHE'), el('p', 'sub', 'On this evening were rung upon these six bells forty changes of Plain Hunt, the first since 1811.'));
      const t = el('table'); for (let n = 1; n <= 6; n++) { const b = hungBell(n), tr = el('tr'); let s;
        if (n === 6) s = b.split > RT.THROB * 0.97 ? 'as cast, 1702' : b.split < 0.05 ? 'tuned' : 'part cut';
        else s = b.shift < -1 ? `${cents(RT.centsOut(b))}, ${Math.round(-b.shift)} low` : `${cents(RT.centsOut(b))} out`;
        const td = el('td'), bt = el('button', '', n < 6 ? 'Pour again' : b.split > RT.THROB * 0.97 ? 'To the lathe' : 'Back to 1702'); bt.setAttribute('aria-label', bt.textContent + ': ' + S.names[n]); bt.onclick = () => { wake(); sv.returning = true; sv.bench = null; if (n === 6) delete sv.bells[6]; go('t' + n); }; td.append(bt); tr.append(el('td', '', n), el('td', '', S.names[n]), el('td', '', s), td); t.append(tr); }
      const cr = el('div', 'row hear'); [['As poured', true], ['As you left them', false]].forEach(([x, v]) => { const q = el('button', '', x); q.onclick = () => { wake(); compare([1, 2, 3, 4, 5, 6], v); }; cr.append(q); }); p.append(t, cr);
      [1, 2, 3, 4, 5].forEach(n => setTimeout(() => { if (step === 'end' && eng) { pouredId(n); ready([n]); } }, 500 + n * 160));
      const m = el('div', 'marks'); [['Tuning', a.tuning], ['Striking', a.striking]].forEach(([x, v]) => { const e = el('div'); e.append(el('b', '', v), document.createTextNode(x)); m.append(e); }); p.append(m);
      const r = el('div', 'row'), b1 = el('button', 'main', 'Ring it again'), b2 = el('button', '', 'Keep the picture'), b3 = el('button', '', 'Title'); b1.onclick = () => { wake(); go('r6'); }; b2.onclick = keep; b3.onclick = () => go('title'); r.append(b1, b2, b3); p.append(r);
      p.append(el('p', 'keys', `The picture is your peal, first pull at the centre, last at the edge. Early pulls push out, late ones pull in, and a sour bell leaves copper wherever it struck.${sv.best > a.both ? ` Your best so far is ${sv.best}.` : ''}`), el('p', 'keys', S.credit)); box.append(p);
    }, draw() { const y = wide ? 0 : -$('board').scrollTop; picture(g, wide ? { cx: W * 0.245, cy: H * 0.5, R: Math.min(W * 0.205, H * 0.42) } : { cx: W / 2, cy: Math.min(W * 0.92, H * 0.56) * 0.5 + 18 + y, R: Math.min(W * 0.92, H * 0.56) * 0.47 }); } };
  }
  function keep() {
    const c = document.createElement('canvas'); c.width = c.height = 1600; const q = c.getContext('2d'); q.fillStyle = '#0d0c0a'; q.fillRect(0, 0, 1600, 1600); picture(q, { cx: 800, cy: 760, R: 700 });
    q.fillStyle = '#f8e6b4'; q.font = `44px ${D.FONT}`; q.fillText('Ring True', 70, 1540); const a = allMark(); q.textAlign = 'right'; q.font = `30px ${D.FONT}`; q.fillText(`tuning ${a.tuning}   striking ${a.striking}`, 1530, 1540);
    c.toBlob(b => { const a2 = document.createElement('a'); a2.href = URL.createObjectURL(b); a2.download = 'ring-true.png'; a2.click(); setTimeout(() => URL.revokeObjectURL(a2.href), 4000); });
  }

  /* ---------------------------------------------------------------- pause and settings */
  function pause(auto) {
    if (paused || step === 'title' || step === 'end') return; paused = true; if (eng && sc && sc.halt) sc.halt();
    $('sheet').hidden = false; $('o-vol').value = sv.vol; $('o-lag').value = Math.round(sv.lag * 1000); lagText(); $('o-calm').checked = sv.calm; $('o-num').checked = sv.num;
    const r = sc && sc.restart, b = $('o-again'); b.hidden = !r || (sc.kind === 'ring' && !sc.on); if (r) { b.textContent = r[0]; b.onclick = () => { unpause(true); r[1](); }; }
    $('o-over').textContent = 'Start over'; $('o-over').dataset.sure = ''; if (!auto) $('o-go').focus();
    if (!SIM && ctx && !auto) setTimeout(() => { if (paused && ctx.state === 'running') ctx.suspend(); }, 400);
  }
  function unpause(skip) { if (!paused) return; paused = false; $('sheet').hidden = true; $('o-go').blur(); offs = null; wake(); save(); const f = () => { if (!skip && sc && sc.resume) sc.resume(); }; if (ctx && ctx.state !== 'running') ctx.resume().then(f, f); else f(); }
  const lagText = () => { $('o-lag-v').textContent = Math.round(sv.lag * 1000) + ' ms'; };
  $('menu').onclick = () => { $('menu').blur(); pause(); };
  $('o-go').onclick = () => unpause();
  $('o-vol').oninput = e => { sv.vol = +e.target.value; if (eng) eng.volume(T(), sv.vol); };
  $('o-lag').oninput = e => { sv.lag = +e.target.value / 1000; lagText(); };
  $('o-calm').onchange = e => { sv.calm = e.target.checked; }; $('o-num').onchange = e => { sv.num = e.target.checked; };
  $('o-over').onclick = e => { if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = 'Sure? All bells are lost'; return; } const k = sv; sv = Object.assign(fresh(), { vol: k.vol, calm: k.calm, num: k.num, lag: k.lag, best: k.best }); paused = false; $('sheet').hidden = true; save(); wake(); go('title'); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (live()) pause(true); else if (eng && sc) eng.still(T()); if (ctx) ctx.suspend(); } else if (ctx && !paused) ctx.resume(); });

  /* ---------------------------------------------------------------- input */
  cv.addEventListener('pointerdown', e => { if (e.button > 0 && e.pointerType === 'mouse' && !(sc.kind === 'ring')) return; e.preventDefault(); if (paused || !sc) return; if (step !== 'title') wake(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* synthetic pointer */ } if (sc.down) sc.down(e.clientX, e.clientY, e.pointerId, e.pointerType, e.timeStamp); if (sc.tap) sc.tap(); });
  cv.addEventListener('pointermove', e => { if (sc && sc.move) sc.move(e.clientX, e.clientY, e.pointerId); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(n, e => { if (sc && sc.up && !paused) sc.up(e.pointerId); });
  for (const n of ['touchend', 'click']) document.addEventListener(n, () => { if (eng && !paused && ctx && ctx.state !== 'running') wake(); }, { passive: true });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  G.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') { if (paused) unpause(); else pause(); return; }
    const a = document.activeElement; if (paused || (a && /BUTTON|INPUT/.test(a.tagName) && (e.key === ' ' || e.key === 'Enter'))) return;
    if (e.repeat) { if (e.key === ' ' || /^Arrow/.test(e.key)) e.preventDefault(); return; }
    if (e.key === 'Tab' || e.key === 'Shift') return;
    if (step !== 'title') wake(); if (sc && sc.key && sc.key(e.key, false, e.timeStamp)) e.preventDefault();
    else if (sc && !live() && sc.kind !== 'intro' && e.key === 'Enter' && sc.kind !== 'card') { const m = $('acts').querySelector('.main'); if (m && !$('ui').hidden) m.click(); }
  });
  G.addEventListener('keyup', e => { if (!paused && sc && sc.key) sc.key(e.key, true, e.timeStamp); });
  G.addEventListener('pagehide', save);   /* the bell on the lathe is kept, cuts and all */
  G.addEventListener('blur', () => { if (sc && sc.kind === 'tune' && sc.up && eng) sc.up(); });

  /* ---------------------------------------------------------------- loop */
  let last = null, slow = 0, frames = [];
  function frame(dt) {
    steer(); if (!paused && sc.tick) sc.tick(dt);
    g.fillStyle = '#0d0c0a'; g.fillRect(0, 0, W, H); sc.draw();
  }
  function loop(ms) {
    const t = ms / 1000, dt = last === null ? 0.016 : Math.min(0.05, t - last); if (last !== null) { frames.push(t - last); if (frames.length > 240) frames.shift(); }
    /* if the machine is struggling, draw fewer pixels rather than fewer frames */
    slow = dt > 0.026 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 50 && cap > 1) { cap = cap > 1.5 ? 1.5 : 1; slow = 0; size(); }
    last = t; frame(dt); requestAnimationFrame(loop);
  }
  size(); go('title');
  if (!SIM) requestAnimationFrame(loop);
  G.RTgame = { get step() { return step; }, get scene() { return sc; }, get save() { return sv; }, get disc() { return disc; }, get engine() { return eng; }, get ctx() { return ctx; }, get paused() { return paused; }, get frames() { return frames; }, get cap() { return cap; }, wall, go,
    sim(dt) { vt += dt; frame(dt); return vt; } };
})(window);
