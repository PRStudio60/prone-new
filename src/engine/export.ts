import {
  ALL_FORMATS, AudioBufferSink, AudioBufferSource, BlobSource, BufferTarget, CanvasSink, CanvasSource,
  Input, Mp4OutputFormat, Output, canEncodeAudio, canEncodeVideo, type WrappedCanvas,
} from 'mediabunny';
import type { Project } from '../types';
import { SIZES, drawFrame, type Picture } from './draw';
import { decodeImage } from './media';
import { DUCK_LEVEL, MUSIC_LEVEL, getMusic } from './music';
import { FADE, buildTimeline, type Timeline } from './timeline';

export class ExportError extends Error {}
export class ExportCancelled extends Error {}

const FPS = 30;
const RATE = 44100;
const even = (n: number) => Math.round(n / 2) * 2;

interface Clip {
  input: Input;
  frames: AsyncGenerator<WrappedCanvas | null, void, unknown>;
  frameNo: number;
  current: Picture | null;
}

async function mixAudio(project: Project, timeline: Timeline, inputs: Map<number, Input>): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(timeline.total * RATE), RATE);
  const talking: [number, number][] = [];
  for (const [index, input] of inputs) {
    const scene = project.scenes[index];
    if (scene.clipSound === false) continue;
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) continue;
    const seg = timeline.segments[index];
    const from = scene.clipStart ?? 0;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, seg.start);
    gain.gain.linearRampToValueAtTime(1, seg.start + 0.08);
    gain.gain.setValueAtTime(1, Math.max(seg.start + 0.08, seg.start + seg.duration - 0.15));
    gain.gain.linearRampToValueAtTime(0, seg.start + seg.duration);
    gain.connect(ctx.destination);
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(from, from + seg.duration)) {
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.connect(gain);
      const at = seg.start + timestamp - from;
      if (at >= seg.start) node.start(at);
      else node.start(seg.start, seg.start - at);
    }
    talking.push([seg.start, seg.start + seg.duration]);
  }
  if (project.music !== 'none') {
    const { buffer } = await getMusic(project.music);
    const node = ctx.createBufferSource();
    const gain = ctx.createGain();
    node.buffer = buffer;
    node.loop = true;
    gain.gain.setValueAtTime(MUSIC_LEVEL, 0);
    for (const [a, b] of talking) {
      gain.gain.setTargetAtTime(DUCK_LEVEL, Math.max(0, a - 0.1), 0.1);
      gain.gain.setTargetAtTime(MUSIC_LEVEL, b, 0.2);
    }
    const out = ctx.createGain();
    out.gain.setValueAtTime(1, Math.max(0, timeline.total - 1.4));
    out.gain.linearRampToValueAtTime(0, timeline.total);
    node.connect(gain).connect(out).connect(ctx.destination);
    node.start(0);
  }
  return ctx.startRendering();
}

