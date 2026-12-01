import React from 'react';
import { FlaskConical } from 'lucide-react';

export const TrialNoticeBanner: React.FC = () => {
  return (
    <section
      aria-label="試験運用のお知らせ"
      className="w-full rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-4 py-3 shadow-[0_1px_2px_rgba(15,17,23,0.03)]"
    >
      <div className="flex items-start gap-3">
        <div
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#5E6AD2]/12 border border-[#5E6AD2]/25 text-[#5E6AD2] dark:text-[#A6B0FA]"
          aria-hidden="true"
        >
          <FlaskConical className="h-3.5 w-3.5" />
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-flex items-center rounded-md bg-[#5E6AD2]/10 border border-[#5E6AD2]/25 px-1.5 py-0.5 text-[11px] font-medium text-[#5E6AD2] dark:text-[#A6B0FA] shrink-0">
              試験運用中
            </span>
            <p className="text-xs sm:text-[13px] font-medium text-[var(--text-primary)] leading-relaxed break-words">
              まずは気軽に動画投稿をお試しください！スマホ一発撮りや写真スライドショーでも参加できます。
            </p>
          </div>
          <p className="text-[11px] sm:text-xs text-[var(--text-muted)] leading-relaxed break-words">
            ※試験運用中のため、不具合修正や仕様変更を行う場合があります（可能な限りデータは引き継ぎます）。
          </p>
        </div>
      </div>
    </section>
  );
};
