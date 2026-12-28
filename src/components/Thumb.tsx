import { useEffect, useRef } from 'react';
import { SIZES, drawFrame, type Picture } from '../engine/draw';
import { decodeImage } from '../engine/media';
import { buildTimeline } from '../engine/timeline';
import type { Project, Scene } from '../types';

// 同じ動画を一度にたくさん開くと止まる端末があるので、1本ずつ開く
let queue: Promise<unknown> = Promise.resolve();
function pictureOf(scene: Scene): Promise<Picture> {
  if (scene.kind === 'image') return readPicture(scene);
  const next = queue.then(() => readPicture(scene));
  queue = next.catch(() => undefined);
  return next;
}

async function readPicture(scene: Scene): Promise<Picture> {
  if (scene.kind === 'image') return { source: await decodeImage(scene.blob), width: scene.width, height: scene.height };
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  const url = URL.createObjectURL(scene.blob);
  try {
    await new Promise<void>((ok, ng) => {
      v.onseeked = () => ok();
      v.onerror = () => ng(new Error('video'));
      v.onloadedmetadata = () => {
        v.currentTime = (scene.clipStart ?? 0) + 0.1;
      };
      v.src = url;
      window.setTimeout(() => ng(new Error('timeout')), 6000);
    });
    const c = document.createElement('canvas');
    const rate = Math.min(1, 480 / Math.max(scene.width, scene.height));
    c.width = Math.round(scene.width * rate);
    c.height = Math.round(scene.height * rate);
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
    return { source: c, width: c.width, height: c.height };
  } finally {
    v.removeAttribute('src');
    v.load();
    URL.revokeObjectURL(url);
  }
}

/** 動画の1こま目 */
export function Cover({ project, className = '' }: { project: Project; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { w, h } = SIZES[project.ratio];
  useEffect(() => {
    let alive = true;
    if (!project.scenes.length) return;
    void pictureOf(project.scenes[0]).then((pic) => {
      const ctx = ref.current?.getContext('2d');
      if (alive && ctx) drawFrame(ctx, project, buildTimeline(project), 1.2, () => pic, w / 3, h / 3);
    }).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [project, w, h]);
  return <canvas ref={ref} width={w / 3} height={h / 3} className={className} aria-hidden />;
}

/** 場面リストの小さな絵 */
export function SceneThumb({ scene }: { scene: Scene }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let alive = true;
    void pictureOf(scene).then((pic) => {
      const ctx = ref.current?.getContext('2d');
      if (!alive || !ctx) return;
      const s = Math.max(144 / pic.width, 144 / pic.height);
      ctx.drawImage(pic.source, (144 - pic.width * s) / 2, (144 - pic.height * s) / 2, pic.width * s, pic.height * s);
    }).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [scene.blob, scene.clipStart]);
  return <canvas ref={ref} width={144} height={144} className="h-[72px] w-[72px] rounded-xl bg-ink/10" aria-hidden />;
}
