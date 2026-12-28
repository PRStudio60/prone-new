import { ArrowDown, ArrowLeft, ArrowUp, Clapperboard, Plus, Shuffle, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COLORS, GENRES, GENRE_ORDER } from '../data/genres';
import { SIZES, inkOn, showsWhole } from '../engine/draw';
import { analyzeVideo } from '../engine/analyze';
import { MAX_SCENES, MediaError } from '../engine/media';
import { nextScene } from '../engine/pick';
import { MAX_SECONDS, buildTimeline } from '../engine/timeline';
import type { DesignId, MusicId, Pace, Project, Ratio, Scene } from '../types';
import { PickButton } from './Home';
import { StagePlayer } from './StagePlayer';
import { SceneThumb } from './Thumb';

interface Props {
  project: Project;
  busy: boolean;
  onChange: (change: (p: Project) => Project) => void;
  onAdd: (files: File[]) => void;
  onBack: () => void;
  onExport: () => void;
  onNotice: (text: string, undo?: () => void) => void;
}

const RATIOS: [Ratio, string, string][] = [['tall', 'たて', 'h-7 w-4'], ['square', '正方形', 'h-6 w-6'], ['wide', 'よこ', 'h-4 w-7']];
const DESIGNS: [DesignId, string][] = [['bold', 'くっきり'], ['soft', 'やさしい'], ['news', '帯つき']];
const MUSICS: [MusicId, string][] = [['bright', '明るい'], ['calm', '落ち着いた'], ['pop', '元気'], ['none', 'なし']];
const PACES: [Pace, string][] = [['slow', 'ゆっくり'], ['normal', 'ふつう'], ['fast', '速い']];

