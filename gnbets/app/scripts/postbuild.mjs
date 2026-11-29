// Copy index.html to 404.html so static hosts (Cloudflare Pages) serve the SPA for deep links under /gnbets/.
import { copyFileSync } from 'node:fs'
copyFileSync('dist/index.html', 'dist/404.html')
console.log('postbuild: dist/404.html written')
