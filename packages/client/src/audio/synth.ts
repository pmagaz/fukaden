/**
 * Sounds synthesised with the Web Audio API: for everything without a recording (samples.ts), and
 * while a recording is not loaded. A few oscillators and filtered noise with short envelopes.
 */
export type SoundName =
  | 'draw'
  | 'play'
  | 'summon'
  | 'spell'
  | 'attack'
  | 'damage'
  | 'heal'
  | 'shield'
  | 'death'
  | 'freeze'
  | 'silence'
  | 'heroPower'
  | 'turnStart'
  | 'click'
  | 'win'
  | 'lose'
  | 'burn'
  | 'slash'
  | 'arrow'
  | 'star'
  | 'clash'
  | 'trap'
  | 'trapSet'
  | 'smoke'
  | 'victory'
  // Recorded only.
  | 'intro'
  | 'modeSelection'
  | 'classSelection'
  | 'coin'
  | 'swordAttack'
  | 'heroKatana'
  | 'slashHeavy'
  | 'stab'
  | 'damageHeavy'
  | 'bloodHero'
  | 'bloodMinion';

type Recipe = (ctx: AudioContext, out: AudioNode, t: number) => void;

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

const noiseCache = new WeakMap<AudioContext, AudioBuffer>();

function envelope(
  ctx: AudioContext,
  out: AudioNode,
  t: number,
  peak: number,
  attack: number,
  decay: number,
): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(out);
  return g;
}

function tone(
  ctx: AudioContext,
  out: AudioNode,
  t: number,
  opts: {
    type?: OscillatorType;
    from: number;
    to?: number;
    peak?: number;
    attack?: number;
    decay: number;
  },
): void {
  const osc = ctx.createOscillator();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.from, t);
  if (opts.to)
    osc.frequency.exponentialRampToValueAtTime(opts.to, t + (opts.attack ?? 0.005) + opts.decay);
  const g = envelope(ctx, out, t, opts.peak ?? 0.3, opts.attack ?? 0.005, opts.decay);
  osc.connect(g);
  osc.start(t);
  osc.stop(t + (opts.attack ?? 0.005) + opts.decay + 0.05);
}