function Choice<T extends string>({ legend, value, options, onPick, icon }: { legend: string; value: T; options: readonly (readonly [T, string, string?])[]; onPick: (v: T) => void; icon?: boolean }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold">{legend}</legend>
      <div className="flex gap-2">
        {options.map(([id, label, shape]) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onPick(id)} className="choice flex-1">
            {icon && <span className="grid h-7 place-items-center" aria-hidden><span className={`${shape} rounded-[3px] border-2 border-current`} /></span>}
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Editor({ project, busy, onChange, onAdd, onBack, onExport, onNotice }: Props) {
  const [seek, setSeek] = useState<{ sceneIndex: number; key: number; play?: boolean } | null>(null);
  const timeline = useMemo(() => buildTimeline(project), [project]);
  const genre = GENRES[project.genre];
  const { w, h } = SIZES[project.ratio];
  const show = (sceneIndex: number) => setSeek({ sceneIndex, key: Date.now() });
  const set = (part: Partial<Project>) => onChange((p) => ({ ...p, ...part }));
  const patch = (id: string, part: Partial<Scene>) => onChange((p) => ({ ...p, scenes: p.scenes.map((s) => (s.id === id ? { ...s, ...part } : s)) }));
  const move = (i: number, by: number) => {
    onChange((p) => {
      const scenes = [...p.scenes];
      [scenes[i], scenes[i + by]] = [scenes[i + by], scenes[i]];
      return { ...p, scenes };
    });
    show(i + by);
  };
  const remove = (i: number) => {
    const gone = project.scenes[i];
    onChange((p) => ({ ...p, scenes: p.scenes.filter((s) => s.id !== gone.id) }));
    onNotice('場面を外しました', () => onChange((p) => ({ ...p, scenes: [...p.scenes.slice(0, i), gone, ...p.scenes.slice(i)] })));
  };
  // 選ばれている種類が、画面の右に隠れないようにする
  const [firstGenre] = useState(project.genre);
  const reveal = useCallback((el: HTMLButtonElement | null) => {
    const row = el?.parentElement;
    if (el && row) row.scrollLeft = el.offsetLeft - row.offsetLeft - (row.clientWidth - el.offsetWidth) / 2;
  }, []);
  const [finding, setFinding] = useState<{ id: string; rate: number } | null>(null);
  const seen = useRef(new Map<string, number[]>());
  const leaving = useRef<AbortController | null>(null);
  useEffect(() => {
    const control = new AbortController();
    leaving.current = control;
    return () => control.abort();
  }, []);
  /** 同じ動画の中から、まだ使っていない別の場面に替える */
  const swap = async (i: number) => {
    const s = project.scenes[i];
    const signal = leaving.current?.signal;
    setFinding({ id: s.id, rate: 0 });
    try {
      const source = await analyzeVideo(s.blob, (rate) => setFinding({ id: s.id, rate }), signal);
      if (signal?.aborted) return;
      const used = project.scenes.filter((o) => o.blob === s.blob).map((o) => o.clipStart ?? 0);
      const past = seen.current.get(s.id) ?? [];
      const start = nextScene(source, timeline.segments[i].duration, used, past);
      if (start === null) onNotice('ほかに使える場面がありません。「始まり」を動かして選べます。');
      else {
        seen.current.set(s.id, [...past, s.clipStart ?? 0]);
        patch(s.id, { clipStart: start });
        show(i);
      }
    } catch (e) {
      if (!signal?.aborted) onNotice(e instanceof MediaError ? e.message : '場面を探せませんでした。もう一度お試しください。');
    } finally {
      if (!signal?.aborted) setFinding(null);
    }
  };
  const seconds = Math.round(timeline.total);
  const empty = project.scenes.length === 0;
  const exportButton = (
    <button type="button" onClick={onExport} disabled={empty || busy} className="btn-main h-14 w-full text-lg">
      <Clapperboard className="h-6 w-6" aria-hidden />動画にする{!empty && <span className="text-sm font-semibold opacity-85">（{seconds}秒）</span>}
    </button>
  );

  return (
    <div className="mx-auto max-w-5xl md:grid md:grid-cols-[1fr_360px] md:gap-8 md:px-5">
      <div className="sticky top-0 z-20 border-b border-line bg-paper px-3 pb-1 md:order-2 md:h-dvh md:border-0 md:px-0 md:pb-6">
        <div className="flex h-12 items-center justify-between">
          <button type="button" onClick={onBack} className="inline-flex h-11 items-center gap-1 pr-3 text-sm font-bold"><ArrowLeft className="h-5 w-5" aria-hidden />もどる</button>
          <span className="text-xs text-sub">自動で保存しています</span>
        </div>
        <div className="h-[36dvh] min-h-[210px] md:h-[calc(100dvh-13rem)]">
          {empty ? <div className="grid h-full place-items-center rounded-2xl bg-ink/[.06] text-sm text-sub">写真を選ぶと、ここに動画が出ます</div>
            : <StagePlayer project={project} seek={seek} label="作っている動画" />}
        </div>
        <div className="mt-4 hidden md:block">{exportButton}</div>
      </div>

      <div className="space-y-8 px-4 pb-32 pt-5 md:order-1 md:px-0 md:pb-16 md:pt-14">
        <section>
          <h2 className="text-lg font-bold">{project.scenes.some((s) => s.kind === 'image') || empty ? '写真' : '場面'}にひとこと</h2>
          <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="何の紹介？">
            {GENRE_ORDER.map((id) => (
              <button key={id} type="button" ref={id === firstGenre ? reveal : undefined} aria-pressed={project.genre === id} onClick={() => set({ genre: id, color: GENRES[id].color, design: GENRES[id].design, music: project.music === 'none' ? 'none' : GENRES[id].music })}
                className="choice shrink-0 whitespace-nowrap px-4">{GENRES[id].label}</button>
            ))}
          </div>
          <ol className="mt-4 space-y-3">
            {project.scenes.map((s, i) => (
              <li key={s.id} className="rounded-2xl border border-line bg-white p-3">
                <div className="flex gap-3">
                  <button type="button" onClick={() => show(i)} aria-label={`${i + 1}番目の場面を見る`} className="relative h-[72px] shrink-0">
                    <SceneThumb scene={s} />
                    <span className="absolute -left-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-ink text-xs font-bold text-white">{i + 1}</span>
                  </button>
                  <textarea rows={2} maxLength={60} value={s.text} aria-label={`${i + 1}番目の場面のことば`} placeholder={genre.hints[Math.min(i, genre.hints.length - 1)]}
                    onFocus={() => show(i)}
                    onChange={(e) => {
                      patch(s.id, { text: e.target.value });
                      if (!seek || seek.sceneIndex !== i) show(i);
                    }}
                    className="field min-h-[72px] flex-1 resize-none" />
                </div>
                {s.kind === 'video' && (
                  <div className="mt-3 space-y-1 rounded-xl bg-paper px-3 py-2 text-sm">
                    <label className="flex items-center gap-3"><span className="w-24 shrink-0">始まり {(s.clipStart ?? 0).toFixed(1)}秒</span>
                      <input type="range" className="h-9 min-w-0 flex-1 accent-brand" min={0} max={Math.max(0, (s.clipLength ?? 1) - 1)} step={0.1} value={s.clipStart ?? 0}
                        onChange={(e) => {
                          patch(s.id, { clipStart: Number(e.target.value) });
                          show(i);
                        }} /></label>
                    <label className="flex items-center gap-3"><span className="w-24 shrink-0">長さ {timeline.segments[i].duration.toFixed(1)}秒</span>
                      <input type="range" className="h-9 min-w-0 flex-1 accent-brand" min={1} max={Math.max(1, Math.min(MAX_SECONDS, (s.clipLength ?? 1) - (s.clipStart ?? 0)))} step={0.5} value={s.clipUse ?? s.clipLength ?? 5}
                        onChange={(e) => patch(s.id, { clipUse: Number(e.target.value) })} /></label>
                  </div>
                )}
                <div className="mt-1 flex items-center gap-1 text-sub">
                  {s.kind === 'video' && (s.clipLength ?? 0) >= timeline.segments[i].duration * 2 && (
                    <button type="button" className="mini-btn" disabled={finding !== null} onClick={() => void swap(i)}>
                      <Shuffle className="h-4 w-4" aria-hidden />{finding?.id === s.id ? `探しています ${Math.round(finding.rate * 100)}％` : '別の場面'}
                    </button>
                  )}
                  {s.kind === 'video' ? (
                    <button type="button" className="mini-btn" aria-pressed={s.clipSound !== false} onClick={() => patch(s.id, { clipSound: s.clipSound === false })}>
                      {s.clipSound === false ? <VolumeX className="h-4 w-4" aria-hidden /> : <Volume2 className="h-4 w-4" aria-hidden />}{s.clipSound === false ? '元の音なし' : '元の音あり'}
                    </button>
                  ) : (
                    <button type="button" className="mini-btn" onClick={() => {
                      patch(s.id, { showWhole: !showsWhole(s, w, h) });
                      show(i);
                    }}>{showsWhole(s, w, h) ? '画面いっぱいに' : '全体を見せる'}</button>
                  )}
                  <span className="flex-1" />
                  <button type="button" className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`${i + 1}番目を前へ`}><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" className="icon-btn" disabled={i === project.scenes.length - 1} onClick={() => move(i, 1)} aria-label={`${i + 1}番目を後ろへ`}><ArrowDown className="h-4 w-4" /></button>
                  <button type="button" className="icon-btn" onClick={() => remove(i)} aria-label={`${i + 1}番目を外す`}><Trash2 className="h-4 w-4" /></button>
                </div>
              </li>
            ))}
          </ol>
          {project.scenes.length < MAX_SCENES && (
            <PickButton onFiles={onAdd} busy={busy} className="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand/50 font-bold text-brand">
              <Plus className="h-5 w-5" aria-hidden />{busy ? '読み込んでいます…' : '写真・動画を足す'}
            </PickButton>
          )}
          {timeline.squeezed && <p role="status" className="mt-3 rounded-xl bg-amber-100 px-4 py-3 text-sm leading-relaxed">60秒に収まるように、各場面を短くしています。場面を減らすと、ゆったり見せられます。</p>}
        </section>

        <section>
          <h2 className="text-lg font-bold">最後の案内</h2>
          <p className="mt-1 text-sm text-sub">動画の終わりに出ます。空のままなら付きません。</p>
          <div className="mt-3 space-y-3">
            {([['name', '名前', 30], ['message', 'ひとこと', 40], ['place', '場所・日時・連絡先など', 60]] as const).map(([key, label, max]) => (
              <label key={key} className="block text-sm font-semibold">{label}
                <input value={project.end[key]} maxLength={max} placeholder={genre.endHint[key]} onFocus={() => show(project.scenes.length)}
                  onChange={(e) => {
                    const v = e.target.value;
                    onChange((p) => ({ ...p, end: { ...p.end, [key]: v } }));
                    show(project.scenes.length);
                  }} className="field mt-1 h-12 w-full font-normal" />
              </label>
            ))}
          </div>
        </section>

        <section className="space-y-6">
          <h2 className="text-lg font-bold">見た目と音楽</h2>
          <Choice legend="かたち" value={project.ratio} options={RATIOS} onPick={(ratio) => set({ ratio })} icon />
          <Choice legend="文字のデザイン" value={project.design} options={DESIGNS} onPick={(design) => {
            set({ design });
            show(0);
          }} />
          <fieldset>
            <legend className="mb-2 text-sm font-bold">色</legend>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((c, i) => (
                <button key={c} type="button" aria-label={['きいろ', 'オレンジ', 'ピンク', 'むらさき', 'あお', 'みどり', 'こん'][i]} aria-pressed={project.color === c} onClick={() => set({ color: c })}
                  className="grid h-11 w-11 place-items-center rounded-full text-lg font-bold aria-pressed:outline-3 aria-pressed:outline-offset-2 aria-pressed:outline-ink" style={{ background: c, color: inkOn(c) }}>{project.color === c ? '✓' : ''}</button>
              ))}
            </div>
          </fieldset>
          <Choice legend="音楽" value={project.music} options={MUSICS} onPick={(music) => {
            set({ music });
            // 選んだ曲をすぐ聴けるように、頭から再生する
            if (music !== 'none' && !empty) setSeek({ sceneIndex: 0, key: Date.now(), play: true });
          }} />
          <Choice legend="写真が切り替わる速さ" value={project.pace} options={PACES} onPick={(pace) => set({ pace })} />
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" checked={project.credit} onChange={(e) => set({ credit: e.target.checked })} className="h-5 w-5 accent-brand" />
            最後の案内に、小さく「PROne で作成」と入れる
          </label>
        </section>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 md:hidden">{exportButton}</div>
    </div>
  );
}
