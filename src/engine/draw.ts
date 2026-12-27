import type { Project, Ratio, Scene } from '../types';
import { FADE, segmentAt, type Timeline } from './timeline';
import { fitText } from './wrap';

export const SIZES: Record<Ratio, { w: number; h: number }> = {
  tall: { w: 1080, h: 1920 },
  square: { w: 1080, h: 1080 },
  wide: { w: 1920, h: 1080 },
};

const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP","Yu Gothic UI",Meiryo,sans-serif';
const SOFT = '"Hiragino Maru Gothic ProN","Rounded Mplus 1c",' + FONT;

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export interface Picture {
  source: CanvasImageSource;
  width: number;
  height: number;
}
/** 場面の絵を返す。動画の場面は、その場面の中での秒数に合うコマを返す。 */
export type GetPicture = (sceneIndex: number, localTime: number) => Picture | null;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => 1 - (1 - clamp(v)) ** 3;

/** 背景の色に対して読みやすい文字色 */
export function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const l = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return l > 0.36 ? '#14162b' : '#ffffff';
}

/** 端を切らずに全体を見せるか。本人の指定がなければ、写真の形から決める。 */
export function showsWhole(scene: Pick<Scene, 'showWhole' | 'width' | 'height'>, w: number, h: number): boolean {
  if (scene.showWhole !== undefined) return scene.showWhole;
  // 切り取りで半分以上なくなるときは、全体を見せる
  const a = scene.width / scene.height;
  const b = w / h;
  return Math.min(a, b) / Math.max(a, b) < 0.45;
}

const blurSteps: HTMLCanvasElement[] = [];

function drawPicture(ctx: Ctx, scene: Scene, pic: Picture, w: number, h: number, progress: number, index: number) {
  const zoom = scene.kind === 'image' ? 1.02 + 0.08 * (index % 2 ? 1 - progress : progress) : 1;
  const cover = (scale: number) => {
    const s = Math.max(w / pic.width, h / pic.height) * scale;
    const dw = pic.width * s;
    const dh = pic.height * s;
    ctx.drawImage(pic.source, (w - dw) / 2, (h - dh) * (dh > h * 1.3 ? 0.4 : 0.5), dw, dh);
  };
  if (!showsWhole(scene, w, h)) {
    cover(zoom);
    return;
  }
  // 余白は、同じ写真を小さく描いてから引き伸ばしてぼかす（どの端末でも同じ見た目になる）
  let from: Picture = pic;
  for (const [i, width] of [160, 20, 44, 96, 220].entries()) {
    const step = (blurSteps[i] ??= document.createElement('canvas'));
    step.width = width;
    step.height = Math.max(1, Math.round((width * h) / w));
    const sc = step.getContext('2d')!;
    sc.imageSmoothingQuality = 'high';
    const s = Math.max(step.width / from.width, step.height / from.height);
    sc.drawImage(from.source, (step.width - from.width * s) / 2, (step.height - from.height * s) / 2, from.width * s, from.height * s);
    from = { source: step, width: step.width, height: step.height };
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(from.source, -w * 0.05, -h * 0.05, w * 1.1, h * 1.1);
  ctx.fillStyle = 'rgba(12,14,30,.38)';
  ctx.fillRect(0, 0, w, h);
  const f = Math.min(w / pic.width, h / pic.height) * (zoom - 0.02);
  ctx.drawImage(pic.source, (w - pic.width * f) / 2, (h - pic.height * f) * (h > w ? 0.4 : 0.5), pic.width * f, pic.height * f);
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCaption(ctx: Ctx, project: Project, text: string, w: number, h: number, first: boolean, local: number, left: number) {
  if (!text.trim()) return;
  // Xなどでは最初の1こまが表紙になるので、1場面目は初めから文字を出しておく
  if (first) local += 1;
  const soft = project.design === 'soft';
  const family = soft ? SOFT : FONT;
  const unit = Math.min(w, h);
  const weight = soft ? 700 : 800;
  const base = unit * (first ? 0.1 : 0.072);
  const maxWidth = w * (w > h ? 0.72 : project.design === 'news' ? 0.76 : 0.82);
  const { lines, size } = fitText(text, maxWidth, first ? 3 : 4, base, (s, z) => {
    ctx.font = `${weight} ${z}px ${family}`;
    return ctx.measureText(s).width;
  });
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textBaseline = 'middle';
  const lh = size * 1.42;
  const block = lh * lines.length;
  const bottom = h * (h > w ? 0.15 : 0.09);
  const show = ease((local - 0.12) / 0.45);
  const lift = (1 - show) * unit * 0.04;
  // 次の場面の文字と重ならないように、切り替わる前に消えておく
  ctx.globalAlpha *= show * clamp(left / 0.22);
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));

  if (project.design === 'bold') {
    const g = ctx.createLinearGradient(0, h - bottom - block - unit * 0.32, 0, h);
    g.addColorStop(0, 'rgba(8,10,24,0)');
    g.addColorStop(0.45, 'rgba(8,10,24,.62)');
    g.addColorStop(1, 'rgba(8,10,24,.86)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const x = w * 0.08;
    const y = h - bottom - block + lift;
    ctx.fillStyle = project.color;
    ctx.fillRect(x, y - unit * 0.045, unit * 0.13 * show, unit * 0.014);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.shadowColor = 'rgba(0,0,0,.55)';
    ctx.shadowBlur = size * 0.16;
    lines.forEach((l, i) => ctx.fillText(l, x, y + lh * (i + 0.5)));
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
  } else if (soft) {
    const px = unit * 0.06;
    const bw = widest + px * 2;
    const bh = block + px * 1.1;
    const x = (w - bw) / 2;
    const y = h - bottom - bh + lift;
    ctx.fillStyle = 'rgba(255,253,248,.95)';
    roundRect(ctx, x, y, bw, bh, unit * 0.045);
    ctx.fill();
    ctx.fillStyle = project.color;
    roundRect(ctx, w / 2 - unit * 0.05, y - unit * 0.009, unit * 0.1, unit * 0.018, unit * 0.009);
    ctx.fill();
    ctx.fillStyle = '#2b2a33';
    ctx.textAlign = 'center';
    lines.forEach((l, i) => ctx.fillText(l, w / 2, y + px * 0.55 + lh * (i + 0.5)));
  } else {
    const y = h - bottom - block + lift;
    const x = w * 0.07;
    const pad = size * 0.32;
    ctx.textAlign = 'left';
    lines.forEach((l, i) => {
      const lineShow = ease((local - 0.12 - i * 0.12) / 0.35);
      const lw = ctx.measureText(l).width + pad * 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y + lh * i - 1, lw * lineShow, lh * 0.94 + 2);
      ctx.clip();
      ctx.fillStyle = project.color;
      ctx.fillRect(x, y + lh * i, lw, lh * 0.94);
      ctx.fillStyle = inkOn(project.color);
      ctx.fillText(l, x + pad, y + lh * (i + 0.48));
      ctx.restore();
    });
  }
}

