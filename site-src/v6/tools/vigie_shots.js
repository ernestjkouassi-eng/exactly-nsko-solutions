// NSKO Vigie: screenshots of the real, working globe (public/vigie/) for the homepage's OBJECT 002 section.
// usage: node site-src/v6/tools/vigie_shots.js [OUT_DIR] [PORT]   (then: python3 site-src/v6/tools/media_v6.py vigie)
// Serves public/ itself (film/serve.js), opens /vigie/ in headless Chromium (software WebGL, works offline) and saves
//   vg-globe.png     1920 x 1080, the default globe view, the app's buttons hidden for the shot
//   vg-<layer>.png   1600 x 900, one per view button: planes, ships, satellites, weather
// Nothing is staged or edited: these are the app's own frames. Every layer is Simulated data made by NSKO (the app's
// own chip and Credits say so) and the page labels them the same way.
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const { serve } = require(path.join(__dirname, '../film/serve.js'));
const OUT = path.resolve(process.argv[2] || '/var/tmp/nskofilms/out/vigie_site_shots');
const PORT = +(process.argv[3] || 8802);
const ROOT = path.resolve(__dirname, '../../../public');
const HIDE = '#ui,#word,#sub{visibility:hidden!important}';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await serve(ROOT, PORT);
  const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const shoot = async (w, h, views) => {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.error('pageerror', e.message));
    await page.goto(`http://127.0.0.1:${PORT}/vigie/`, { waitUntil: 'load' });
    await page.waitForTimeout(10000);
    for (const v of views) {
      if (v !== 'Globe') {
        await page.evaluate((v) => [...document.querySelectorAll('#views button')].find((b) => b.textContent.trim() === v).click(), v);
        await page.waitForTimeout(12000);
      }
      await page.addStyleTag({ content: HIDE });
      await page.waitForTimeout(600);
      const f = path.join(OUT, `vg-${v.toLowerCase()}.png`);
      await page.screenshot({ path: f });
      console.log('saved', f, '|', await page.evaluate(() => document.getElementById('credit').textContent.trim()));
    }
    await ctx.close();
  };
  await shoot(1920, 1080, ['Globe']);
  await shoot(1600, 900, ['Planes', 'Ships', 'Satellites', 'Weather']);
  await br.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
