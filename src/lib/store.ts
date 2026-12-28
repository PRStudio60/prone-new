import type { Project, Scene } from '../types';

const DB = 'prone-works';
const STORE = 'projects';
/** 写真と動画の中身。長い動画を文字の直しのたびに書き直さないよう、作品とは別に1回だけ保存する */
const FILES = 'files';

type SavedScene = Omit<Scene, 'blob'> & { blob?: Blob; file?: string };
type Saved = Omit<Project, 'scenes'> & { scenes: SavedScene[] };

const keys = new WeakMap<Blob, string>();
let count = 0;
const keyOf = (blob: Blob) => {
  let key = keys.get(blob);
  if (!key) {
    count += 1;
    key = `${Date.now().toString(36)}-${count}-${Math.random().toString(36).slice(2, 8)}`;
    keys.set(blob, key);
  }
  return key;
};

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      for (const [name, options] of [[STORE, { keyPath: 'id' }], [FILES, undefined]] as const) {
        if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, options);
      }
    };
    req.onsuccess = () => {
      // 別のタブが新しい版を開けるように、ゆずる
      req.result.onversionchange = () => req.result.close();
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('blocked'));
  });
}

const ask = <T>(req: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function run<T>(mode: IDBTransactionMode, work: (projects: IDBObjectStore, files: IDBObjectStore) => Promise<T>): Promise<T> {
  const db = await open();
  try {
    const tx = db.transaction([STORE, FILES], mode);
    const finished = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('aborted'));
    });
    finished.catch(() => undefined);
    const result = await work(tx.objectStore(STORE), tx.objectStore(FILES));
    await finished;
    return result;
  } finally {
    db.close();
  }
}

/** どの作品からも使われなくなった写真・動画を消す */
async function tidy(projects: IDBObjectStore, files: IDBObjectStore) {
  const used = new Set((await ask<Saved[]>(projects.getAll())).flatMap((p) => p.scenes.map((s) => s.file)));
  for (const key of await ask(files.getAllKeys())) if (!used.has(String(key))) files.delete(key);
}

export const saveProject = (p: Project) => run('readwrite', async (projects, files) => {
  for (const blob of new Set(p.scenes.map((s) => s.blob))) {
    if ((await ask(files.getKey(keyOf(blob)))) === undefined) files.put(blob, keyOf(blob));
  }
  await ask(projects.put({ ...p, scenes: p.scenes.map(({ blob, ...s }) => ({ ...s, file: keyOf(blob) })) }));
});

export const removeProject = (id: string) => run('readwrite', async (projects, files) => {
  await ask(projects.delete(id));
  await tidy(projects, files);
});

export const tidyFiles = () => run('readwrite', tidy);

export async function listProjects(): Promise<Project[]> {
  const all = await run('readonly', async (projects, files) => {
    const saved = await ask<Saved[]>(projects.getAll());
    const blobs = new Map<string, Blob>();
    for (const key of new Set(saved.flatMap((p) => p.scenes.map((s) => s.file)))) {
      const blob = key && await ask<Blob | undefined>(files.get(key));
      if (!key || !blob) continue;
      keys.set(blob, key);
      blobs.set(key, blob);
    }
    return saved.map((p): Project => ({
      ...p,
      scenes: p.scenes.flatMap(({ file, blob, ...s }) => {
        const body = blob ?? (file ? blobs.get(file) : undefined);
        return body ? [{ ...s, blob: body }] : [];
      }),
    }));
  });
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}
