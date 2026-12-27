import type { Pace, Project } from '../types';

export const MAX_SECONDS = 60;
export const FADE = 0.45;
export const END_SECONDS = 3.4;
const MIN_IMAGE_SECONDS = 1.6;

const PACE: Record<Pace, number> = { slow: 1.35, normal: 1, fast: 0.72 };

export interface Segment {
  kind: 'scene' | 'end';
  index: number;
  start: number;
  duration: number;
}
export interface Timeline {
  segments: Segment[];
  total: number;
  /** 60秒に収めるために短くしたか */
  squeezed: boolean;
}

type TimelineInput = Pick<Project, 'pace' | 'end'> & {
  scenes: Pick<Project['scenes'][number], 'kind' | 'text' | 'clipLength' | 'clipStart' | 'clipUse'>[];
};

/** 文字が多い写真ほど長く見せる。読み終わる前に切り替わらないように。 */
export function imageSeconds(text: string, pace: Pace): number {
  const chars = [...text.replace(/\s/g, '')].length;
  return Math.min(6.5, Math.max(2.6, 1.7 + chars * 0.12)) * PACE[pace];
}

export function hasEndCard(end: Project['end']): boolean {
  return Boolean(end.name.trim() || end.message.trim() || end.place.trim());
}

export function buildTimeline(project: TimelineInput): Timeline {
  const end = hasEndCard(project.end) ? END_SECONDS : 0;
  const room = MAX_SECONDS - end;
  const raw = project.scenes.map((s) => {
    if (s.kind === 'image') return imageSeconds(s.text, project.pace);
    const left = Math.max(0.5, (s.clipLength ?? 5) - (s.clipStart ?? 0));
    return Math.min(left, s.clipUse ?? left);
  });
  let durations = raw;
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  const squeezed = sum(raw) > room + 0.01;
  if (squeezed) {
    const videoSum = sum(raw.filter((_, i) => project.scenes[i].kind === 'video'));
    const imageSum = sum(raw) - videoSum;
    const imageCount = project.scenes.filter((s) => s.kind === 'image').length;
    const imageRoom = Math.max(imageCount * MIN_IMAGE_SECONDS, room - videoSum);
    const imageRate = imageSum ? Math.min(1, imageRoom / imageSum) : 1;
    const videoRate = videoSum ? Math.min(1, (room - imageSum * imageRate) / videoSum) : 1;
    durations = raw.map((d, i) => d * (project.scenes[i].kind === 'image' ? imageRate : videoRate));
  }
  const segments: Segment[] = [];
  let at = 0;
  durations.forEach((duration, index) => {
    segments.push({ kind: 'scene', index, start: at, duration });
    at += duration;
  });
  if (end && segments.length) {
    segments.push({ kind: 'end', index: segments.length, start: at, duration: end });
    at += end;
  }
  return { segments, total: at, squeezed };
}

export function segmentAt(timeline: Timeline, t: number): number {
  for (let i = timeline.segments.length - 1; i >= 0; i -= 1) {
    if (t >= timeline.segments[i].start) return i;
  }
  return 0;
}
