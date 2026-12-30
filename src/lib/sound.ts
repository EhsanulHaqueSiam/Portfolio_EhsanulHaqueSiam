// Tiny synthesized UI sounds (Web Audio, no files), tuned after samworks.vercel.app:
// one short sine tick that glides down, played at different pitches.
// Sound is on by default and the speaker is a plain on/off switch, saved in localStorage `sound`.
// Unless the browser already allows audio on this site, it starts audio only inside a click, tap
// or key press, so hovers stay silent until the first one; the client router (Layout.astro) keeps this module, and its running audio, alive
// across internal links, so that happens once per visit, not once per page.
import { useSyncExternalStore } from 'react';
import type { SnowSound } from '../world/snow';

const KEY = 'sound';
// C major pentatonic: any run of notes from it sounds fine.
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];

let ctx: AudioContext | null = null;
let enabled = true;
let running = false;
let lastTick = 0;
const listeners = new Set<() => void>();
const emit = () => {
  for (const l of listeners) l();
};

function getCtx(): AudioContext | null {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    ctx.addEventListener('statechange', () => {
      running = ctx?.state === 'running';
    });
  }
  return ctx;
}

if (typeof window !== 'undefined') {
  try {
    enabled = localStorage.getItem(KEY) !== 'off';
  } catch {
    /* storage blocked: keep default */
  }
  // iOS Safari only unlocks once something actually plays inside the gesture.
  const types = ['pointerdown', 'pointerup', 'click', 'touchend', 'keydown'] as const;
  const unlock = (e: Event) => {
    if (e instanceof KeyboardEvent && e.key === 'Escape') return;
    const a = getCtx();
    if (!a) return;
    if (a.state !== 'running') a.resume().catch(() => {});
    const blip = a.createBufferSource();
    blip.buffer = a.createBuffer(1, 1, a.sampleRate);
    blip.connect(a.destination);
    blip.start(0);
    if (a.state === 'running') for (const t of types) removeEventListener(t, unlock, true);
  };
  for (const t of types) addEventListener(t, unlock, { capture: true, passive: true });
  // Start at load when the browser already allows audio here (Chrome for sites a visitor often
  // plays sound on, Firefox when autoplay is allowed), so hovers play before any click.
  // Where it doesn't, the context just waits suspended for the first gesture above.
  const policy = (navigator as Navigator & { getAutoplayPolicy?: (t: 'audiocontext') => string }).getAutoplayPolicy;
  if (enabled && (!policy || policy.call(navigator, 'audiocontext') === 'allowed')) getCtx()?.resume().catch(() => {});
}

function live(): AudioContext | null {
  // The plain version (lib/plain.ts) is silent.
  return enabled && running && !document.documentElement.hasAttribute('data-plain') ? ctx : null;
}

function tone(freq: number, dur: number, gain: number, glide = 0.8) {
  const a = live();
  if (!a) return;
  const t = a.currentTime;
  const osc = a.createOscillator();
  const amp = a.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * glide, t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.01);
}