function noise(
  ctx: AudioContext,
  out: AudioNode,
  t: number,
  opts: {
    filter: BiquadFilterType;
    from: number;
    to?: number;
    q?: number;
    peak?: number;
    attack?: number;
    decay: number;
  },
): void {
  let buf = noiseCache.get(ctx);
  if (!buf) {
    buf = noiseBuffer(ctx);
    noiseCache.set(ctx, buf);
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = opts.filter;
  f.Q.value = opts.q ?? 1;
  f.frequency.setValueAtTime(opts.from, t);
  if (opts.to)
    f.frequency.exponentialRampToValueAtTime(opts.to, t + (opts.attack ?? 0.005) + opts.decay);
  const g = envelope(ctx, out, t, opts.peak ?? 0.3, opts.attack ?? 0.005, opts.decay);
  src.connect(f).connect(g);
  src.start(t, Math.random() * 0.5);
  src.stop(t + (opts.attack ?? 0.005) + opts.decay + 0.05);
}

const notes = (
  ctx: AudioContext,
  out: AudioNode,
  t: number,
  freqs: number[],
  step: number,
  type: OscillatorType = 'triangle',
) =>
  freqs.forEach((f, i) =>
    tone(ctx, out, t + i * step, { type, from: f, peak: 0.18, attack: 0.01, decay: step * 2.5 }),
  );

export const RECIPES: Partial<Record<SoundName, Recipe>> = {
  draw: (c, o, t) =>
    noise(c, o, t, {
      filter: 'bandpass',
      from: 1800,
      to: 4200,
      q: 1.5,
      peak: 0.42,
      attack: 0.03,
      decay: 0.12,
    }),
  play: (c, o, t) =>
    noise(c, o, t, {
      filter: 'bandpass',
      from: 700,
      to: 2600,
      q: 1.2,
      peak: 0.99,
      attack: 0.04,
      decay: 0.16,
    }),
  summon: (c, o, t) => {
    tone(c, o, t, { from: 140, to: 48, peak: 0.45, decay: 0.22 });
    noise(c, o, t, { filter: 'lowpass', from: 900, to: 200, peak: 0.25, decay: 0.15 });
  },
  spell: (c, o, t) => {
    notes(c, o, t, [784, 988, 1319], 0.05, 'sine');
    noise(c, o, t, {
      filter: 'highpass',
      from: 3000,
      to: 6000,
      peak: 0.06,
      attack: 0.05,
      decay: 0.25,
    });
  },
  attack: (c, o, t) =>
    noise(c, o, t, {
      filter: 'bandpass',
      from: 500,
      to: 1800,
      q: 2,
      peak: 1.43,
      attack: 0.05,
      decay: 0.1,
    }),
  damage: (c, o, t) => {
    noise(c, o, t, { filter: 'lowpass', from: 2200, to: 300, peak: 0.35, decay: 0.12 });
    tone(c, o, t, { type: 'square', from: 190, to: 70, peak: 0.12, decay: 0.12 });
  },
  heal: (c, o, t) => notes(c, o, t, [523, 659, 784], 0.07, 'sine'),
  shield: (c, o, t) => {
    tone(c, o, t, { type: 'triangle', from: 1480, peak: 0.16, decay: 0.35 });
    tone(c, o, t + 0.01, { type: 'sine', from: 2220, peak: 0.08, decay: 0.3 });
  },
  death: (c, o, t) => {
    tone(c, o, t, { type: 'sawtooth', from: 320, to: 70, peak: 0.16, attack: 0.02, decay: 0.38 });
    noise(c, o, t, {
      filter: 'lowpass',
      from: 1200,
      to: 150,
      peak: 0.3,
      attack: 0.02,
      decay: 0.35,
    });
  },
  freeze: (c, o, t) => {
    noise(c, o, t, { filter: 'highpass', from: 5000, to: 9000, peak: 0.09, decay: 0.3 });
    notes(c, o, t, [1760, 2349], 0.04, 'sine');
  },
  silence: (c, o, t) =>
    tone(c, o, t, { type: 'sine', from: 600, to: 200, peak: 0.21, attack: 0.02, decay: 0.3 }),
  heroPower: (c, o, t) => {
    tone(c, o, t, { type: 'square', from: 880, to: 1760, peak: 0.18, decay: 0.12 });
    noise(c, o, t, { filter: 'bandpass', from: 2000, to: 5000, q: 3, peak: 0.26, decay: 0.14 });
  },
  turnStart: (c, o, t) => notes(c, o, t, [523, 784], 0.12),
  click: (c, o, t) =>
    tone(c, o, t, { type: 'triangle', from: 1200, to: 900, peak: 0.16, decay: 0.04 }),
  slash: (c, o, t) => {
    noise(c, o, t, { filter: 'bandpass', from: 6500, to: 1500, q: 1.5, peak: 0.6, decay: 0.14 });
    tone(c, o, t, { type: 'triangle', from: 2600, to: 1400, peak: 0.1, decay: 0.16 });
    tone(c, o, t, { from: 160, to: 70, peak: 0.22, decay: 0.12 });
  },
  arrow: (c, o, t) => {
    noise(c, o, t, { filter: 'lowpass', from: 1600, to: 250, peak: 0.4, decay: 0.08 });
    tone(c, o, t, { type: 'triangle', from: 260, to: 110, peak: 0.28, decay: 0.12 });
  },
  star: (c, o, t) => {
    tone(c, o, t, { type: 'triangle', from: 3200, to: 2100, peak: 0.14, decay: 0.18 });
    noise(c, o, t, { filter: 'highpass', from: 4000, to: 2500, peak: 0.22, decay: 0.08 });
  },
  clash: (c, o, t) => {
    tone(c, o, t, { type: 'square', from: 2093, peak: 0.07, decay: 0.3 });
    tone(c, o, t, { type: 'triangle', from: 3136, peak: 0.12, decay: 0.35 });
    noise(c, o, t, { filter: 'highpass', from: 3500, to: 6000, peak: 0.22, decay: 0.12 });
  },
  trap: (c, o, t) => {
    tone(c, o, t, { type: 'square', from: 180, to: 420, peak: 0.16, decay: 0.1 });
    noise(c, o, t + 0.05, { filter: 'bandpass', from: 2400, to: 800, q: 2, peak: 0.5, decay: 0.2 });
  },
  trapSet: (c, o, t) => {
    tone(c, o, t, { type: 'triangle', from: 420, to: 260, peak: 0.22, decay: 0.07 });
    tone(c, o, t + 0.08, { type: 'triangle', from: 620, to: 420, peak: 0.22, decay: 0.07 });
  },
  smoke: (c, o, t) =>
    noise(c, o, t, {
      filter: 'lowpass',
      from: 900,
      to: 300,
      peak: 0.5,
      attack: 0.06,
      decay: 0.35,
    }),
  victory: (c, o, t) => notes(c, o, t, [659, 880, 1175], 0.08),
  win: (c, o, t) => notes(c, o, t, [523, 659, 784, 1047], 0.13),
  lose: (c, o, t) => notes(c, o, t, [440, 392, 349, 262], 0.18, 'sine'),
  burn: (c, o, t) =>
    noise(c, o, t, {
      filter: 'bandpass',
      from: 1200,
      to: 400,
      q: 1,
      peak: 0.6,
      attack: 0.05,
      decay: 0.3,
    }),
};
