---
name: Ehsanul Haque Siam Portfolio
description: One pixel world, from the moon to a campfire, that you scroll down through. Depth is time. Night is the dark theme, day is the light theme.
colors:
  page-night: "#000000"
  text-night: "#ffffff"
  page-day: "#ffffff"
  text-day: "#0a0e1a"
  sea-night: "#7be9ee"
  sea-day: "#0a5a70"
  merged-night: "#a78bfa"
  merged-day: "#5b31c4"
  ember: "#f0a13a"
typography:
  display:
    fontFamily: "Instrument Serif, Georgia, serif"
    fontSize: "72-188px (name) / 46-88px (block title) / 25-36px (item title)"
    fontWeight: 400
    lineHeight: 0.86-1.1
  body:
    fontFamily: "Geist Variable, Geist, system-ui, sans-serif"
    fontSize: "15-20px"
    lineHeight: 1.5
  label:
    fontFamily: "Geist Mono Variable, Geist Mono, ui-monospace, monospace"
    fontSize: "13px"
spacing:
  edge: "clamp(20px, 7vw, 120px)"
  gap: "46vh between blocks, 40vh on phones"
  world-pixel: "5px from 1700px wide, 4px from 820px, 3px below"
---

# Design System: Ehsanul Haque Siam Portfolio

## 1. Overview

The home page is a descent. It opens on the night sky over a waterfall, goes down the cliff, under
water, across the seabed, through bedrock, and ends at a campfire in a cave. The deeper you are,
the older the work: 2026 on the cliff and in the shallows, 2025 in the deep, 2024 at the green
pipe, 2022 on the seabed by a drowned AIUB globe building. Siam's cat makes the trip with you.

**The three rules that make it work**
- **Text always wins.** Every text block carries `data-hollow`; the world goes to page color behind
  it with a dithered edge. No panels, cards or scrims.
- **One world, two times of day.** Night and day share every shape. Only the color table changes.
- **Everything is drawn in one pixel grid.** No smooth gradients, blur, glow filters or rounded
  corners. Picture corners are cut in steps (`.notch`).

## 2. The world (`src/world/`)

- `ramps.ts`: a pixel is one byte, `material << 4 | level`. Level 0 is page color in every material,
  9 is brightest. A theme is a table over those bytes. To add a thing, add or reuse a material and
  give it a night and a day ramp.
- `scene.ts`: everything that does not move, built from a `Layout` (where the page puts the water
  line, seabed, fire, pipe and text). Rows are made in 64-row chunks when they first scroll in.
- `render.ts`: one frame: backdrop, sky, sea, camp, lantern, cat. Pure arithmetic on byte buffers.
- `mount.ts`: ties a canvas to the page. Idles at 15fps, redraws at once on scroll, stops when
  hidden, off screen or in a background tab.
- `snow.ts`, `snowart.ts`, `letters.ts`: the winter snow: how it moves, how it is drawn, and the
  letter tops it settles on.
- `ink.ts`: the ink of the theme switch: when each world pixel gets wet, and one frame of it.
- `strip.ts`: inner pages open on a band of the same world at their subject's year (`depthOf`).
- `bun scripts/world-shot.ts out.png day 360 225 0,700,0.999` renders frames to a PNG with no
  browser. Use it to check art changes in both themes and at phone width (130 281). A last argument
  of `winter` puts it under snow.

The page tells the world where things are: `data-world="pool|bed|pipe|fire"`, `data-hollow` (full)
and `data-hollow="quiet"` (captions on open water: dims the scenery and keeps creatures off).

**True things in the scenery:** the moon shows tonight's real phase. The dome is AIUB's.

### Winter

From December to February (`lib/winter.ts`, `data-winter` on `<html>`), and whenever a visitor turns
it on in ⌘K, the same shapes get colder ramps, snow on every upward edge, icicles, frozen falls and
an ice sheet on the pool. Fireflies, butterflies and the rainbow wait for spring.

