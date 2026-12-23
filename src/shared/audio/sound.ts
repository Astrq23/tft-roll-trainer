/**
 * Sound effects.
 *
 * Every slot has a built-in synthesized sound (Web Audio, no files needed). Dropping a file named
 * after the slot into `public/sounds/` (e.g. `roll.mp3`, `buy.ogg`, `level_up.wav`) replaces it.
 * Files are probed once, after the first user gesture, and decoded up front so playback is instant.
 */

export const SOUND_SLOTS = [
  "roll",
  "buy",
  "sell",
  "buy_xp",
  "level_up",
  "target_seen",
  "error",
  "countdown",
  "go",
  "time_warning",
  "end",
  "drag",
  "drop",
  "hover",
  "click",
] as const;
export type SoundSlot = (typeof SOUND_SLOTS)[number];

export const SOUND_LABELS: Record<SoundSlot, string> = {
  roll: "Refresh shop",
  buy: "Buy champion",
  sell: "Sell champion",
  buy_xp: "Buy XP",
  level_up: "Level up",
  target_seen: "Target appears",
  error: "Action blocked",
  countdown: "Countdown",
  go: "Start",
  time_warning: "Time running out",
  end: "Session end",
  drag: "Pick up unit",
  drop: "Place unit",
  hover: "Hover shop card",
  click: "Select unit",
};

export interface AudioSettings {
  volume: number; // 0..1
  muted: boolean;
}

const KEY = "rt.audio.v1";
const EXTENSIONS = ["mp3", "ogg", "wav", "m4a"];

function loadSettings(): AudioSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (raw && typeof raw.volume === "number" && typeof raw.muted === "boolean") {
      return { volume: Math.min(1, Math.max(0, raw.volume)), muted: raw.muted };
    }
  } catch {
    /* ignore corrupt settings */
  }
  return { volume: 0.6, muted: false };
}

class SoundManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private files = new Map<SoundSlot, AudioBuffer>();
  private probed = false;
  private settings = loadSettings();
  private listeners = new Set<() => void>();
  private lastPlayed = new Map<SoundSlot, number>();

  getSettings = (): AudioSettings => this.settings;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };

  update(patch: Partial<AudioSettings>) {
    this.settings = { ...this.settings, ...patch };
    localStorage.setItem(KEY, JSON.stringify(this.settings));
    if (this.master) this.master.gain.value = this.effectiveVolume();
    this.listeners.forEach((l) => l());
  }

  hasCustom(slot: SoundSlot) {
    return this.files.has(slot);
  }

  /** Must run inside a user gesture at least once (browser autoplay policy). */
  unlock() {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.effectiveVolume();
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    if (!this.probed) {
      this.probed = true;
      void this.probeFiles();
    }
  }

  play(slot: SoundSlot) {
    if (this.settings.muted || this.settings.volume <= 0) return;
    this.unlock();
    const ctx = this.ctx;
    const out = this.master;
    if (!ctx || !out) return;
    // Rate-limit identical sounds fired in the same instant (e.g. several events in one command).
    const now = performance.now();
    if (now - (this.lastPlayed.get(slot) ?? -1e9) < 35) return;
    this.lastPlayed.set(slot, now);

    const buf = this.files.get(slot);
    if (buf) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(out);
      src.start();
      return;
    }
    SYNTH[slot](ctx, out, ctx.currentTime + 0.005);
  }

  private effectiveVolume() {
    // Perceptual curve: slider position feels linear.
    return this.settings.volume ** 2;
  }

  private async probeFiles() {
    const ctx = this.ctx;
    if (!ctx) return;
    const base = `${import.meta.env.BASE_URL}sounds/`;
    await Promise.all(
      SOUND_SLOTS.map(async (slot) => {
        for (const ext of EXTENSIONS) {
          try {
            const res = await fetch(`${base}${slot}.${ext}`);
            // Dev servers answer unknown paths with index.html: only accept real audio.
            const type = res.headers.get("content-type") ?? "";
            if (!res.ok || !(type.startsWith("audio/") || type.startsWith("application/ogg") || type.startsWith("video/"))) continue;
            const buf = await ctx.decodeAudioData(await res.arrayBuffer());
            this.files.set(slot, buf);
            return;
          } catch {
            /* not found or not decodable: keep the synth */
          }
        }
      }),
    );
    this.listeners.forEach((l) => l());
  }
}

