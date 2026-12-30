# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Stack (migrated to Astro 7, July 2026)

This repository **is the primary, standalone project** and is what deploys to Vercel.
It was migrated from a Vite React SPA to **Astro 7 (static output, no SSR)**.

- The whole site is one React island (`<App client:load page=... />`) mounted by
  every page in `src/pages/` (home, `publications/`, `publications/[slug]`, `work/[slug]`).
  Astro server-renders it to
  static HTML at build time (SEO/AEO/GEO), then hydrates it for the pixel world, sounds
  and the Resume overlay.
- **No SSR / no adapter** — `output: 'static'`. Vercel serves the pre-built `dist/`.
- React 19, Tailwind v3 (via PostCSS), framer-motion 11, ui-sdk (`@ui-sdk/react`, beta) for
  controls with real keyboard/ARIA behaviour (Segmented Control, Collapsible).
- Every internal link ends in `/` (`trailingSlash: 'always'`): pages are folders, and the
  tailnet preview server 404s on slashless folder URLs.
- The legacy Vite SPA lives in `/home/siam/Personal/portfolio` (now stale — do not
  copy from it; work directly in this repo).

## Build & Development Commands

```bash
bun install          # install deps
bun run dev          # Astro dev server (http://localhost:4321)
bun run build        # regenerate SEO files (scripts/generate-seo.mjs) + astro build → dist/
bun run preview      # serve the production build locally
bun run seo:gen      # regenerate public SEO files only
bun run test         # vitest + jsdom: wiring tests and the ui-sdk agent test (src/**/*.test.tsx)
```

Uses Bun locally; Vercel runs `npm run build` on Node 24 (`engines` in package.json; Astro 7 needs Node >=22.23.4, and an older pin fails every deploy). Headers, cache rules and redirects live in vercel.json.

## Git / Deploy Process

Work directly in this repo. Vercel auto-deploys the `main` branch of the GitHub remote to https://ehsiam.me (DNS on Cloudflare).

1. **Images**: WebP only — no PNG/JPG/JPEG (the favicon and app icon PNGs in `public/images/` excepted).
2. **Commit messages**: clean, no `Co-Authored-By: Claude` attribution.
3. `git add -A && git commit -m "…" && git push`.

## Architecture Overview

Astro 7 + React islands + TailwindCSS + Framer Motion.

### Data Flow — single source of truth
- **Content**: JSON in `assets/data/` — `profile.json` (identity/stats), plus skills,
  projects, experience, achievements, publications, testimonials, blog.
- **Types**: `src/data/types.ts`.
- **Content hub**: `src/data/content.ts` imports the JSON and exports typed data +
  filtered subsets (`featuredProjects`, `awards`, …). Components import from here.
- The SAME JSON drives both the UI and the SEO layer, so metadata can never drift.

### Astro structure
```
src/
├── pages/index.astro         # home; fetches open-source stars/PR states at build (loadOpenSource)
├── pages/publications/       # index.astro (/publications/) and [slug].astro (DOI-backed paper pages)
├── pages/work/[slug].astro   # one page per role in experience.json
├── pages/404.astro           # static 404 (noindex)
├── layouts/Layout.astro      # <head>: meta, OG/Twitter, JSON-LD, fonts, favicons, no-JS reveal
├── seo/schema.ts             # builds full JSON-LD @graph + META from content.ts (data-driven)
├── App.tsx                   # picks the home descent or an inner page under a strip of the world
├── world/                    # the pixel world, no React: ramps, scene, render, mount, strip (see DESIGN.md)
├── components/home/          # Descent (home), World (canvas + cats), chrome (Nav, Section, Footer), Detail
│                             #   (work, project, paper, 404), OpenSource, StackActivity, AskOut + AskCat, CommandMenu, Badge,
│                             #   Rows helpers, icons + brandPaths (Simple Icons, CC0)
├── components/Resume.tsx     # CV overlay: #resume, and #resume-print for hq's PDF printer
├── components/ui/            # Icons, ThemeToggle (still used)
├── lib/spill.ts              # the theme button's ink over a view transition (drawing in world/ink.ts)
├── lib/sound.ts              # synthesized Web Audio UI sounds, toggle persisted in localStorage `sound`
├── lib/winter.ts             # winter on/off (Dec to Feb, or the visitor's choice) and the saved snowman
├── lib/haptics.ts            # haptic(): web-haptics presets (rigid, selection, success), touch only
└── data/                     # content.ts (typed JSON hub), opensource.ts, types.ts
scripts/generate-seo.mjs      # prebuild: regenerates public/{robots.txt,sitemap.xml,llms.txt,llms-full.txt}
```

### SEO / AEO / GEO
- `src/seo/schema.ts` → JSON-LD `@graph` (Person, ProfilePage, WebSite, 3× ScholarlyArticle,
  ItemList of projects, ProfessionalService, BreadcrumbList, WebPage) + meta config,
  all generated from `assets/data`. Rendered in `Layout.astro`.
- `scripts/generate-seo.mjs` regenerates `robots.txt`, `sitemap.xml`, `llms.txt`,
  `llms-full.txt` from the same data on every build — keep it in sync when data changes.
- SSR-hidden content: Framer Motion emits `opacity:0` inline until hydration. Layout injects
  an `html.no-js` fallback + inline JS so JS-off visitors and crawlers still see all content.

### Key Libraries and design
- ui-sdk: follow `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` (matches the installed
  version). Its components are unstyled; their CSS is in `index.css` under `[data-slot=...]`,
  and `@layer ui-sdk;` is declared at the top of that file.
- `assets/data/site.json` is hand-kept presentation data: project icons, employer logos and
  links, the quote under the commit grid, the large home projects (`shots`) and the current job's three numbers
  (`feats`, each checked against hq's highlights at build). Facts stay in the hq-generated JSON.
- **Astro 7** static output with `@astrojs/react`. **Framer Motion 11** via `LazyMotion` + `m`
  (strict mode: import `m`, never `motion`).
- **TailwindCSS v3**, shadcn-style HSL tokens in `src/index.css` (`:root` light, `.dark` true
  black). Class dark mode, default dark, `ThemeToggle` saves localStorage `theme`.
- Fonts: Geist (sans), Geist Mono, Instrument Serif (`font-serif`, display titles).
- The home page is a descent through one pixel world (`src/world`, rules in DESIGN.md). Text blocks need
  `data-hollow` so the world clears behind them; `data-world` marks the water line, seabed, pipe and fire.
  `bun scripts/world-shot.ts out.png night|day W H rows [winter]` renders frames without a browser.
- Open source section: `assets/data/opensource.json` is hand-kept (PR numbers, titles, fallback
  stars); `loadOpenSource()` refreshes stars and merged/open state from the GitHub API at build
  (set `GITHUB_TOKEN` to lift the 60 req/h limit) and drops closed-unmerged PRs.
- GitHub activity grid fetches `github-contributions-api.jogruber.de` client-side (CSP allows it).
- Every hover/tap sound goes through `sound.*`; it stays silent until the first user gesture
  and while muted. Haptics only fire on coarse pointers.

### Image Handling
- WebP in `public/images/` (projects/, achievements/, publications/, education/).
- Helpers in `content.ts`: `getProjectImage()`, `getAchievementImage()`, `getPublicationImage()`.
- `descent-night.webp` / `descent-day.webp` are 480x270 stills of the first screen for visitors without
  JavaScript, and `og-image.*` is a capture of the night hero. Redo them when the hero art changes.
