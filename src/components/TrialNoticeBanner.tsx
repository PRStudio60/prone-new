import React from 'react';
import { FlaskConical, MessageSquarePlus } from 'lucide-react';

interface TrialNoticeBannerProps {
  onOpenFeedbackModal?: () => void;
}

export const TrialNoticeBanner: React.FC<TrialNoticeBannerProps> = ({
  onOpenFeedbackModal,
}) => {
  return (
    <section
      aria-label="完全無料・試験運用のお知らせ"
      className="w-full rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-4 py-3 shadow-[0_1px_2px_rgba(15,17,23,0.03)]"
    >
      <div className="flex items-start gap-3">
        <div
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#5E6AD2]/12 border border-[#5E6AD2]/25 text-[#5E6AD2] dark:text-[#A6B0FA]"
          aria-hidden="true"
        >
          <FlaskConical className="h-3.5 w-3.5" />
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <span className="inline-flex items-center rounded-md bg-[#4C9A7A]/14 border border-[#4C9A7A]/35 px-2 py-0.5 text-[11px] font-semibold text-[#4C9A7A] shrink-0">
                完全無料・ベータ試験運用中
              </span>
              <p className="text-xs sm:text-[13px] font-medium text-[var(--text-primary)] leading-relaxed break-words">
                現在はすべての機能を完全無料でご利用いただけます（課金や有料プランの請求は一切発生しません）。
              </p>
            </div>

            {onOpenFeedbackModal && (
              <button
                type="button"
                onClick={onOpenFeedbackModal}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[#5E6AD2]/60 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[#5E6AD2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MessageSquarePlus className="w-3.5 h-3.5 text-[#5E6AD2]" aria-hidden="true" />
                <span>ご意見・不具合報告</span>
              </button>
            )}
          </div>

          <p className="text-[11px] sm:text-xs text-[var(--text-muted)] leading-relaxed break-words">
            まずは気軽に動画投稿・視聴をお試しください。試験運用中のため、予告なく仕様変更やメンテナンスを行う場合や、やむを得ず投稿データがリセットされる可能性がございます（可能な限りデータを引き継げるよう努めます）。
          </p>
        </div>
      </div>
    </section>
  );
};
