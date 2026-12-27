import { Check, Copy, Download, Loader2, Share2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SIZES } from '../engine/draw';
import { buildPostText, isInAppBrowser, xLength, xPostUrl } from '../lib/post';
import type { Project } from '../types';
import { Sheet } from './Sheet';

export function ResultSheet({ project, onClose }: { project: Project; onClose: () => void }) {
  const [rate, setRate] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [text, setText] = useState(() => buildPostText(project));
  const [note, setNote] = useState('');
  const abort = useRef<AbortController | null>(null);
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : ''), [blob]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  useEffect(() => {
    const control = new AbortController();
    abort.current = control;
    setError('');
    setRate(0);
    let lock: { release(): Promise<void> } | null = null;
    const wake = (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
    void wake?.request('screen').then((l) => {
      if (control.signal.aborted) void l.release();
      else lock = l;
    }).catch(() => undefined);
    import('../engine/export')
      .then(({ exportVideo }) => exportVideo(project, (r) => !control.signal.aborted && setRate(r), control.signal))
      .then((b) => {
        if (!control.signal.aborted) setBlob(b);
      })
      .catch((e: Error) => {
        if (control.signal.aborted) return;
        setError(/dynamically imported|Failed to fetch|module script/i.test(e.message) ? '必要な部品を読み込めませんでした。電波の良い場所で、もう一度お試しください。' : e.message);
      })
      .finally(() => void lock?.release().catch(() => undefined));
    return () => control.abort();
  }, [attempt, project]);

  const file = useMemo(() => {
    const d = new Date();
    const stamp = `${d.getMonth() + 1}${String(d.getDate()).padStart(2, '0')}-${d.getHours()}${String(d.getMinutes()).padStart(2, '0')}`;
    return blob && new File([blob], `prone-${stamp}.mp4`, { type: 'video/mp4' });
  }, [blob]);
  const canShare = Boolean(file && navigator.canShare?.({ files: [file] }));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  };
  const share = async () => {
    if (!file) return;
    // 送り先のアプリで文章が抜けることがあるので、先にコピーしておく。待つと共有が開けない端末があるので待たない
    const copied = copy();
    try {
      await navigator.share({ files: [file], text });
      if (await copied) setNote('文章もコピーしてあります。入っていなければ貼り付けてください。');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setNote('共有を開けませんでした。「端末に保存」してから投稿してください。');
    }
  };
  const { w, h } = SIZES[project.ratio];
  const over = xLength(text) > 280;

  if (!blob) {
    return (
      <Sheet title={error ? '動画を作れませんでした' : '動画を作っています'} onClose={onClose} locked={!error}>
        {error ? (
          <div className="space-y-4 pb-2">
            <p role="alert" className="leading-relaxed">{error}</p>
            <p className="text-sm text-sub">写真と文章は残っています。</p>
            <button type="button" className="btn-main h-14 w-full" onClick={() => setAttempt((n) => n + 1)}>もう一度作る</button>
            <button type="button" className="btn-sub h-12 w-full" onClick={onClose}>編集にもどる</button>
          </div>
        ) : (
          <div className="space-y-4 py-4 text-center">
            <Loader2 className="mx-auto h-9 w-9 animate-spin text-brand" aria-hidden />
            <p className="text-3xl font-extrabold tabular-nums" aria-live="off">{Math.round(rate * 100)}%</p>
            <div role="progressbar" aria-label="作成の進み具合" aria-valuenow={Math.round(rate * 100)} aria-valuemin={0} aria-valuemax={100} className="h-3 overflow-hidden rounded-full bg-ink/10">
              <div className="h-full rounded-full bg-brand" style={{ width: `${rate * 100}%` }} />
            </div>
            <p className="text-sm text-sub">この画面を開いたまま、お待ちください。</p>
            <button type="button" className="btn-sub h-12 w-full" onClick={onClose}>やめる</button>
          </div>
        )}
      </Sheet>
    );
  }

  return (
    <Sheet title="動画ができました" onClose={onClose} wide>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,260px)_1fr]">
        <video src={url} controls playsInline className="mx-auto max-h-[42dvh] rounded-2xl bg-ink sm:max-h-[60dvh]" style={{ aspectRatio: `${w}/${h}` }} />
        <div className="space-y-3">
          {isInAppBrowser() && <p className="rounded-xl bg-amber-100 px-4 py-3 text-sm leading-relaxed">XやLINEの中で開いていると、保存できないことがあります。そのときは、メニューから「ブラウザで開く」を選んでください。</p>}
          {canShare && <button type="button" onClick={() => void share()} className="btn-main h-14 w-full"><Share2 className="h-5 w-5" aria-hidden />Xなどに送る</button>}
          <a href={url} download={file!.name} onClick={() => setNote('保存しました。見当たらないときは「ダウンロード」や「ファイル」を見てください。')} className={`${canShare ? 'btn-sub' : 'btn-main'} h-14 w-full`}><Download className="h-5 w-5" aria-hidden />端末に保存（{(blob.size / 1048576).toFixed(1)}MB）</a>
          <label className="block pt-1 text-sm font-bold">投稿の文章
            <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} className="field mt-1 w-full font-normal" />
          </label>
          {over && <p className="text-sm text-red-700">Xの文字数（全角140字）を少し超えています。</p>}
          <div className="flex gap-2">
            <button type="button" className="btn-sub h-12 flex-1" onClick={async () => setNote((await copy()) ? '文章をコピーしました。' : 'コピーできませんでした。文章を長押しして選んでください。')}><Copy className="h-4 w-4" aria-hidden />文章をコピー</button>
            {!canShare && <a className="btn-sub h-12 flex-1" href={xPostUrl(text)} target="_blank" rel="noreferrer">Xの投稿画面へ</a>}
          </div>
          {!canShare && <p className="text-sm text-sub">保存した動画を、Xの投稿画面で付けてください。</p>}
          <p role="status" className="min-h-6 text-sm font-semibold text-emerald-800">{note && <><Check className="mr-1 inline h-4 w-4" aria-hidden />{note}</>}</p>
          <p className="text-xs leading-relaxed text-sub">写っている人や、写真・作品を作った人の許可を確かめてから投稿してください。</p>
        </div>
      </div>
    </Sheet>
  );
}
