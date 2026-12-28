import { Wand2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { emptyProject } from '../data/samples';
import { AnalyzeCancelled, analyzeVideo } from '../engine/analyze';
import { MediaError, newId } from '../engine/media';
import { pickScenes, type AutoLength, type Source } from '../engine/pick';
import type { GenreId, Project, Scene } from '../types';
import { Sheet } from './Sheet';

const LENGTHS: AutoLength[] = [15, 30, 60];
export const spoken = (s: number) => (s < 60 ? `${Math.round(s)}秒` : `${Math.floor(Math.round(s) / 60)}分${Math.round(s) % 60 ? `${Math.round(s) % 60}秒` : ''}`);

interface Props {
  videos: Scene[];
  genre: GenreId;
  onDone: (p: Project) => void;
  onManual: () => void;
  onClose: () => void;
}

/** 長い動画から、良い場面を自動で選んで1本にする */
export function AutoSheet({ videos, genre, onDone, onManual, onClose }: Props) {
  const whole = videos.reduce((n, v) => n + (v.clipLength ?? 0), 0);
  const choices = LENGTHS.filter((n) => n === 15 || whole >= n * 1.25);
  const [length, setLength] = useState<AutoLength>(choices.includes(30) ? 30 : 15);
  const [title, setTitle] = useState('');
  const [sound, setSound] = useState(false);
  const [rate, setRate] = useState<number | null>(null);
  const [error, setError] = useState('');
  const work = useRef<AbortController | null>(null);
  useEffect(() => () => work.current?.abort(), []);

  const make = async () => {
    const control = new AbortController();
    work.current = control;
    setError('');
    setRate(0);
    try {
      const sources: Source[] = [];
      let past = 0;
      for (const v of videos) {
        const part = v.clipLength ?? 0;
        sources.push(await analyzeVideo(v.blob, (r) => setRate((past + part * r) / whole), control.signal));
        past += part;
      }
      const scenes = pickScenes(sources, length).map((p, i): Scene => ({
        ...videos[p.source], id: newId(), text: i ? '' : title.trim(),
        clipStart: p.start, clipUse: p.duration, clipSound: sound,
      }));
      if (!scenes.length) throw new MediaError('使える場面が見つかりませんでした。「自分で切る」をお試しください。');
      const wide = videos.reduce((n, v) => n + (v.width > v.height ? v.clipLength ?? 0 : 0), 0) > whole / 2;
      onDone({ ...emptyProject(genre), ratio: wide ? 'wide' : 'tall', scenes });
    } catch (e) {
      setRate(null);
      if (e instanceof AnalyzeCancelled || control.signal.aborted) return;
      setError(e instanceof MediaError ? e.message : '動画を読み取れませんでした。ほかのアプリを閉じて、もう一度お試しください。');
    }
  };

  return (
    <Sheet title="良い場面を自動で選ぶ" onClose={onClose} locked={rate !== null}>
      {rate !== null ? (
        <div className="space-y-4 py-4 text-center">
          <p className="text-lg font-bold">良い場面を探しています</p>
          <div role="progressbar" aria-label="進み具合" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(rate * 100)} className="h-3 overflow-hidden rounded-full bg-ink/10">
            <div className="h-full rounded-full bg-brand" style={{ width: `${rate * 100}%` }} />
          </div>
          <p className="text-sm tabular-nums text-sub">{Math.round(rate * 100)}％　この画面のままお待ちください</p>
          <button type="button" className="btn-sub h-12 w-full" onClick={() => work.current?.abort()}>やめる</button>
        </div>
      ) : (
        <div className="space-y-5">
          <p className="text-[15px] leading-relaxed">{spoken(whole)}の動画から、ぶれや暗い所をよけて選びます。選んだ場面は、あとで替えられます。</p>
          <fieldset>
            <legend className="mb-2 text-sm font-bold">できあがりの長さ</legend>
            <div className="flex gap-2">
              {choices.map((n) => (
                <button key={n} type="button" aria-pressed={length === n} onClick={() => setLength(n)} className="choice flex-1">{n === 60 ? '60秒' : `約${n}秒`}</button>
              ))}
            </div>
          </fieldset>
          <label className="block text-sm font-bold">最初に出すことば（なくてもかまいません）
            <input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="例：朝の公園を、ひとまわり" className="field mt-1 h-12 w-full font-normal" />
          </label>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} className="h-5 w-5 accent-brand" />
            撮った時の音も入れる
          </label>
          {error && <p role="alert" className="rounded-xl bg-amber-100 px-4 py-3 text-sm leading-relaxed">{error}</p>}
          <div className="space-y-2">
            <button type="button" className="btn-main h-14 w-full text-lg" onClick={() => void make()}><Wand2 className="h-5 w-5" aria-hidden />おまかせで作る</button>
            <button type="button" className="btn-sub h-12 w-full" onClick={onManual}>自分で切る</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
