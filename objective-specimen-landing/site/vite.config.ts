import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export const BASE = '/preview/objective-specimen-218a3f6a/';
const SITE = 'https://nskosolutions.co.uk';

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    {
      // mirror of the host CSP so local preview proves compliance (no inline scripts, no eval, no CDNs)
      name: 'os-csp-meta',
      apply: 'build',
      transformIndexHtml(html) {
        const csp = [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "font-src 'self'",
          "img-src 'self' data: blob:",
          "media-src 'self' blob:",
          "connect-src 'self' https://rluiyojdvkahfjuugqzt.supabase.co",
          "frame-src 'self'",
          "object-src 'none'",
          "base-uri 'self'",
        ].join('; ');
        return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`);
      },
    },
    {
      name: 'os-og-url',
      transformIndexHtml(html) {
        return html.replace(/__OG_BASE__/g, SITE + BASE);
      },
    },
  ],
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
          if (/node_modules\/three\//.test(id)) return 'three';
          if (/node_modules\/(gsap|lenis)\//.test(id)) return 'scroll';
          return undefined;
        },
      },
    },
  },
});
