import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

export function Sheet({ title, onClose, children, wide, locked }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; locked?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = '';
    };
  }, []);
  return (
    <dialog ref={ref} aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!locked) onClose();
      }}
      onClick={(e) => e.target === ref.current && !locked && onClose()}
      className={`sheet ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}>
      <div className="flex max-h-[92dvh] flex-col">
        <div className="flex shrink-0 items-center justify-between gap-3 pl-5 pr-2 pt-3">
          <h2 className="text-lg font-bold">{title}</h2>
          {!locked && <button type="button" onClick={onClose} className="icon-btn" aria-label="閉じる"><X className="h-5 w-5" /></button>}
        </div>
        <div className="min-h-0 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2">{children}</div>
      </div>
    </dialog>
  );
}
