import React from 'react';
import { MessageSquarePlus, Plus, Sparkles, X } from 'lucide-react';

interface WelcomeGuideCardProps {
  onDismiss: () => void;
  onOpenPostModal: () => void;
  onOpenFeedbackModal: () => void;
}

export const WelcomeGuideCard: React.FC<WelcomeGuideCardProps> = ({
  onDismiss,
  onOpenPostModal,
  onOpenFeedbackModal,
}) => {
  return (
    <section
      aria-label="はじめての方向けミニガイド"
      className="w-full rounded-xl bg-[#5E6AD2]/8 border border-[#5E6AD2]/30 px-4 py-3.5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#5E6AD2] text-white"
            aria-hidden="true"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </div>

          <div className="min-w-0 space-y-2">
            <div className="space-y-1">
              <p className="text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] leading-snug">
                PROne（ピーアールワン）ベータ版へようこそ！
              </p>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed break-words">
                PROneは60秒PR動画を気軽に投稿・視聴できる無料テスト版アプリです。まずはサンプル動画の試聴や動画投稿を試してみて、右上の「フィードバック」ボタンから感想や気づいた点を教えてください！
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={onOpenPostModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5E6AD2] hover:bg-[#6B77DE] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>動画を投稿してみる</span>
              </button>

              <button
                type="button"
                onClick={onOpenFeedbackModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[#5E6AD2]/60 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageSquarePlus className="w-3.5 h-3.5 text-[#5E6AD2]" aria-hidden="true" />
                <span>感想・フィードバックを送る</span>
              </button>

              <button
                type="button"
                onClick={onDismiss}
                className="px-2 py-1.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
              >
                閉じる（今後は表示しない）
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="ウェルカム案内を閉じる"
          title="閉じる（今後は表示しない）"
          className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
};
