// NSKO v6 film: frame capture. Reads the plan written by film_v6.py and shoots every sample of every frame
// through the page's capture API (?capture=1): scroll + window.__seek(t, y, videoT), two animation frames, JPEG q95.
// usage: node capture_v6.js PLAN.json RAW_DIR [--from F] [--to F] [--workers N] [--port P]
//        node capture_v6.js --probe [--port P]   (writes layout_v6.json: the homepage's section tops at 1920x1080,
//                                                 which film_v6.py follows; run it after any change to the page)
// Ports: 8801-8809 only on this machine (another job uses 8821-8829).
// Each frame's samples are written as RAW_DIR/{d|p}FFFF_KK.jpg, then a marker RAW_DIR/FFFF.ok.
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const { serve } = require(path.join(__dirname, 'serve.js'));

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const PROBE = args.includes('--probe');
const planPath = args[0], raw = args[1];
const FROM = +opt('--from', 0), TO = +opt('--to', 1e9), WORKERS = +opt('--workers', 3), PORT = +opt('--port', 8801);
const plan = PROBE ? null : JSON.parse(fs.readFileSync(planPath, 'utf8'));
const ROOT = path.resolve(__dirname, '../../../public');
const VIEWS = {
  desk: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
if (!PROBE) fs.mkdirSync(raw, { recursive: true });

async function openView(br, name) {
  const ctx = await br.newContext(VIEWS[name]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error(`[${name}] pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') console.error(`[${name}] console ${m.text()}`); });
  await page.goto(`http://127.0.0.1:${PORT}/index.html?capture=1`, { waitUntil: 'load' });
  await page.evaluate(() => window.__ready);
  return page;
}

async function worker(br, wi, frames) {
  const pages = {};
  for (const fr of frames) {
    if (!pages[fr.view]) pages[fr.view] = await openView(br, fr.view);
    const page = pages[fr.view];
    const tag = fr.view === 'phone' ? 'p' : 'd';
    for (let k = 0; k < fr.s.length; k++) {
      const [t, y] = fr.s[k];
      // vt: one video clock per film frame, so the motion-blur samples of a frame never mix two video frames
      await page.evaluate(async ([t, y, vt]) => {
        await window.__seek(t, y, vt);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }, [t, y, fr.vt]);
      const out = path.join(raw, `${tag}${String(fr.f).padStart(4, '0')}_${String(k).padStart(2, '0')}.jpg`);
      await page.screenshot({ path: out + '.tmp', type: 'jpeg', quality: 95 });
      fs.renameSync(out + '.tmp', out);
    }
    fs.writeFileSync(path.join(raw, `${String(fr.f).padStart(4, '0')}.ok`), String(fr.s.length));
  }
}

async function probe(br) {
  const page = await openView(br, 'desk');
  const c = await page.evaluate(() => window.__capture);
  const s = Object.assign({}, c.sections, { end: c.docHeight - c.viewport[1] - 154 });
  const out = { measured: new Date().toISOString(), viewport: c.viewport, docHeight: c.docHeight, sections: s, lab: c.pinned.lab, drop: c.pinned.drop };
  fs.writeFileSync(path.join(__dirname, 'layout_v6.json'), JSON.stringify(out, null, 1));
  console.log('layout_v6.json', JSON.stringify(out));
}

(async () => {
  const srv = await serve(ROOT, PORT);
  const br = await chromium.launch();
  if (PROBE) { await probe(br); await br.close(); srv.close(); return; }
  const todo = plan.frames.filter((fr) => fr.f >= FROM && fr.f <= TO);
  // contiguous blocks per worker keep each page's scroll local (cheaper seeks), interleaved by block
  const BLOCK = 6, lists = Array.from({ length: WORKERS }, () => []);
  todo.forEach((fr, i) => lists[Math.floor(i / BLOCK) % WORKERS].push(fr));
  const t0 = Date.now();
  await Promise.all(lists.map((l, i) => worker(br, i, l)));
  console.log(`captured ${todo.length} frames, ${todo.reduce((a, f) => a + f.s.length, 0)} samples in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await br.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