let noise: AudioBuffer | null = null;
/** A short burst of filtered noise that slides from `from` to `to` Hz: snow under a hand. */
function grain(from: number, to: number, dur: number, gain: number, q: number, type: BiquadFilterType = 'bandpass') {
  const a = live();
  if (!a) return;
  if (!noise) {
    noise = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = a.currentTime;
  const src = a.createBufferSource();
  const filter = a.createBiquadFilter();
  const amp = a.createGain();
  src.buffer = noise;
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(amp).connect(a.destination);
  src.start(t, Math.random(), dur);
}

/** Playing with the snow (world/snow.ts). */
const snowSounds: Record<SnowSound, (notes: number) => void> = {
  crunch: () => {
    const f = 900 + Math.random() * 1500;
    grain(f, f, 0.055, 0.12, 2.6);
  },
  pat: () => {
    grain(420, 200, 0.09, 0.22, 0.9);
    tone(150, 0.09, 0.1, 0.6);
  },
  splat: () => {
    grain(1500, 300, 0.16, 0.24, 0.7);
    tone(190, 0.1, 0.1, 0.4);
  },
  crack: () => {
    grain(4200, 4200, 0.05, 0.28, 5);
    tone(2300, 0.07, 0.03, 0.65);
  },
  burst: () => grain(1800, 160, 0.6, 0.24, 0.5),
  hiss: () => grain(5200, 1800, 0.9, 0.1, 0.5, 'highpass'),
  plop: () => tone(420, 0.2, 0.1, 0.3),
  whoosh: () => grain(500, 2200, 0.26, 0.08, 0.8),
  meow: () => sound.meow(),
  chime: (notes) => {
    for (let i = 0; i < notes; i++) setTimeout(() => tone(SCALE[i * 2], 0.34, 0.04, 0.995), i * 85);
  },
};

export const sound = {
  snow: (what: SnowSound, notes = 1) => snowSounds[what](notes),
  /** The hover tick. Rate-limited so sweeping down a list doesn't buzz. */
  tick: () => {
    const now = performance.now();
    if (now - lastTick < 45) return;
    lastTick = now;
    tone(1000, 0.045, 0.06);
  },
  /** A firmer, lower tick for presses. */
  click: () => tone(640, 0.06, 0.08, 0.75),
  /** The tick pitched to the i-th note, for rows of chips and the dock. */
  note: (i: number) => {
    const now = performance.now();
    if (now - lastTick < 45) return;
    lastTick = now;
    tone(SCALE[((i % SCALE.length) + SCALE.length) % SCALE.length], 0.09, 0.05, 0.9);
  },
  /** Opening rises, closing falls. */
  open: (isOpen: boolean) => tone(isOpen ? 760 : 560, 0.07, 0.06, isOpen ? 1.25 : 0.8),
  /** A tiny synthesized meow for the hidden cats: a quick rise, then a longer fall. */
  meow: () => {
    const a = live();
    if (!a) return;
    const t = a.currentTime;
    const osc = a.createOscillator();
    const amp = a.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, t);
    osc.frequency.linearRampToValueAtTime(980, t + 0.07);
    osc.frequency.exponentialRampToValueAtTime(540, t + 0.32);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(0.05, t + 0.04);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    osc.connect(amp).connect(a.destination);
    osc.start(t);
    osc.stop(t + 0.36);
  },
  /** The ink switch: a wet rush with drips, falling in pitch for night and rising for day. */
  ink: (toNight: boolean) => {
    if (toNight) grain(1100, 160, 1.3, 0.16, 0.7);
    else grain(200, 1500, 1.3, 0.1, 0.7);
    const drips = toNight ? [520, 430, 350, 270] : [270, 350, 430, 520];
    drips.forEach((f, i) => {
      setTimeout(() => tone(f, 0.13, 0.06, 0.45), 60 + i * 230);
    });
  },
  /** Soft filtered-noise sweep for the theme reveal. */
  whoosh: () => {
    const a = live();
    if (!a) return;
    const len = Math.ceil(a.sampleRate * 0.45);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource();
    const filter = a.createBiquadFilter();
    const amp = a.createGain();
    const t = a.currentTime;
    src.buffer = buf;
    filter.type = 'bandpass';
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(400, t);
    filter.frequency.exponentialRampToValueAtTime(2400, t + 0.4);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(0.05, t + 0.08);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    src.connect(filter).connect(amp).connect(a.destination);
    src.start(t);
  },
};

/** The speaker button's click: on becomes off, off becomes on. */
export function toggleSound() {
  enabled = !enabled;
  try {
    localStorage.setItem(KEY, enabled ? 'on' : 'off');
  } catch {
    /* storage blocked: still applies for this visit */
  }
  emit();
  if (enabled) {
    getCtx()
      ?.resume()
      .then(() => {
        running = true; // statechange may land after this
        tone(880, 0.08, 0.07, 1.25);
      })
      .catch(() => {});
  }
}

/** Whether sound is on (the saved choice, not whether the browser has unlocked audio yet). */
export function useSoundOn(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => enabled,
    () => true,
  );
}