function drawEnd(ctx: Ctx, project: Project, w: number, h: number, local: number) {
  const unit = Math.min(w, h);
  const soft = project.design === 'soft';
  const bg = soft ? '#fffaf0' : project.color;
  const ink = soft ? '#2b2a33' : inkOn(project.color);
  const family = soft ? SOFT : FONT;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  if (soft) {
    ctx.fillStyle = project.color;
    ctx.fillRect(0, 0, w, unit * 0.03);
    ctx.fillRect(0, h - unit * 0.03, w, unit * 0.03);
  }
  const rows = [
    { text: project.end.message, size: 0.062, weight: 700, max: 3 },
    { text: project.end.name, size: 0.108, weight: 800, max: 2 },
    { text: project.end.place, size: 0.05, weight: 600, max: 3 },
  ]
    .filter((r) => r.text.trim())
    .map((r) => {
      const fit = fitText(r.text, w * 0.82, r.max, unit * r.size, (s, z) => {
        ctx.font = `${r.weight} ${z}px ${family}`;
        return ctx.measureText(s).width;
      });
      return { ...r, ...fit, height: fit.lines.length * fit.size * 1.4 };
    });
  const gap = unit * 0.06;
  const total = rows.reduce((a, r) => a + r.height, 0) + gap * (rows.length - 1);
  let y = (h - total) / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const alpha = ctx.globalAlpha;
  rows.forEach((r, i) => {
    const show = ease((local - 0.2 - i * 0.16) / 0.45);
    ctx.globalAlpha = alpha * show;
    ctx.fillStyle = ink;
    ctx.font = `${r.weight} ${r.size}px ${family}`;
    r.lines.forEach((l, k) => ctx.fillText(l, w / 2, y + r.size * 1.4 * (k + 0.5) + (1 - show) * unit * 0.03));
    y += r.height + gap;
  });
  if (project.credit) {
    ctx.globalAlpha = alpha * 0.62;
    ctx.fillStyle = ink;
    ctx.font = `600 ${unit * 0.026}px ${FONT}`;
    ctx.fillText('PROne で作成', w / 2, h - unit * 0.085);
  }
  ctx.globalAlpha = alpha;
}

export function drawFrame(ctx: Ctx, project: Project, timeline: Timeline, t: number, getPicture: GetPicture, w: number, h: number) {
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#14162b';
  ctx.fillRect(0, 0, w, h);
  if (!timeline.segments.length) return;
  const now = segmentAt(timeline, t);

  const paint = (i: number, local: number, alpha: number) => {
    const seg = timeline.segments[i];
    ctx.save();
    ctx.globalAlpha = alpha;
    if (seg.kind === 'end') drawEnd(ctx, project, w, h, local);
    else {
      const scene = project.scenes[seg.index];
      const pic = getPicture(seg.index, Math.min(local, seg.duration));
      if (pic) drawPicture(ctx, scene, pic, w, h, clamp(local / seg.duration), seg.index);
      drawCaption(ctx, project, scene.text, w, h, seg.index === 0, local, i === timeline.segments.length - 1 ? 1 : seg.duration - local);
    }
    ctx.restore();
  };

  const seg = timeline.segments[now];
  const local = t - seg.start;
  if (now > 0 && local < FADE) {
    const prev = timeline.segments[now - 1];
    paint(now - 1, prev.duration, 1);
    paint(now, local, ease(local / FADE));
  } else paint(now, local, 1);
}