export const sound = new SoundManager();

/* ---------------- Built-in synthesized sounds ---------------- */

type Synth = (ctx: AudioContext, out: AudioNode, t: number) => void;

function tone(ctx: AudioContext, out: AudioNode, t: number, o: { f: number; f2?: number; dur: number; type?: OscillatorType; gain?: number; attack?: number }) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.f, t);
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur);
  const peak = o.gain ?? 0.3;
  const a = o.attack ?? 0.004;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + o.dur + 0.02);
}

let noiseBuf: AudioBuffer | null = null;
function noise(ctx: AudioContext, out: AudioNode, t: number, o: { dur: number; freq: number; freq2?: number; q?: number; gain?: number }) {
  if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = o.q ?? 1.2;
  bp.frequency.setValueAtTime(o.freq, t);
  if (o.freq2) bp.frequency.exponentialRampToValueAtTime(o.freq2, t + o.dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.25, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(bp).connect(g).connect(out);
  src.start(t);
  src.stop(t + o.dur + 0.02);
}

const SYNTH: Record<SoundSlot, Synth> = {
  // Card shuffle: a short filtered swish and a soft click.
  roll: (c, o, t) => {
    noise(c, o, t, { dur: 0.12, freq: 1800, freq2: 5000, q: 0.8, gain: 0.22 });
    tone(c, o, t + 0.05, { f: 520, f2: 780, dur: 0.06, type: "triangle", gain: 0.12 });
  },
  // Coin: two bright partials.
  buy: (c, o, t) => {
    tone(c, o, t, { f: 1318, dur: 0.09, type: "square", gain: 0.06 });
    tone(c, o, t + 0.06, { f: 1975, dur: 0.22, gain: 0.22 });
  },
  sell: (c, o, t) => {
    tone(c, o, t, { f: 1568, dur: 0.08, gain: 0.18 });
    tone(c, o, t + 0.06, { f: 1046, dur: 0.18, gain: 0.18 });
    noise(c, o, t, { dur: 0.08, freq: 6000, gain: 0.06 });
  },
  buy_xp: (c, o, t) => {
    tone(c, o, t, { f: 330, f2: 990, dur: 0.16, type: "triangle", gain: 0.2 });
  },
  level_up: (c, o, t) => {
    [523, 659, 784, 1047].forEach((f, i) => tone(c, o, t + i * 0.07, { f, dur: 0.22, type: "triangle", gain: 0.2 }));
  },
  target_seen: (c, o, t) => {
    tone(c, o, t + 0.04, { f: 1760, dur: 0.12, gain: 0.14 });
    tone(c, o, t + 0.13, { f: 2349, dur: 0.25, gain: 0.14 });
  },
  error: (c, o, t) => {
    tone(c, o, t, { f: 180, dur: 0.07, type: "square", gain: 0.08 });
    tone(c, o, t + 0.09, { f: 150, dur: 0.1, type: "square", gain: 0.08 });
  },
  countdown: (c, o, t) => {
    tone(c, o, t, { f: 880, dur: 0.12, type: "triangle", gain: 0.22 });
  },
  go: (c, o, t) => {
    tone(c, o, t, { f: 1318, dur: 0.45, type: "triangle", gain: 0.25 });
    tone(c, o, t, { f: 659, dur: 0.45, type: "triangle", gain: 0.15 });
  },
  time_warning: (c, o, t) => {
    tone(c, o, t, { f: 1480, dur: 0.06, type: "square", gain: 0.05 });
  },
  drag: (c, o, t) => {
    tone(c, o, t, { f: 420, f2: 620, dur: 0.06, type: "triangle", gain: 0.12 });
  },
  drop: (c, o, t) => {
    tone(c, o, t, { f: 260, f2: 180, dur: 0.08, type: "triangle", gain: 0.18 });
    noise(c, o, t, { dur: 0.05, freq: 1200, gain: 0.08 });
  },
  hover: (c, o, t) => {
    tone(c, o, t, { f: 2400, dur: 0.03, gain: 0.04 });
  },
  click: (c, o, t) => {
    tone(c, o, t, { f: 1100, dur: 0.04, type: "triangle", gain: 0.12 });
  },
  end: (c, o, t) => {
    [784, 659, 523].forEach((f, i) => tone(c, o, t + i * 0.12, { f, dur: 0.3, type: "triangle", gain: 0.2 }));
  },
};
