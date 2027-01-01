/** 作者のほかのアプリの一覧へ。入力中の内容が消えないように、新しいタブで開く */
export function MoreApps({ className = '' }: { className?: string }) {
  const count = () => {
    // 押された回数だけを数える。入力した内容は送らない
    const va = (window as { va?: (event: string, data: object) => void }).va;
    va?.('pageview', { route: '/more', path: '/more' });
  };
  return (
    <a
      href="https://app-lab-tau.vercel.app/?from=prone"
      target="_blank"
      rel="noopener noreferrer"
      onClick={count}
      className={`mx-auto flex min-h-[52px] w-fit items-center gap-2.5 whitespace-nowrap rounded-full border border-slate-300 bg-white py-1.5 pl-1.5 pr-5 text-[15px] font-bold leading-tight text-slate-900 no-underline hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 print:hidden ${className}`}
    >
      <img src="/cat.jpg?v=2" alt="" width={40} height={40} className="h-10 w-10 rounded-full" />
      ほかのアプリを見る
    </a>
  );
}