/** 動画ファイル（MP4）を端末の中だけで作る。写真や動画はどこにも送らない。 */
export async function exportVideo(project: Project, onProgress: (rate: number) => void, signal: AbortSignal): Promise<Blob> {
  const timeline = buildTimeline(project);
  if (typeof VideoEncoder === 'undefined') {
    throw new ExportError('このブラウザは動画づくりに対応していません。最新のChromeまたはSafariで開いてください。');
  }
  // 端末によっては大きいサイズを書き出せないので、順に小さくして試す
  const full = SIZES[project.ratio];
  let size: { w: number; h: number } | null = null;
  for (const rate of [1, 2 / 3, 1 / 2]) {
    const w = even(full.w * rate);
    const h = even(full.h * rate);
    if (await canEncodeVideo('avc', { width: w, height: h, bitrate: 6_000_000 })) {
      size = { w, h };
      break;
    }
  }
  if (!size) {
    throw new ExportError('このブラウザではMP4を書き出せません。iPhoneはSafari、Android・パソコンはChromeで開いてください。');
  }
  if (!(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: RATE, bitrate: 128_000 }))) {
    const { registerAacEncoder } = await import('@mediabunny/aac-encoder');
    registerAacEncoder();
  }
  const stop = () => {
    if (signal.aborted) throw new ExportCancelled();
  };

  const images = new Map<number, Picture>();
  const inputs = new Map<number, Input>();
  const clips = new Map<number, Clip>();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  try {
    for (const [i, scene] of project.scenes.entries()) {
      stop();
      if (scene.kind === 'image') {
        images.set(i, { source: await decodeImage(scene.blob), width: scene.width, height: scene.height });
        continue;
      }
      const input = new Input({ source: new BlobSource(scene.blob), formats: ALL_FORMATS });
      inputs.set(i, input);
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode())) {
        throw new ExportError(`${i + 1}番目の動画は、このブラウザでは変換できない形式です。外すか、MP4（H.264）の動画に替えてください。`);
      }
      const seg = timeline.segments[i];
      const from = scene.clipStart ?? 0;
      const times = Array.from({ length: Math.ceil(seg.duration * FPS) + 2 }, (_, n) => from + Math.min(n / FPS, Math.max(0, seg.duration - 0.05)));
      const rate = Math.min(1, 1920 / Math.max(scene.width, scene.height));
      const sink = new CanvasSink(track, { width: even(scene.width * rate), height: even(scene.height * rate), fit: 'fill' });
      clips.set(i, { input, frames: sink.canvasesAtTimestamps(times), frameNo: -1, current: null });
    }

    const canvas = document.createElement('canvas');
    canvas.width = size.w;
    canvas.height = size.h;
    const ctx = canvas.getContext('2d', { alpha: false })!;
    const video = new CanvasSource(canvas, { codec: 'avc', bitrate: 6_000_000, keyFrameInterval: 2 });
    const audio = new AudioBufferSource({ codec: 'aac', bitrate: 128_000 });
    output.addVideoTrack(video, { frameRate: FPS });
    output.addAudioTrack(audio);
    await output.start();

    const mixed = await mixAudio(project, timeline, inputs);
    stop();
    const audioDone = audio.add(mixed).then(() => audio.close());
    audioDone.catch(() => undefined);

    const total = Math.max(1, Math.round(timeline.total * FPS));
    for (let n = 0; n < total; n += 1) {
      stop();
      const t = n / FPS;
      for (const [i, clip] of clips) {
        const seg = timeline.segments[i];
        if (t < seg.start) continue;
        if (t > seg.start + seg.duration + FADE) {
          // 使い終わった動画をすぐ手放す。場面が多いと、スマホが同時に開ける数を超えてしまう
          clips.delete(i);
          await clip.frames.return(undefined);
          continue;
        }
        const want = Math.floor(Math.min(t - seg.start, seg.duration) * FPS + 0.001);
        while (clip.frameNo < want) {
          const next = await clip.frames.next();
          clip.frameNo += 1;
          if (next.done) break;
          if (next.value) clip.current = { source: next.value.canvas, width: next.value.canvas.width, height: next.value.canvas.height };
        }
      }
      drawFrame(ctx, project, timeline, t, (i) => images.get(i) ?? clips.get(i)?.current ?? null, size.w, size.h);
      await video.add(t, 1 / FPS);
      if (n % 6 === 0) {
        onProgress(n / total);
        await new Promise((r) => setTimeout(r));
      }
    }
    video.close();
    await audioDone;
    await output.finalize();
    onProgress(1);
    const buffer = (output.target as BufferTarget).buffer;
    if (!buffer) throw new Error('empty');
    return new Blob([buffer], { type: 'video/mp4' });
  } catch (e) {
    if (output.state !== 'finalized' && output.state !== 'canceled') await output.cancel().catch(() => undefined);
    if (e instanceof ExportError || e instanceof ExportCancelled) throw e;
    console.warn('export failed', e);
    throw new ExportError('動画を作れませんでした。ほかのアプリを閉じるか、動画の場面を減らして、もう一度お試しください。');
  } finally {
    for (const clip of clips.values()) await clip.frames.return(undefined).catch(() => undefined);
    for (const input of inputs.values()) input.dispose();
    for (const pic of images.values()) if (pic.source instanceof ImageBitmap) pic.source.close();
  }
}
