// Plays the whole game in real time with real touches, clicks and keys, and checks nothing breaks.
// node tests/play.mjs [phone|tablet|desktop|bad|all] [folder for pictures]
import assert from 'node:assert/strict'; import { serve, browser, watch } from './lib.mjs';
const want = process.argv[2] || 'all', dir = process.argv[3];
const RUNS = { phone: { w: 390, h: 844, by: 'touch', touch: true }, tablet: { w: 820, h: 1180, by: 'mouse' }, desktop: { w: 1440, h: 900, by: 'keys' }, bad: { w: 390, h: 844, by: 'touch', touch: true, bad: true } };
const nap = ms => new Promise(r => setTimeout(r, ms)); const s = await serve(), b = await browser(); let failed = 0;
for (const [name, o] of Object.entries(RUNS)) {
  if (want !== 'all' && !want.split(',').includes(name)) continue;
  const c = await b.newContext({ viewport: { width: o.w, height: o.h }, hasTouch: !!o.touch, isMobile: !!o.touch, deviceScaleFactor: o.touch ? 2 : 1 }), p = await c.newPage(), errors = watch(p), t00 = Date.now(), cdp = await c.newCDPSession(p);
  let id = 0; const pics = new Set(), log = m => console.log(`[${name} ${((Date.now() - t00) / 1000).toFixed(0)}s] ${m}`);
  const shot = async x => { if (dir && !pics.has(x)) { pics.add(x); await p.screenshot({ path: `${dir}/${name}-${x}.png` }); } };
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id }] });
  const downAt = (x, y) => o.by === 'touch' ? touch('touchStart', x, y) : p.mouse.move(x, y).then(() => p.mouse.down());
  const upAt = (x, y) => o.by === 'touch' ? touch('touchEnd', x, y) : p.mouse.up();
  /* the layout must hold in every scene: nothing off screen, no text over a button */
  const layout = async where => { const bad = await p.evaluate(() => { const out = [], vw = innerWidth, vh = innerHeight; const vis = e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed'; const box = [...document.querySelectorAll('#ui h1, #ui p, #ui button, #menu')].filter(e => vis(e) && e.getClientRects().length && e.textContent.trim()).map(e => { if (e.tagName === 'BUTTON') return [e, e.getBoundingClientRect()]; const r = document.createRange(); r.selectNodeContents(e); return [e, r.getBoundingClientRect()]; }); for (const [e, r] of box) if (r.left < 0 || r.top < 0 || r.right > vw + 0.5 || r.bottom > vh + 0.5) out.push('off screen: ' + e.textContent.slice(0, 40)); for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++) { const a = box[i][1], q = box[j][1]; const over = Math.min(a.right, q.right) - Math.max(a.left, q.left) > 2 && Math.min(a.bottom, q.bottom) - Math.max(a.top, q.top) > 2; if (over) out.push('overlap: ' + box[i][0].textContent.slice(0, 30) + ' / ' + box[j][0].textContent.slice(0, 30)); } for (const e of document.querySelectorAll('#ui button, #menu')) if (vis(e) && e.getClientRects().length && e.getBoundingClientRect().height < 44) out.push('small button: ' + e.textContent); if (document.documentElement.scrollWidth > vw) out.push('page wider than the screen'); return out; }); for (const x of bad) errors.push(where + ': ' + x); };
  const st = () => p.evaluate(() => { const g = RTgame, z = g.scene; return { step: g.step, kind: z.kind, n: z.n || +g.step[1], on: z.on }; });
  const button = async re => { const l = p.locator('#acts button', { hasText: re }).first(); await l.waitFor({ timeout: 20000 }); await layout((await st()).step); o.touch ? await l.tap() : await l.click(); };
  const ringXY = k => p.evaluate(k => { const d = RTgame.disc, r = RT.draw.RADII[k] * d.R; return [d.cx + r * Math.cos(2.4), d.cy + r * Math.sin(2.4)]; }, k);
  const beat = k => p.evaluate(k => RT.beat(RTgame.scene.bell, k), k);
  const reach = async k => { if (o.by !== 'keys') return; for (let i = 0; i < 9; i++) { const x = await p.evaluate(() => [RTgame.scene.sel, RTgame.scene.open.slice().sort()]); if (x[0] === k) return; await p.keyboard.press(x[1].indexOf(k) > x[1].indexOf(x[0]) ? 'ArrowUp' : 'ArrowDown'); await nap(120); } };
  const hold = async (k, stop, max = 9000) => { const [x, y] = o.by === 'keys' ? [] : await ringXY(k); await reach(k); if (o.by === 'keys') await p.keyboard.down(' '); else await downAt(x, y); const t = Date.now(); while (Date.now() - t < max) { if (await p.evaluate(stop, k)) break; await nap(12); } if (o.by === 'keys') await p.keyboard.up(' '); else await upAt(x, y); await nap(80); };
  const tuneBell = async n => {
    if (o.bad) { if (n === 1) { await hold(4, k => RT.beat(RTgame.scene.bell, k) < -4); await nap(300); await shot('overshoot'); await layout('overshoot'); } if (n === 3) { await hold(0, k => RT.beat(RTgame.scene.bell, k) < -5); await button(/^Bring the rest/); await nap(300); await shot('lowered'); } if (n === 5) await hold(4, () => false, 4200); if (n === 2 || n === 4) await hold(3, () => false, 700); await button(/^Hang it/); return; }
    for (let round = 0; round < 14; round++) {
      const z = await p.evaluate(() => ({ open: RTgame.scene.open, hz: [0, 1, 2, 3, 4].map(k => RT.beat(RTgame.scene.bell, k)) }));
      const todo = [4, 3, 1, 2, 0].filter(k => z.open.includes(k) && z.hz[k] > 0.4);
      if (!todo.length) { if (z.hz.some(h => h < -0.45)) { await button(/^Bring the rest/); await nap(200); await shot('t' + n + 'b'); continue; } break; }
      for (const k of todo) for (let i = 0; i < 12 && (await beat(k)) > 0.3; i++) {
        if (n === 5) { await p.waitForFunction(() => { const s = RTgame.scene; return s.seamGap > 0.6; }); }
        const big = (await beat(k)) > 1.6; const p1 = hold(k, big ? k => RT.beat(RTgame.scene.bell, k) < 1.1 || RTgame.scene.seamGap < 0.42 : k => RT.beat(RTgame.scene.bell, k) < 0.22 || RTgame.scene.seamGap < 0.42); if (round === 0 && i === 0 && k === todo[0]) { await nap(1300); await shot('t' + n); } await p1; }
    }
    await nap(400); await shot('t' + n + 'c'); await layout('t' + n); await button(/^Hang it$/);
  };
  const ringPiece = async n => {
    await nap(300); await shot('r' + n + 'a'); if (n < 5) { await button(/^As poured/); await nap(500); await shot('r' + n + 'p'); await button(/^As you left it/); await nap(500); } await button(/^Take the rope/); let last = -1, quiet = 0, paused = false; const cx = await p.evaluate(() => RTgame.disc.cx);
    for (;;) {
      const z = await p.evaluate(() => { const s = RTgame.scene; if (!s.on) return null; const t = s.rel(), q = s.notes.find(q => q.hand >= 0 && !q.done && q.at > t - 0.05); return { t, at: q ? q.at : null, hand: q ? q.hand : 0, i: q ? s.notes.indexOf(q) : -1 }; });
      if (!z) break; if (z.t > 11 && z.t < 12.4) await shot('r' + n + 'b'); if (n === 6 && z.t > 60) await shot('r6c'); if (n === 6 && z.t > 88) await shot('r6e'); if (n === 6 && z.t > 95) { await shot('r6f'); if (!pics.has('chk')) { pics.add('chk'); await layout('r6 end'); } }
      if (o.bad && n === 2 && !paused && z.t > 6) { paused = true; await p.locator('#menu').tap(); await nap(500); await shot('menu'); await p.locator('#o-go').tap(); await nap(300); continue; }
      if (z.at === null) { await nap(100); continue; }
      const wait = z.at - z.t; if (wait > 0.25) { await nap(Math.min(120, (wait - 0.2) * 1000)); continue; }
      const slip = o.bad ? (Math.random() - 0.5) * 0.4 : (Math.random() - 0.5) * 0.05; await nap(Math.max(0, (wait + slip) * 1000 - 3)); if (z.i === last && !o.bad) { await nap(10); continue; } last = z.i;
      if (o.bad && Math.random() < 0.35) { await nap(150); continue; }
      const x = z.hand ? o.w * 0.85 : o.w * 0.15, y = o.h * 0.8;
      if (o.by === 'keys') await p.keyboard.press(z.hand ? 'j' : 'f'); else { await downAt(x, y); await upAt(x, y); }
    }
    const m = await p.evaluate(() => RTgame.save.marks['r' + RTgame.scene.n]); log(`rang ${n}: ${JSON.stringify(m)}`); await nap(200); await shot('r' + n + 'd'); if (!o.bad) { assert.ok(m.mark >= 75, 'a steady ringer should score well: ' + m.mark); assert.ok(m.missed <= 2); } await button(/^Go on/);
  };
  try {
    await p.goto(s.url); await nap(500); await shot('title'); const t = Date.now(); await button(/^Begin/); await p.waitForFunction(() => RTgame.engine && RTgame.engine.live.size > 0 && RTgame.ctx.state === 'running', null, { timeout: 5000 }); log(`first sound ${Date.now() - t} ms after Begin`); assert.ok(Date.now() - t < 5000);
    for (let i = 0; i < 1; i++) { await nap(700); if (i === 0) await shot('intro'); const [x, y] = await p.evaluate(() => [RTgame.disc.cx, innerHeight * 0.6]); if (o.by === 'keys') await p.keyboard.press(' '); else { await downAt(x, y); await upAt(x, y); } } await nap(300); await shot('intro2'); await button(/first one/);
    for (;;) {
      const z = await st(); if (z.kind === 'card') { await nap(300); await shot('c' + z.n); await button(/lathe/); }
      else if (z.kind === 'up') { await nap(1500); await shot('h5'); await button(/^As poured/); await nap(900); await shot('h5p'); await button(/^Go on/); }
      else if (z.kind === 'tune' && z.n < 6) { await tuneBell(z.n); log(`bell ${z.n}: mark ${await p.evaluate(n => RTgame.save.marks[n], z.n)}, ${JSON.stringify(await p.evaluate(n => RTgame.save.bells[n].off.map(x => +x.toFixed(1)), z.n))} cents`); }
      else if (z.kind === 'tune') { await nap(300); await shot('t6'); if (o.bad) { await hold(0, () => RTgame.scene.bell.split < 1.5); await shot('t6part'); } if (name === 'tablet') { await hold(0, () => RTgame.scene.bell.split <= 0, 12000); await nap(300); await shot('t6cut'); } await button(/^Hang it/); }
      else if (z.kind === 'ring') await ringPiece(z.n); else if (z.kind === 'after') { await p.locator('#acts button', { hasText: 'peal board' }).waitFor({ timeout: 20000 }); await nap(400); await shot('after'); log(await p.evaluate(() => document.getElementById('body').innerText.replace(/\n+/g, ' | '))); await button(/peal board/); } else break;
    }
    assert.equal((await st()).step, 'end'); await nap(400); await shot('end'); await p.evaluate(() => { document.getElementById('board').scrollTop = 9999; }); await nap(200); await shot('end2');
    const f = await p.evaluate(() => { const a = RTgame.frames.slice().sort((x, y) => x - y); return [a[a.length >> 1], a[Math.floor(a.length * 0.95)], RTgame.cap]; }); log(`frame time median ${(f[0] * 1000).toFixed(1)} ms, 95% ${(f[1] * 1000).toFixed(1)} ms, resolution cap ${f[2]}`);
    /* saved: a reload offers to go on, and lands on the board */
    await p.reload(); await nap(300); await button(/^Go on/); assert.equal((await st()).step, 'end');
    if (o.bad) { /* nothing is a dead end: pour a bell again from the board, and leave the tab in the middle of a peal */
      await p.locator('#board td button').nth(1).tap(); assert.equal((await st()).step, 't2'); await hold(4, k => RT.beat(RTgame.scene.bell, k) < 0.3); await button(/^Hang it/); assert.equal((await st()).step, 'r6'); await button(/^Take/); await nap(3500);
      await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); assert.ok(await p.evaluate(() => RTgame.paused)); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); }); await p.locator('#o-go').tap(); await nap(2500); assert.equal(await p.evaluate(() => RTgame.ctx.state), 'running'); assert.ok(await p.evaluate(() => RTgame.scene.on)); }
  } catch (e) { errors.push('stopped: ' + e.message.split('\n')[0] + ' at ' + JSON.stringify(await st().catch(() => ''))); if (dir) await p.screenshot({ path: `${dir}/${name}-FAILED.png` }).catch(() => {}); }
  const u = [...new Set(errors)]; failed += u.length; log(u.length ? 'PROBLEMS\n  ' + u.join('\n  ') : 'finished, no console errors, no layout faults'); await c.close();
}
await b.close(); s.close(); process.exit(failed ? 1 : 0);
