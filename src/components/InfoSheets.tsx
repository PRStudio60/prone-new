import { useState } from 'react';
import { Sheet } from './Sheet';

export function InfoSheet({ onClose, onFeedback }: { onClose: () => void; onFeedback: () => void }) {
  return (
    <Sheet title="使い方・写真の扱い" onClose={onClose}>
      <div className="space-y-5 text-[15px] leading-relaxed">
        <ol className="space-y-2">
          {['写真や動画を選びます（12こまで）。20秒以上の動画だけを選ぶと、良い場面を自動で選べます。', 'それぞれに、ひとことを添えます。空のままでもかまいません。', '「動画にする」を押すと、60秒以内のMP4動画ができます。'].map((t, i) => (
            <li key={t} className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white">{i + 1}</span>{t}</li>
          ))}
        </ol>
        <section><h3 className="font-bold">写真や動画の扱い</h3><p className="mt-1">動画は、お使いの端末の中で作ります。選んだ写真・動画・文章を、このアプリが外に送ることはありません。開かれた回数だけは、Vercelのアクセス解析で数えています（Cookieは使いません）。</p></section>
        <section><h3 className="font-bold">長い動画を使うとき</h3><p className="mt-1">1本1GBまで使えます。3分くらいなら、4KよりフルHDで撮ると軽く作れます。端末に、動画と同じくらいの空き容量が必要です。</p></section>
        <section><h3 className="font-bold">保存について</h3><p className="mt-1">作りかけの内容は、このブラウザの中に残ります。閲覧データを消したり、長く開かなかったりすると、消えることがあります。大切な動画は端末に保存してください。</p></section>
        <section><h3 className="font-bold">音楽について</h3><p className="mt-1">このアプリのために作った曲です。できた動画と一緒に、お店や会社の宣伝にも使えます。</p></section>
        <section><h3 className="font-bold">投稿の前に</h3><p className="mt-1">写っている人の許可と、写真・作品の権利を確かめてください。広告として投稿するときは「PR」などの表示が必要です。選挙に関する動画は、公職選挙法の決まりがあります。</p></section>
        <section><h3 className="font-bold">使えるブラウザ</h3><p className="mt-1">iPhoneはSafari、Androidとパソコンは Chrome の新しい版をおすすめします。</p></section>
        <button type="button" className="btn-sub h-12 w-full" onClick={onFeedback}>ご意見・不具合を送る</button>
      </div>
    </Sheet>
  );
}

export function FeedbackSheet({ onClose }: { onClose: () => void }) {
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'failed' | 'busy'>('idle');
  const [copied, setCopied] = useState(false);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    try {
      const res = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message, contact }) });
      const body = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      setState(res.ok && body?.ok ? 'done' : res.status === 429 ? 'busy' : 'failed');
    } catch {
      setState('failed');
    }
  };
  return (
    <Sheet title="ご意見・不具合" onClose={onClose}>
      {state === 'done' ? (
        <div className="space-y-4 py-2"><p>届きました。ありがとうございます。</p><button type="button" className="btn-main h-12 w-full" onClick={onClose}>閉じる</button></div>
      ) : (
        <form onSubmit={send} className="space-y-3">
          <label className="block text-sm font-bold">気づいたこと<textarea required rows={5} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="例：〇〇のボタンが見つけにくい" className="field mt-1 w-full font-normal" /></label>
          <label className="block text-sm font-bold">返信先（なくてもかまいません）<input maxLength={120} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="例：Xのユーザー名" className="field mt-1 h-12 w-full font-normal" /></label>
          {state === 'busy' && <p role="alert" className="text-sm">続けて送られています。10分ほど待ってからお試しください。</p>}
          {state === 'failed' && (
            <div role="alert" className="rounded-xl bg-amber-100 px-4 py-3 text-sm leading-relaxed">送れませんでした。書いた内容は残っています。時間をおいて、もう一度お試しください。
              <button type="button" className="ml-1 font-bold underline" onClick={() => void navigator.clipboard.writeText(message).then(() => setCopied(true), () => undefined)}>{copied ? 'コピーしました' : '内容をコピー'}</button>
            </div>
          )}
          <button type="submit" disabled={!message.trim() || state === 'sending'} className="btn-main h-14 w-full">{state === 'sending' ? '送っています…' : '送る'}</button>
        </form>
      )}
    </Sheet>
  );
}
