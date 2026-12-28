import { MoreApps } from './MoreApps';
import { ImagePlus, Play, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { GENRES } from '../data/genres';
import { SAMPLES, loadSample } from '../data/samples';
import { buildTimeline } from '../engine/timeline';
import type { GenreId, Project } from '../types';
import { Logo } from './Logo';
import { Sheet } from './Sheet';
import { StagePlayer } from './StagePlayer';
import { Cover } from './Thumb';

interface Props {
  works: Project[];
  busy: boolean;
  onFiles: (files: File[], genre?: GenreId) => void;
  onOpen: (p: Project) => void;
  onRemove: (p: Project) => void;
  onInfo: () => void;
  onFeedback: () => void;
}

export const ACCEPT = 'image/*,video/mp4,video/quicktime,video/webm';

export function PickButton({ onFiles, busy, children, className }: { onFiles: (f: File[]) => void; busy?: boolean; children: React.ReactNode; className: string }) {
  return (
    <label className={`${className} ${busy ? 'pointer-events-none opacity-60' : 'cursor-pointer'} focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-brand`}>
      {children}
      <input type="file" multiple accept={ACCEPT} disabled={busy} className="sr-only"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length) onFiles(files);
        }} />
    </label>
  );
}

const ago = (t: number) => new Date(t).toLocaleDateString('ja-JP', { month: 'long', day: 'numeric' });

export function Home({ works, busy, onFiles, onOpen, onRemove, onInfo, onFeedback }: Props) {
  const [samples, setSamples] = useState<Project[]>([]);
  const [failed, setFailed] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  useEffect(() => {
    Promise.all(SAMPLES.map((s) => loadSample(s))).then(setSamples, () => setFailed(true));
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-5">
      <header className="flex items-center justify-between py-3">
        <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight"><Logo />PROne<span className="sr-only">（ピーアールワン）</span></h1>
        <button type="button" onClick={onInfo} className="h-11 px-2 text-sm font-semibold text-sub">使い方</button>
      </header>

      <section className="grid items-center gap-6 pb-10 pt-3 md:grid-cols-[1fr_300px] md:gap-14 md:pt-8">
        <div className="text-center md:text-left">
          <p className="text-[2rem] font-extrabold leading-[1.3] tracking-tight sm:text-5xl sm:leading-[1.25]">写真を選ぶだけで、<br />PR動画。</p>
          <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-sub md:mx-0 md:text-lg">写真にひとこと添えると、音楽つきの短い動画に。長い動画は、良い場面を自動で選びます。</p>
          <PickButton onFiles={onFiles} busy={busy} className="btn-main mt-5 h-16 w-full max-w-md text-lg md:w-auto md:px-10">
            <ImagePlus className="h-6 w-6" aria-hidden />{busy ? '読み込んでいます…' : '写真・動画を選ぶ'}
          </PickButton>
          <p className="mt-3 text-sm text-sub">無料・登録なし。写真は端末の外に送りません。</p>
        </div>
        {samples[0] ? (
          <button type="button" onClick={() => setViewing(0)} aria-label="お手本を音つきで見る" className="relative mx-auto w-[190px] md:w-[290px]">
            <StagePlayer project={samples[0]} ambient label="お手本の動画" className="overflow-hidden rounded-3xl border-[6px] border-ink shadow-2xl" />
            <span className="absolute bottom-4 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold shadow"><Play className="h-3 w-3 fill-current" aria-hidden />音つきで見る</span>
          </button>
        ) : <div className="mx-auto aspect-[9/16] w-[190px] rounded-3xl bg-ink/10 md:w-[290px]" />}
      </section>

      {works.length > 0 && (
        <section className="pb-10">
          <h2 className="text-lg font-bold">つくった動画</h2>
          <p className="mt-1 text-sm text-sub">このブラウザに保存しています。いつでも直せます。</p>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {works.map((p) => {
              const name = p.scenes.find((s) => s.text.trim())?.text || p.end.name || '名前のない動画';
              return (
                <li key={p.id} className="overflow-hidden rounded-2xl border border-line bg-white">
                  <button type="button" onClick={() => onOpen(p)} className="block w-full text-left">
                    <span className="grid h-44 place-items-center bg-ink/[.06] p-2"><Cover project={p} className="max-h-40 max-w-full rounded-lg" /></span>
                    <span className="line-clamp-2 px-3 pt-2 text-sm font-semibold leading-snug">{name}</span>
                  </button>
                  <div className="flex items-center justify-between pl-3 text-xs text-sub">
                    <span>{ago(p.updatedAt)}・{Math.round(buildTimeline(p).total)}秒</span>
                    <button type="button" className="icon-btn" aria-label={`「${name}」を消す`} onClick={() => onRemove(p)}><Trash2 className="h-4 w-4" /></button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="pb-12">
        <h2 className="text-lg font-bold">お手本を見る</h2>
        <p className="mt-1 text-sm text-sub">気に入ったものと同じ見た目で作れます。登場するお店や人物は架空です。</p>
        {failed && <p className="mt-3 text-sm">お手本を読み込めませんでした。動画づくりはそのまま使えます。</p>}
        <ul className="-mx-5 mt-3 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-3 md:mx-0 md:grid md:grid-cols-5 md:px-0">
          {SAMPLES.map((s, i) => (
            <li key={s.genre} className="w-36 shrink-0 snap-start md:w-auto">
              <button type="button" disabled={!samples[i]} onClick={() => setViewing(i)} className="group block w-full text-left">
                <span className="relative block aspect-[9/16] overflow-hidden rounded-2xl bg-ink/10">
                  {samples[i] && <Cover project={samples[i]} className="h-full w-full" />}
                  <span className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-white/95"><Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden /></span>
                </span>
                <span className="mt-2 block text-sm font-bold">{GENRES[s.genre].label}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <footer className="flex flex-wrap items-center justify-center gap-x-5 border-t border-line py-4 text-sm text-sub">
        <button type="button" onClick={onInfo} className="h-11">使い方・写真の扱い</button>
        <button type="button" onClick={onFeedback} className="h-11">ご意見・不具合</button>
        <a className="inline-flex h-11 items-center" target="_blank" rel="noreferrer"
          href={`https://x.com/intent/post?text=${encodeURIComponent('写真を選ぶだけで、音楽つきのPR動画ができるアプリ「PROne」')}&url=${encodeURIComponent(location.origin)}`}>Xで紹介する</a>
        <div className="w-full"><MoreApps className="mt-2" /></div>
      </footer>

      {viewing !== null && samples[viewing] && (
        <Sheet title={`お手本：${GENRES[SAMPLES[viewing].genre].label}`} onClose={() => setViewing(null)}>
          <div className="h-[62dvh]"><StagePlayer project={samples[viewing]} autoPlay label={SAMPLES[viewing].title} /></div>
          <PickButton busy={busy} className="btn-main mt-3 h-14 w-full" onFiles={(f) => onFiles(f, SAMPLES[viewing].genre)}>
            <ImagePlus className="h-5 w-5" aria-hidden />{busy ? '読み込んでいます…' : 'この見た目で作る（写真を選ぶ）'}
          </PickButton>
        </Sheet>
      )}
    </div>
  );
}
