/** 長い動画から「見せたい場面」を選ぶ計算だけを置く。画面や動画の読み込みには触らない。 */

export interface Sample {
  /** 動画の中の時間（秒） */
  t: number;
  /** 0〜1。明るさの平均 */
  light: number;
  /** 0〜1。明るい所と暗い所の差 */
  contrast: number;
  /** 0以上。輪郭のはっきり度 */
  sharp: number;
  /** 0〜1。ひとつ前の絵との違い（大きいほど、ぶれ・急な動き） */
  move: number;
  /** 似た場面を見分けるための、小さな色の並び */
  look: number[];
}
export interface Source { samples: Sample[]; length: number }
export interface Pick { source: number; start: number; duration: number }
interface Candidate extends Pick { score: number; look: number[] }

export type AutoLength = 15 | 30 | 60;
/** できあがりの長さごとの、場面の数 */
const COUNT: Record<AutoLength, number> = { 15: 5, 30: 7, 60: 10 };
export const AUTO_MIN_SECONDS = 20;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

/** 0〜1。1に近いほど、色や並びが似ている */
export function likeness(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  const gap = a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length;
  return clamp(1 - gap / 0.22);
}

function quality(s: Sample, usualSharp: number): number {
  const light = clamp((s.light - 0.06) / 0.2) * clamp((0.97 - s.light) / 0.15);
  const contrast = clamp(s.contrast / 0.16);
  const sharp = clamp(s.sharp / (usualSharp * 1.3 || 1));
  const steady = 1 - clamp((s.move - 0.05) / 0.17);
  return light * (0.25 * contrast + 0.4 * sharp + 0.35 * steady);
}

export function candidates(sources: Source[], duration: number): Candidate[] {
  // ピントの合い方は動画ごとに違うので、その動画の「ふつう」と比べる
  const usual = middle(sources.flatMap((s) => s.samples.map((v) => v.sharp)));
  return sources.flatMap(({ samples, length }, source) => {
    const list: Candidate[] = [];
    for (let start = 0; start + duration <= length + 0.01; start += 0.5) {
      const inside = samples.filter((s) => s.t >= start - 0.01 && s.t <= start + duration + 0.01);
      if (!inside.length) continue;
      // 最初の1枚の「違い」は場面の外との差なので、数えない
      const marks = inside.map((s, i) => quality(i ? s : { ...s, move: inside[1]?.move ?? s.move }, usual));
      const mean = marks.reduce((a, b) => a + b, 0) / marks.length;
      // 撮り始めと撮り終わりは、手元を動かしていることが多い
      const edge = start < 1 || start + duration > length - 1 ? 0.12 : 0;
      list.push({
        source, start, duration, look: inside[Math.floor(inside.length / 2)].look,
        score: mean * 0.6 + Math.min(...marks) * 0.4 - edge,
      });
    }
    return list;
  });
}

const apart = (a: Pick, b: Pick, gap: number) =>
  a.source !== b.source || a.start + a.duration + gap <= b.start + 0.01 || b.start + b.duration + gap <= a.start + 0.01;

/** ぶれや暗さをよけ、似ていない場面を選んで、撮った順に並べる */
export function pickScenes(sources: Source[], length: AutoLength): Pick[] {
  const whole = sources.reduce((n, s) => n + s.length, 0);
  // 短い動画で欲張ると、ほとんど元のままになる
  const total = Math.min(length, whole * 0.8);
  const count = COUNT[length];
  const duration = Math.max(1.5, Math.floor((total / count) * 10) / 10);
  const all = candidates(sources, duration);
  let best: Candidate[] = [];
  // 離して選べないときだけ、間をつめる
  for (const gap of [Math.max(0, (whole / count - duration) / 2.2), duration * 0.25, 0]) {
    const chosen: Candidate[] = [];
    while (chosen.length < count) {
      let top: Candidate | null = null;
      let topScore = -Infinity;
      for (const c of all) {
        if (!chosen.every((p) => apart(c, p, gap))) continue;
        const score = c.score - 0.35 * Math.max(0, ...chosen.map((p) => likeness(c.look, p.look)));
        if (score > topScore) {
          top = c;
          topScore = score;
        }
      }
      if (!top) break;
      chosen.push(top);
    }
    if (chosen.length > best.length) best = chosen;
    if (best.length === count) break;
  }
  return best
    .sort((a, b) => a.source - b.source || a.start - b.start)
    .map(({ source, start, duration: d }) => ({ source, start, duration: d }));
}

/** 「別の場面」：使っている所と、もう見た所をよけて、次に良い所を返す */
export function nextScene(source: Source, duration: number, used: number[], seen: number[]): number | null {
  const all = candidates([source], duration);
  const free = (list: number[]) => all.filter((c) => list.every((u) => Math.abs(u - c.start) >= duration * 0.9));
  const list = free([...used, ...seen]);
  const top = (list.length ? list : free(used)).sort((a, b) => b.score - a.score)[0];
  return top ? top.start : null;
}
