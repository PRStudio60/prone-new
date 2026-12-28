import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import { MediaError } from './media';
import type { Sample, Source } from './pick';

const STEP = 0.5;
const EDGE = 128;
const GRID = 4;
export class AnalyzeCancelled extends Error {}

const done = new WeakMap<Blob, Source>();

function measure(data: Uint8ClampedArray, w: number, h: number, before: Float32Array | null): { sample: Omit<Sample, 't'>; gray: Float32Array } {
  const gray = new Float32Array(w * h);
  const look = new Array<number>(GRID * GRID * 3).fill(0);
  const cells = new Array<number>(GRID * GRID).fill(0);
  let sum = 0;
  let square = 0;
  let move = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const r = data[i * 4] / 255;
      const g = data[i * 4 + 1] / 255;
      const b = data[i * 4 + 2] / 255;
      const v = r * 0.299 + g * 0.587 + b * 0.114;
      gray[i] = v;
      sum += v;
      square += v * v;
      if (before) move += Math.abs(v - before[i]);
      const cell = Math.floor((y / h) * GRID) * GRID + Math.floor((x / w) * GRID);
      cells[cell] += 1;
      look[cell * 3] += r;
      look[cell * 3 + 1] += g;
      look[cell * 3 + 2] += b;
    }
  }
  let edge = 0;
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      edge += Math.abs(4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w]);
    }
  }
  const n = w * h;
  const light = sum / n;
  return {
    gray,
    sample: {
      light, contrast: Math.sqrt(Math.max(0, square / n - light * light)), sharp: edge / n, move: move / n,
      look: look.map((v, i) => v / Math.max(1, cells[Math.floor(i / 3)])),
    },
  };
}

/** 動画を0.5秒おきに小さく見て、明るさ・ぶれ・色を調べる。端末の中だけで行う。 */
export async function analyzeVideo(blob: Blob, onProgress?: (rate: number) => void, signal?: AbortSignal): Promise<Source> {
  const known = done.get(blob);
  if (known) return known;
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) {
      throw new MediaError('この動画は、このブラウザでは変換できない形式です。スマホのカメラの設定で「H.264（互換性優先）」にして撮った動画をお試しください。');
    }
    const first = await track.getFirstTimestamp();
    const length = (await track.computeDuration()) - Math.max(0, first);
    const size = { w: await track.getDisplayWidth(), h: await track.getDisplayHeight() };
    const rate = EDGE / Math.max(size.w, size.h);
    const w = Math.max(16, Math.round(size.w * rate));
    const h = Math.max(16, Math.round(size.h * rate));
    const times = Array.from({ length: Math.max(1, Math.floor((length - 0.1) / STEP) + 1) }, (_, i) => Math.max(0, first) + i * STEP);
    const sink = new CanvasSink(track, { width: w, height: h, fit: 'fill', poolSize: 2 });
    const paper = document.createElement('canvas');
    paper.width = w;
    paper.height = h;
    const ctx = paper.getContext('2d', { willReadFrequently: true })!;
    const samples: Sample[] = [];
    let before: Float32Array | null = null;
    let i = 0;
    for await (const frame of sink.canvasesAtTimestamps(times)) {
      if (signal?.aborted) throw new AnalyzeCancelled();
      if (frame) {
        ctx.drawImage(frame.canvas, 0, 0, w, h);
        const { sample, gray } = measure(ctx.getImageData(0, 0, w, h).data, w, h, before);
        samples.push({ t: times[i], ...sample });
        before = gray;
      }
      i += 1;
      onProgress?.(i / times.length);
      if (i % 6 === 0) await new Promise((r) => setTimeout(r));
    }
    if (!samples.length) throw new MediaError('この動画の中身を読み取れませんでした。別の動画でお試しください。');
    const result = { samples, length };
    done.set(blob, result);
    return result;
  } finally {
    input.dispose();
  }
}
