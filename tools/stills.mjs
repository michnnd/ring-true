// screenshots/*.png, from the real game on a simulated clock. With --thumb it makes thumb.png again too.
import { serve, browser } from '../tests/lib.mjs';
const s = await serve(), b = await browser(), p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto(s.url + '?sim'); await p.evaluate(() => localStorage.clear());
const sim = (n, ring) => p.evaluate(([n, ring]) => { for (let i = 0; i < n; i++) { const z = RTgame.scene; if (ring && z.on) for (const q of z.notes) if (q.hand >= 0 && !q.done && z.rel() >= q.at + ((q.at * 7919) % 1 - 0.45) * 0.07) z.key(q.hand ? 'j' : 'f', false, 0); RTgame.sim(1 / 60); } }, [n, ring]);
const shot = f => p.screenshot({ path: f });
await sim(120); await p.addStyleTag({ content: '#thumb-off{} body.th #acts{display:none} body.th.title h1{font-size:158px} body.th #body p{font-size:38px;margin-top:.7em;max-width:14em} body.th.title.wide #ui{padding-bottom:9vh}' }); await p.evaluate(() => document.body.classList.add('th')); if (process.argv.includes('--thumb')) await shot('thumb.png'); await p.evaluate(() => document.body.classList.remove('th'));
await p.click('#acts button'); await sim(10);
const make = l => p.evaluate(l => { for (const [n, z] of l) { const b = RT.pour(n); if (z !== null) { b.off = z; b.up = b.up.map(() => Math.max(0, z[4]) * 4); } RTgame.save.bells[n] = b; RTgame.save.marks[n] = RT.bellMark(b); } }, l);
await p.evaluate(() => RTgame.go('t3')); await sim(20); await p.evaluate(() => { const z = RTgame.scene; z.key('ArrowDown'); z.key('ArrowDown'); }); await sim(14); await shot('screenshots/1-already-too-low.png');
await p.evaluate(() => RTgame.go('t5')); await sim(20); await p.evaluate(() => RTgame.scene.key(' ')); await sim(66); await shot('screenshots/2-cutting-the-fifth.png');
await make([[1, [0, 0, 0, 0, 0.2]], [2, [0, 6, 9, 9, 7]], [3, [0.3, 0, 0, 0, 0]], [4, [0, 0, 0.4, 0, 0]], [5, [0, 0, 0, 0.5, 0]]]);
await p.evaluate(() => RTgame.go('r6')); await p.evaluate(() => document.querySelector('#acts button').click()); await sim(Math.round(60 * 89.4), true); await shot('screenshots/3-the-last-peal.png');
await sim(60 * 24, true); await p.evaluate(() => RTgame.go('after')); await sim(60 * 9); await shot('screenshots/4-who-was-listening.png');
await b.close(); s.close();
