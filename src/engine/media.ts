import type { Scene } from '../types';

export const MAX_SCENES = 12;
const MAX_VIDEO_MB = 300;
const MAX_EDGE = 1920;

export class MediaError extends Error {}

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export async function decodeImage(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    try {
      img.src = url;
      await img.decode();
      return img;
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}

async function readImage(file: File): Promise<Scene> {
  let img: ImageBitmap | HTMLImageElement;
  try {
    img = await decodeImage(file);
  } catch {
    throw new MediaError(`「${file.name}」は、このブラウザでは開けない形式の写真です。JPEGかPNGでお試しください。`);
  }
  const w = 'naturalWidth' in img ? img.naturalWidth : img.width;
  const h = 'naturalHeight' in img ? img.naturalHeight : img.height;
  const rate = Math.min(1, MAX_EDGE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * rate));
  canvas.height = Math.max(1, Math.round(h * rate));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  if ('close' in img) img.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
  if (!blob) throw new MediaError('写真を読み込めませんでした。枚数を減らしてお試しください。');
  return { id: newId(), kind: 'image', blob, width: canvas.width, height: canvas.height, text: '' };
}

async function readVideo(file: File): Promise<Scene> {
  if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
    throw new MediaError(`「${file.name}」は大きすぎます（${MAX_VIDEO_MB}MBまで）。スマホの編集機能で短く切ってからお試しください。`);
  }
  const url = URL.createObjectURL(file);
  try {
    const meta = await new Promise<{ w: number; h: number; d: number }>((resolve, reject) => {
      const v = document.createElement('video');
      const timer = window.setTimeout(() => reject(new Error('timeout')), 12000);
      v.preload = 'metadata';
      v.muted = true;
      v.playsInline = true;
      v.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve({ w: v.videoWidth, h: v.videoHeight, d: v.duration });
      };
      v.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('unreadable'));
      };
      v.src = url;
    });
    if (!meta.w || !Number.isFinite(meta.d) || meta.d < 0.3) throw new Error('unreadable');
    return {
      id: newId(), kind: 'video', blob: file, width: meta.w, height: meta.h, text: '',
      clipLength: meta.d, clipStart: 0, clipUse: Math.min(meta.d, 8), clipSound: true,
    };
  } catch {
    throw new MediaError(`「${file.name}」は、このブラウザでは開けない動画です。MP4でお試しください。`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 選んだファイルを場面にする。読めないものがあっても、読めたものは使う。 */
export async function readFiles(files: File[], room: number): Promise<{ scenes: Scene[]; problems: string[] }> {
  const scenes: Scene[] = [];
  const problems: string[] = [];
  for (const file of files.slice(0, room)) {
    try {
      const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(file.name);
      scenes.push(await (isVideo ? readVideo(file) : readImage(file)));
    } catch (e) {
      problems.push(e instanceof MediaError ? e.message : `「${file.name}」を読み込めませんでした。`);
    }
  }
  if (files.length > room) problems.push(`場面は${MAX_SCENES}こまでです。入りきらなかった分は追加していません。`);
  return { scenes, problems };
}
