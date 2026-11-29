// usage: node stills.js v|h t1 t2 ...
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const [f, ...ts] = process.argv.slice(2);
  const [W, H] = f === 'v' ? [1080, 1920] : [1920, 1080];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('PAGEERR', e.message));
  await page.goto('file://' + path.join(__dirname, 'index.html') + '?f=' + f);
  await page.evaluate(() => window.ready);
  for (const t of ts) {
    await page.evaluate(t => window.seek(t), +t);
    await page.screenshot({ path: path.join(__dirname, 'stills', `${f}-${t}.png`) });
  }
  await browser.close();
})();