On the home page the snow is a toy. Drag it to roll a ball, which takes the snow it crosses and
leaves a bare track. Two balls stacked make a snowman whose face follows the pointer, a third gives
him a scarf, a fourth brings him down in a heap. The red hat on the left makes him talk and throw
back. The cat, the moon, the falls (five cracks), the pool and the campfire all react to snowballs.
A snowman is still there on the next visit.

- Snow uses levels 10 to 14 (`SNOW` in `ramps.ts`), which no scenery may use.
- A touch rolls snow only when it starts along the snow, or picks up something loose. Every other
  touch scrolls.
- What the snowman says is true (`data/snowman.ts`), and his bubble never covers the hero text.
- ⌘K builds one for anyone who can't drag.

## 3. Color

Tokens are HSL triplets in `src/index.css` (`:root` day, `.dark` night). Night is the default.
Interface color carries meaning only: `sea` for dates and places, `merged` for merged pull
requests, `signal-success` for open to work, the ember underline for the email at the campfire.
One exception is a joke: `crush` pink belongs to the "hours spent talking to girls" grid (its legend, the
dialog it opens, and a day someone asked Siam out from), and to nothing else.
Everything else colorful belongs to the world.

## 4. Type

Instrument Serif for names and titles, never bold. Geist for text at 15px or more. Geist Mono for
years, counts and repo slugs. No uppercase labels and no small line above a title: dates go under it.

## 5. Components

- **Nav:** fixed; page color fades in behind it after the first 40px (always, on inner pages).
- **Theme button** (`ThemeToggle`, `lib/spill.ts`): ink bursts out of it, black for night and white for day,
  tears scraps off the old page and leaves the new one where it dries. A second press skips to the end. ⌘K uses a plain circle.
- **Years** (`Gauge`): the current year on the right edge; hover or focus shows all six as links.
- **Cat:** sits on the lip, rides the falls in a barrel, dives in a bubble, sleeps by the fire. It is
  a button that tells one true fact per click (`data/catFacts.ts`).
- **Hidden cats** (`lib/cats.ts`): six. Three are in the dark of the home page and show only inside
  the pointer's light; the others are on a paper's card, on the 404 and behind "cat" in ⌘K.
- **PixelImage:** pictures arrive as big pixels and sharpen once. Wide pictures sit on a `matte`.
- **Open source:** ui-sdk Collapsible per repo, stars from GitHub at build.
- **Girls grid** (`GirlsGrid`): the commit grid again, all empty, between the commits and the quote so the
  quote is its punchline. Each day has its own excuse (`data/girls.ts`). A click (or
  "Help fix this") opens `AskOut`: how late you are for that day, a guess at
  who is asking from their name (`lib/names.ts`) or three questions, worked out in the browser, never sent and
  never binding, then a pull request that asks Siam out for
  girls (their own email app sends it) and a no-boys-allowed sign with a bouncer cat for boys, who can
  become a wingman. The cat acts out every step on a ledge at the top (`AskCat.tsx`). Hidden in the
  plain version.
- **All projects:** the rest of the projects wait in the HTML behind one button.
- **⌘K menu, CV overlay, sound, haptics, badge on a lanyard:** as before.
- **Plain version** (`lib/plain.ts`, footer and ⌘K): the same page with no world, motion or sound.

## 6. Motion

- The world is the motion. Interface motion stays under 250ms, transform and opacity only. The
  theme button's ink (1.7s) is the one exception.
- Clicking empty scenery splashes above water and bubbles below it.
- `prefers-reduced-motion`: the world is a still that redraws on scroll, and the snow lies still. No JavaScript: a still
  image of the first screen (`public/images/descent-*.webp`).

## 7. Do and don't

- **Do** give any new text on the home page `data-hollow`, then check contrast in both themes.
- **Do** keep facts in `assets/data` (from hq); `site.json` only picks and words them. A number in
  `feats` that no longer matches hq fails the build.
- **Don't** add rounded cards, pills, blur, or a second accent color.
- **Don't** let big creatures cross text: give them a row from `scene.lane()`.
