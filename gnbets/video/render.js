// usage: node render.js v|h  -> frames/video-<f>.mp4 (silent, high quality intermediate)
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
eval(fs.readFileSync(path.join(__dirname, 'timeline.js'), 'utf8').replace('window.TL', 'global.TL'));
(async () => {
  const f = process.argv[2]; const START = +(process.argv[3] || 0);  // timeline.js is our own local data file, so eval is safe here
  const [W, H] = f === 'v' ? [1080, 1920] : [1920, 1080];
  const N = Math.round(TL.duration * TL.fps);
  const out = path.join(__dirname, 'frames', START ? `tail-${f}.mp4` : `video-${f}.mp4`);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(TL.fps), '-c:v', 'png', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('PAGEERR', e.message));
  await page.goto('file://' + path.join(__dirname, 'index.html') + '?f=' + f);
  await page.evaluate(() => window.ready);
  const t0 = Date.now();
  for (let i = START; i < N; i++) {
    await page.evaluate(t => window.seek(t), i / TL.fps);
    const buf = await page.screenshot({ type: 'png' });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 100 === 0) console.log(f, i, '/', N, ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  await browser.close();
  console.log('done', out);
})();
