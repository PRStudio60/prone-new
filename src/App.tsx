import { useCallback, useEffect, useRef, useState } from 'react';
import { Editor } from './components/Editor';
import { Home } from './components/Home';
import { FeedbackSheet, InfoSheet } from './components/InfoSheets';
import { ResultSheet } from './components/ResultSheet';
import { emptyProject } from './data/samples';
import { MAX_SCENES, readFiles } from './engine/media';
import { listProjects, removeProject, saveProject } from './lib/store';
import type { GenreId, Project } from './types';

type Panel = 'info' | 'feedback' | 'export' | null;
interface Notice { text: string; undo?: () => void; key: number }

export default function App() {
  const [works, setWorks] = useState<Project[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const saveFailed = useRef(false);
  const pending = useRef<Project | null>(null);

  const notify = useCallback((text: string, undo?: () => void) => setNotice({ text, undo, key: Date.now() }), []);
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 7000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const reload = useCallback(() => listProjects().then(setWorks, () => undefined), []);
  useEffect(() => void reload(), [reload]);

  const flush = useCallback(async () => {
    const p = pending.current;
    pending.current = null;
    if (!p) return;
    try {
      if (p.scenes.length) await saveProject(p);
    } catch {
      if (!saveFailed.current) notify('この端末に保存できませんでした。空き容量を確かめてください。動画づくりは続けられます。');
      saveFailed.current = true;
    }
  }, [notify]);

  useEffect(() => {
    if (!project || !pending.current) return;
    const t = window.setTimeout(() => void flush(), 500);
    return () => window.clearTimeout(t);
  }, [project, flush]);
  useEffect(() => {
    const now = () => void flush();
    document.addEventListener('visibilitychange', now);
    window.addEventListener('pagehide', now);
    return () => {
      document.removeEventListener('visibilitychange', now);
      window.removeEventListener('pagehide', now);
    };
  }, [flush]);

  const change = useCallback((fn: (p: Project) => Project) => {
    setProject((p) => {
      if (!p) return p;
      const next = { ...fn(p), updatedAt: Date.now() };
      pending.current = next;
      return next;
    });
  }, []);

  // ブラウザの「戻る」で、編集画面からホームへ戻れるようにする
  const open = useCallback((p: Project) => {
    setProject(p);
    window.history.pushState({ edit: true }, '');
    window.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    if (window.history.state?.edit) window.history.replaceState(null, '');
    const back = () => {
      setPanel(null);
      setProject(null);
      setNotice(null);
      void flush().then(reload);
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [flush, reload]);

  const start = async (files: File[], genre: GenreId = 'shop') => {
    setBusy(true);
    try {
      const { scenes, problems } = await readFiles(files, MAX_SCENES);
      if (problems.length) notify(problems.join('\n'));
      if (!scenes.length) return;
      const next = { ...emptyProject(genre), scenes };
      pending.current = next;
      open(next);
    } finally {
      setBusy(false);
    }
  };
  const add = async (files: File[]) => {
    setBusy(true);
    try {
      const { scenes, problems } = await readFiles(files, MAX_SCENES - (project?.scenes.length ?? 0));
      if (problems.length) notify(problems.join('\n'));
      if (scenes.length) change((p) => ({ ...p, scenes: [...p.scenes, ...scenes] }));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (p: Project) => {
    try {
      await removeProject(p.id);
      await reload();
      notify('動画を消しました', () => void saveProject(p).then(reload, () => notify('元に戻せませんでした。')));
    } catch {
      notify('消せませんでした。もう一度お試しください。');
    }
  };

  return (
    <>
      <main>
        {project ? (
          <Editor project={project} busy={busy} onChange={change} onAdd={(f) => void add(f)} onBack={() => window.history.back()} onExport={() => setPanel('export')} onNotice={notify} />
        ) : (
          <Home works={works} busy={busy} onFiles={(f, g) => void start(f, g)} onOpen={open} onRemove={(p) => void remove(p)} onInfo={() => setPanel('info')} onFeedback={() => setPanel('feedback')} />
        )}
      </main>
      {panel === 'info' && <InfoSheet onClose={() => setPanel(null)} onFeedback={() => setPanel('feedback')} />}
      {panel === 'feedback' && <FeedbackSheet onClose={() => setPanel(null)} />}
      {panel === 'export' && project && <ResultSheet project={project} onClose={() => setPanel(null)} />}
      {notice && (
        <div key={notice.key} role="status" className="fixed inset-x-4 bottom-24 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink px-5 py-3 text-sm leading-relaxed text-white shadow-2xl md:bottom-6">
          <span className="flex-1 whitespace-pre-line">{notice.text}</span>
          {notice.undo && <button type="button" className="h-10 shrink-0 px-2 font-bold text-amber-300" onClick={() => {
            notice.undo?.();
            setNotice(null);
          }}>元に戻す</button>}
        </div>
      )}
    </>
  );
}
