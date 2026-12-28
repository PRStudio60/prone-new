import { describe, expect, it } from 'vitest';
import { nextScene, pickScenes, type Sample, type Source } from '../src/engine/pick';

const make = (length: number, at: (t: number) => Partial<Sample> = () => ({})): Source => ({
  length,
  samples: Array.from({ length: Math.floor(length * 2) }, (_, i) => ({
    t: i / 2, light: 0.5, contrast: 0.2, sharp: 0.1, move: 0.03, look: [Math.floor(i / 20) % 2, (Math.floor(i / 40) % 5) / 5, 0.5], ...at(i / 2),
  })),
});
const sum = (list: { duration: number }[]) => list.reduce((n, p) => n + p.duration, 0);

describe('長い動画から場面を選ぶ', () => {
  it('3分の動画を、60秒以内の10場面にする', () => {
    const picks = pickScenes([make(180)], 60);
    expect(picks).toHaveLength(10);
    expect(sum(picks)).toBeGreaterThan(55);
    expect(sum(picks)).toBeLessThanOrEqual(60.01);
    picks.forEach((p, i) => {
      expect(p.start + p.duration).toBeLessThanOrEqual(180.01);
      if (i) expect(p.start).toBeGreaterThanOrEqual(picks[i - 1].start + picks[i - 1].duration - 0.01);
    });
  });
  it('暗い所・ぶれた所をよける', () => {
    const bad = (t: number) => (t >= 20 && t < 60) || (t >= 90 && t < 120);
    const picks = pickScenes([make(180, (t) => (bad(t) ? (t < 60 ? { light: 0.02, contrast: 0.01 } : { move: 0.4, sharp: 0.01 }) : {}))], 30);
    expect(picks).toHaveLength(7);
    for (const p of picks) for (let t = p.start; t < p.start + p.duration; t += 0.5) expect(bad(t)).toBe(false);
  });
  it('短い動画でも、重ならない場面を選ぶ', () => {
    const picks = pickScenes([make(20)], 15);
    expect(picks.length).toBeGreaterThanOrEqual(4);
    expect(sum(picks)).toBeLessThanOrEqual(16);
  });
  it('何本かの動画から選ぶ。境目をまたがない', () => {
    const sources = [make(40), make(25), make(60)];
    for (const p of pickScenes(sources, 60)) expect(p.start + p.duration).toBeLessThanOrEqual(sources[p.source].length + 0.01);
  });
  it('「別の場面」は、使っている所と見た所をよける', () => {
    const src = make(60);
    const next = nextScene(src, 4, [10, 30], [20])!;
    for (const u of [10, 20, 30]) expect(Math.abs(next - u)).toBeGreaterThanOrEqual(3.6);
    expect(nextScene(make(4), 4, [0], [])).toBeNull();
  });
});
