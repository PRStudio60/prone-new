import type { MusicId } from '../types';

const RATE = 44100;
const cache = new Map<MusicId, Promise<{ buffer: AudioBuffer; loop: number }>>();
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

interface Tune {
  bpm: number;
  chords: number[][];
  melody: (number | null)[];
  drums: 'soft' | 'pop' | null;
  swing: number;
}
// 8小節で一周。メロディは8分音符ごと（null は休み）
const _ = null;
const TUNES: Record<Exclude<MusicId, 'none'>, Tune> = {
  bright: {
    bpm: 104, swing: 0.08, drums: 'soft',
    chords: [[48, 64, 67, 71], [45, 60, 64, 67], [41, 60, 64, 69], [43, 59, 62, 67], [48, 64, 67, 71], [40, 59, 64, 67], [41, 60, 65, 69], [43, 59, 65, 67]],
    melody: [79, _, 76, _, 79, 81, _, 79, 76, _, 72, _, _, _, 74, 76, 77, _, 76, _, 74, _, 72, _, 74, _, _, _, _, _, 74, 76, 79, _, 76, _, 79, 84, _, 83, 79, _, 76, _, _, _, 76, 77, 81, _, 79, _, 77, _, 76, _, 74, _, _, 71, 72, _, _, _],
  },
  calm: {
    bpm: 76, swing: 0, drums: null,
    chords: [[41, 60, 64, 69], [43, 59, 62, 69], [40, 59, 62, 67], [45, 60, 64, 67], [38, 60, 65, 69], [43, 59, 65, 69], [48, 64, 67, 74], [48, 64, 67, 71]],
    melody: [_, _, 76, _, _, 72, _, _, 74, _, _, _, 71, _, _, _, _, _, 74, _, _, 71, _, _, 72, _, _, _, _, _, _, _, _, _, 77, _, _, 76, _, _, 74, _, _, _, 72, _, 71, _, 72, _, _, _, _, _, 67, _, 72, _, _, _, _, _, _, _],
  },
  pop: {
    bpm: 122, swing: 0, drums: 'pop',
    chords: [[41, 60, 65, 69], [43, 62, 67, 71], [40, 59, 64, 67], [45, 60, 64, 69], [41, 60, 65, 69], [43, 62, 67, 71], [48, 64, 67, 72], [48, 64, 67, 72]],
    melody: [81, _, 81, 79, _, 77, _, 79, 83, _, _, 79, _, _, 74, _, 79, _, 79, 76, _, 74, _, 76, 72, _, _, _, 76, _, 79, _, 81, _, 81, 79, _, 77, _, 79, 83, _, 86, _, 83, _, 79, _, 84, _, _, 79, _, 76, _, 79, 84, _, _, _, _, _, _, _],
  },
};

function impulse(ctx: BaseAudioContext) {
  const len = Math.round(RATE * 1.5);
  const buf = ctx.createBuffer(2, len, RATE);
  let seed = 7;
  for (let c = 0; c < 2; c += 1) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i += 1) {
      seed = (seed * 16807) % 2147483647;
      d[i] = ((seed / 2147483647) * 2 - 1) * (1 - i / len) ** 3.2;
    }
  }
  return buf;
}

