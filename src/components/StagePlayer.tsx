import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SIZES, drawFrame, type Picture } from '../engine/draw';
import { decodeImage } from '../engine/media';
import { DUCK_LEVEL, MUSIC_LEVEL, getMusic } from '../engine/music';
import { buildTimeline, segmentAt } from '../engine/timeline';
import type { Project } from '../types';

const bitmaps = new WeakMap<Blob, Promise<ImageBitmap | HTMLImageElement>>();
const bitmapOf = (blob: Blob) => {
  let p = bitmaps.get(blob);
  if (!p) {
    p = decodeImage(blob);
    bitmaps.set(blob, p);
  }
  return p;
};

let audio: AudioContext | null = null;
const audioContext = () => {
  audio ??= new AudioContext();
  if (audio.state !== 'running') void audio.resume().catch(() => undefined);
  return audio;
};

interface Props {
  project: Project;
  /** 音なしで繰り返し再生（トップの見本） */
  ambient?: boolean;
  autoPlay?: boolean;
  seek?: { sceneIndex: number; key: number; play?: boolean } | null;
  className?: string;
  label: string;
}

/** 動画の場面がこれより多いときは、前後の場面だけを開く */
const KEEP_ALL = 4;

const release = (v: HTMLVideoElement) => {
  v.pause();
  v.onseeked = null;
  v.onloadeddata = null;
  const url = v.src;
  v.removeAttribute('src');
  v.load();
  URL.revokeObjectURL(url);
};

const clock = (s: number) => `0:${String(Math.min(59, Math.floor(s))).padStart(2, '0')}`;

