import { GENRES } from '../data/genres';
import type { Project } from '../types';

const SITE_TAG = '#PROne';

/** Xの数え方（全角2・半角1、上限280）に合わせる */
export function xLength(text: string): number {
  return [...text].reduce((n, ch) => n + (ch.codePointAt(0)! <= 0x10ff ? 1 : 2), 0);
}

export function buildPostText(project: Pick<Project, 'scenes' | 'end' | 'genre'>): string {
  const lines = project.scenes.map((s) => s.text.replace(/\n/g, '').trim()).filter(Boolean);
  const head = lines[0] ?? project.end.name.trim();
  const rest = lines.slice(1, 3).map((l) => `・${l}`);
  const foot = [project.end.name.trim(), project.end.place.trim()].filter((v) => v && v !== head);
  const tags = `${GENRES[project.genre].tag} ${SITE_TAG}`;
  const build = (body: string[]) => [head, body.join('\n'), foot.join('\n'), tags].filter(Boolean).join('\n\n');
  let body = rest;
  while (body.length && xLength(build(body)) > 270) body = body.slice(0, -1);
  return build(body);
}

export const xPostUrl = (text: string) => `https://x.com/intent/post?text=${encodeURIComponent(text)}`;

/** X・LINE・Instagramなど、アプリ内の簡易ブラウザで開かれているか。動画の保存ができないことがある。 */
export const isInAppBrowser = (ua = typeof navigator === 'undefined' ? '' : navigator.userAgent) =>
  /Twitter|Line\/|Instagram|FBAN|FBAV/i.test(ua);