async function render(id: Exclude<MusicId, 'none'>) {
  const tune = TUNES[id];
  const beat = 60 / tune.bpm;
  const loop = beat * 32;
  const tail = 2.5;
  const ctx = new OfflineAudioContext(2, Math.ceil((loop + tail) * RATE), RATE);
  const out = ctx.createDynamicsCompressor();
  out.threshold.value = -14;
  out.ratio.value = 3;
  out.connect(ctx.destination);
  const wet = ctx.createGain();
  wet.gain.value = id === 'calm' ? 0.34 : 0.18;
  const conv = ctx.createConvolver();
  conv.buffer = impulse(ctx);
  wet.connect(conv).connect(out);

  // やわらかいピアノ風：倍音ほど早く消える
  const piano = (midi: number, at: number, len: number, vel: number, pan: number) => {
    const f = hz(midi);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    p.connect(out);
    p.connect(wet);
    [[1, 1], [2, 0.42], [3, 0.17], [4, 0.09], [5.02, 0.04]].forEach(([n, a], k) => {
      if (f * n > 9000) return;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f * n * (1 + 0.0004 * n * n * (k ? 1 : 0));
      const life = Math.max(0.25, (len + 0.7) / (1 + k * 0.55));
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(vel * a, at + 0.006 + 0.002 * k);
      g.gain.exponentialRampToValueAtTime(vel * a * 0.36, at + life * 0.3);
      g.gain.exponentialRampToValueAtTime(0.00008, at + life);
      o.connect(g).connect(p);
      o.start(at);
      o.stop(at + life + 0.02);
    });
  };
  const bass = (midi: number, at: number, len: number, vel: number) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    o.type = 'triangle';
    o.frequency.value = hz(midi);
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vel, at + 0.015);
    g.gain.setTargetAtTime(0, at + len * 0.8, 0.07);
    o.connect(lp).connect(g).connect(out);
    o.start(at);
    o.stop(at + len + 0.5);
  };
  const noise = ctx.createBuffer(1, RATE, RATE);
  const nd = noise.getChannelData(0);
  let seed = 11;
  for (let i = 0; i < nd.length; i += 1) {
    seed = (seed * 16807) % 2147483647;
    nd[i] = (seed / 2147483647) * 2 - 1;
  }
  const hit = (at: number, vel: number, freq: number, decay: number) => {
    const s = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    s.buffer = noise;
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 0.7;
    g.gain.setValueAtTime(vel, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    s.connect(f).connect(g).connect(out);
    s.start(at, (at * 0.37) % 0.6, decay + 0.02);
  };
  const kick = (at: number, vel: number) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(118, at);
    o.frequency.exponentialRampToValueAtTime(46, at + 0.1);
    g.gain.setValueAtTime(vel, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.24);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + 0.26);
  };

  const step = beat / 2;
  const human = (i: number) => ((i * 7919) % 13) / 13 - 0.5;
  tune.chords.forEach((chord, bar) => {
    const at = bar * beat * 4;
    const [root, ...upper] = chord;
    if (id === 'calm') {
      bass(root, at, beat * 3.6, 0.17);
      [0, 1, 2, 1, 2, 1, 2, 1].forEach((n, i) => piano(upper[n], Math.max(0, at + i * step + human(i + bar) * 0.012), 1.7, 0.052 + human(i) * 0.012, -0.25 + n * 0.2));
    } else {
      const hits = id === 'pop' ? [0, 1.5, 3] : [0, 1.5, 2.5];
      hits.forEach((b, i) => {
        bass(b === hits[2] ? root + 7 : root, at + b * beat, beat * 0.9, 0.2);
        upper.forEach((m, n) => piano(m, at + b * beat + n * 0.008, id === 'pop' ? 0.5 : 0.95, (i ? 0.05 : 0.062) + human(n + i) * 0.008, -0.3 + n * 0.28));
      });
    }
    if (tune.drums) {
      const strong = tune.drums === 'pop';
      [0, 2].forEach((b) => kick(at + b * beat, strong ? 0.34 : 0.2));
      if (strong) kick(at + 2.5 * beat, 0.2);
      [1, 3].forEach((b) => hit(at + b * beat, strong ? 0.17 : 0.07, strong ? 1900 : 2600, strong ? 0.16 : 0.08));
      for (let i = 0; i < 8; i += 1) hit(at + i * step + (i % 2 ? tune.swing * step : 0), i % 2 ? 0.05 : 0.028, 8200, 0.05);
    }
  });
  tune.melody.forEach((m, i) => {
    if (m === null) return;
    let len = 1;
    while (i + len < 64 && tune.melody[i + len] === null && len < 4) len += 1;
    piano(m, i * step + (i % 2 ? tune.swing * step : 0) + Math.abs(human(i)) * 0.01, len * step + 0.2, (id === 'calm' ? 0.12 : 0.13) + human(i) * 0.02, 0.12);
  });

  const raw = await ctx.startRendering();
  // 余韻を先頭に重ねて、つなぎ目なく繰り返せるようにする
  const n = Math.round(loop * RATE);
  const buffer = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: RATE });
  for (let c = 0; c < 2; c += 1) {
    const src = raw.getChannelData(c);
    const dst = buffer.getChannelData(c);
    dst.set(src.subarray(0, n));
    for (let i = n; i < src.length; i += 1) dst[i - n] += src[i];
  }
  return { buffer, loop };
}

export function getMusic(id: Exclude<MusicId, 'none'>) {
  let p = cache.get(id);
  if (!p) {
    p = render(id);
    cache.set(id, p);
    p.catch(() => cache.delete(id));
  }
  return p;
}

export const MUSIC_LEVEL = 0.9;
export const DUCK_LEVEL = 0.22;