export function StagePlayer({ project, ambient = false, autoPlay = false, seek, className = '', label }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timeline = useMemo(() => buildTimeline(project), [project]);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [muted, setMuted] = useState(false);
  const pictures = useRef(new Map<string, Picture>());
  const videos = useRef(new Map<string, HTMLVideoElement>());
  const live = useRef({ project, timeline, time: 0 });
  live.current.project = project;
  live.current.timeline = timeline;

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { project: p, timeline: tl, time: t } = live.current;
    drawFrame(ctx, p, tl, Math.min(t, Math.max(0, tl.total - 0.01)), (i) => {
      const s = p.scenes[i];
      const v = videos.current.get(s.id);
      if (v) return v.readyState >= 2 ? { source: v, width: v.videoWidth, height: v.videoHeight } : null;
      return pictures.current.get(s.id) ?? null;
    }, canvas.width, canvas.height);
  }, []);

  const openVideos = useCallback(() => {
    const { project: p, timeline: tl, time: t } = live.current;
    const all = p.scenes.filter((s) => s.kind === 'video').length <= KEEP_ALL;
    const at = segmentAt(tl, t);
    const want = new Set(p.scenes.filter((s, i) => s.kind === 'video' && (all || (i >= at - 1 && i <= at + 1))).map((s) => s.id));
    for (const [id, v] of videos.current) {
      if (want.has(id)) continue;
      release(v);
      videos.current.delete(id);
    }
    for (const s of p.scenes) {
      if (!want.has(s.id) || videos.current.has(s.id)) continue;
      const v = document.createElement('video');
      v.playsInline = true;
      v.preload = 'auto';
      v.src = URL.createObjectURL(s.blob);
      v.currentTime = s.clipStart ?? 0;
      v.onseeked = paint;
      v.onloadeddata = paint;
      videos.current.set(s.id, v);
    }
  }, [paint]);

  // 場面の素材を用意する
  const sceneKey = project.scenes.map((s) => s.id).join();
  useEffect(() => {
    let alive = true;
    openVideos();
    for (const s of project.scenes) {
      if (s.kind === 'image') {
        if (pictures.current.has(s.id)) continue;
        void bitmapOf(s.blob).then((source) => {
          pictures.current.set(s.id, { source, width: s.width, height: s.height });
          if (alive) paint();
        }).catch(() => undefined);
      }
    }
    return () => {
      alive = false;
    };
  }, [sceneKey, paint, openVideos]);

  useEffect(() => () => {
    for (const v of videos.current.values()) release(v);
    videos.current.clear();
  }, []);

  /** 今の時間に合わせて、動画の場面を動かす・止める */
  const syncVideos = useCallback((run: boolean, quiet: boolean) => {
    const { project: p, timeline: tl, time: t } = live.current;
    openVideos();
    const now = tl.segments[segmentAt(tl, t)];
    p.scenes.forEach((s, i) => {
      const v = videos.current.get(s.id);
      const seg = tl.segments[i];
      if (!v || !seg) return;
      const local = Math.min(Math.max(0, t - seg.start), Math.max(0, seg.duration - 0.05));
      const target = (s.clipStart ?? 0) + local;
      const active = run && now?.kind === 'scene' && now.index === i;
      v.muted = quiet || s.clipSound === false;
      if (active) {
        if (Math.abs(v.currentTime - target) > 0.35) v.currentTime = target;
        if (v.paused) {
          v.play().catch((e: Error) => {
            if (e.name !== 'NotAllowedError') return;
            v.muted = true;
            v.play().catch(() => undefined);
          });
        }
      } else {
        if (!v.paused) v.pause();
        if (Math.abs(v.currentTime - target) > 0.12 && !v.seeking) v.currentTime = target;
      }
    });
  }, [openVideos]);

  const jump = useCallback((t: number) => {
    live.current.time = t;
    setTime(t);
    syncVideos(false, true);
    paint();
  }, [paint, syncVideos]);

  useEffect(() => {
    if (live.current.time > timeline.total) live.current.time = 0;
    if (!playing) {
      syncVideos(false, true);
      paint();
    }
  }, [project, timeline, playing, paint, syncVideos]);

  useEffect(() => {
    if (!seek) return;
    const seg = timeline.segments[Math.min(seek.sceneIndex, timeline.segments.length - 1)];
    if (!seg) return;
    if (seek.play) {
      audioContext();
      jump(seg.start);
      setPlaying(true);
      return;
    }
    setPlaying(false);
    jump(seg.start + Math.min(1.1, seg.duration * 0.6));
  }, [seek]);

  useEffect(() => {
    if (ambient || autoPlay) setPlaying(true);
  }, [ambient, autoPlay]);

  // 再生
  const quiet = ambient || muted;
  useEffect(() => {
    if (!playing || !timeline.total) return;
    let raf = 0;
    let stopped = false;
    let last = performance.now();
    let shown = -1;
    let node: AudioBufferSourceNode | null = null;
    let gain: GainNode | null = null;
    if (live.current.time >= timeline.total - 0.05) live.current.time = 0;

    if (!quiet && project.music !== 'none') {
      const ctx = audioContext();
      void getMusic(project.music).then(({ buffer, loop }) => {
        if (stopped) return;
        node = ctx.createBufferSource();
        gain = ctx.createGain();
        node.buffer = buffer;
        node.loop = true;
        gain.gain.value = MUSIC_LEVEL;
        node.connect(gain).connect(ctx.destination);
        node.start(0, live.current.time % loop);
      }).catch(() => undefined);
    }
    const tick = (now: number) => {
      const { timeline: tl, project: p } = live.current;
      const next = live.current.time + Math.min(0.25, (now - last) / 1000);
      last = now;
      if (next >= tl.total) {
        if (!ambient) {
          live.current.time = tl.total;
          setTime(tl.total);
          setPlaying(false);
          return;
        }
        live.current.time = 0;
      } else live.current.time = next;
      syncVideos(true, quiet);
      if (gain && audio) {
        const seg = tl.segments[segmentAt(tl, live.current.time)];
        const talking = seg?.kind === 'scene' && p.scenes[seg.index].kind === 'video' && p.scenes[seg.index].clipSound !== false;
        const fade = Math.min(1, (tl.total - live.current.time) / 1.4);
        gain.gain.setTargetAtTime((talking ? DUCK_LEVEL : MUSIC_LEVEL) * fade, audio.currentTime, 0.1);
      }
      paint();
      if (!ambient && Math.abs(live.current.time - shown) > 0.1) {
        shown = live.current.time;
        setTime(shown);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const hide = () => document.hidden && !ambient && setPlaying(false);
    document.addEventListener('visibilitychange', hide);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', hide);
      try {
        node?.stop();
      } catch {
        // まだ鳴り始めていないだけ
      }
      for (const v of videos.current.values()) v.pause();
    };
  }, [playing, quiet, project.music, timeline, ambient, paint, syncVideos]);

  const toggle = () => {
    if (!playing) {
      audioContext();
      // iPhoneは、押した瞬間に触れた動画だけ後から音つきで再生できる
      for (const v of videos.current.values()) {
        v.play().then(() => undefined, () => undefined);
        v.pause();
      }
    }
    setPlaying(!playing);
  };

  const { w, h } = SIZES[project.ratio];
  const canvas = (
    <canvas ref={canvasRef} width={w / 2} height={h / 2} role="img" aria-label={label} className="block h-full w-full" />
  );
  if (ambient) return <div className={className} style={{ aspectRatio: `${w}/${h}` }}>{canvas}</div>;

  return (
    <div className="flex h-full min-h-0 flex-col items-center gap-2">
      <div className="flex min-h-0 w-full flex-1 items-center justify-center" style={{ containerType: 'size' }}>
        <button type="button" onClick={toggle} aria-label={playing ? '止める' : '再生する'}
          className={`relative overflow-hidden rounded-2xl bg-ink shadow-lg ${className}`}
          style={{ width: `min(100cqw, calc(100cqh * ${w / h}))`, aspectRatio: `${w}/${h}` }}>
          {canvas}
          {!playing && (time === 0 || time >= timeline.total - 0.05) && (
            <span className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-ink shadow-xl">
              <Play className="ml-1 h-6 w-6 fill-current" aria-hidden />
            </span>
          )}
        </button>
      </div>
      <div className="flex w-full max-w-md shrink-0 items-center gap-1">
        <button type="button" onClick={toggle} aria-label={playing ? '止める' : '再生する'} className="icon-btn">
          {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current" />}
        </button>
        <input type="range" min={0} max={timeline.total || 1} step={0.05} value={Math.min(time, timeline.total)} aria-label="再生位置"
          onChange={(e) => {
            setPlaying(false);
            jump(Number(e.target.value));
          }}
          className="h-11 min-w-0 flex-1 accent-brand" />
        <span className="w-20 text-right text-xs tabular-nums text-sub">{clock(time)} / {timeline.total >= 59.5 ? '1:00' : clock(Math.round(timeline.total))}</span>
        <button type="button" onClick={() => setMuted(!muted)} aria-label={muted ? '音を出す' : '音を消す'} className="icon-btn">
          {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
      </div>
    </div>
  );
}
