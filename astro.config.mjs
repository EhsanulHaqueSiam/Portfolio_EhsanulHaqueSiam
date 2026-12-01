import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// https://astro.build/config
// Fully static output (SSG) — no SSR, no adapter: Vercel serves dist/ as-is.
//
// NOTE on CSP: Astro's `security.csp` (hash-based) was evaluated and does NOT
// work here — the island runtime injects an inline <style>, whose hash makes
// browsers ignore 'unsafe-inline', which in turn blocks the SSR'd style=""
// attributes (Framer Motion initial states, bento grid-area). The CSP
// therefore lives in vercel.json as a response header.
export default defineConfig({
  site: 'https://ehsiam.me',
  output: 'static',
  // Pages are folders (work/aiub/index.html), so every internal link ends in a slash.
  trailingSlash: 'always',
  integrations: [react()],
  build: {
    // Emit hashed assets under /_astro/ (matched by vercel.json cache headers)
    assets: '_astro',
    inlineStylesheets: 'auto',
  },
  vite: {
    build: {
      // Keep bundles lean; Vercel serves Brotli at the edge
      cssMinify: true,
      rollupOptions: {
        output: {
          // Long-lived vendor chunks: content edits re-hash only the app
          // chunk, so returning visitors keep motion/react-dom cached.
          manualChunks(id) {
            if (id.includes('framer-motion')) return 'motion';
          },
        },
      },
    },
  },
});
