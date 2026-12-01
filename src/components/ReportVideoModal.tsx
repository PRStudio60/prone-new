import React, { useEffect, useState } from 'react';
import { Flag, Send, X } from 'lucide-react';
import { PRVideo } from '../types/video';

export const REPORT_REASONS = [
  '著作権・肖像権の侵害の恐れ',
  '公職選挙法・法令違反・公序良俗違反',
  'スパム・詐欺・不審な外部誘導',
  '誹謗中傷・ハラスメント・不適切表現',
  'その他（内容の誤り・安全性への懸念）',
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

interface ReportVideoModalProps {
  video: PRVideo | null;
  onClose: () => void;
  onSubmitReport: (params: {
    videoId: string;
    reason: ReportReason;
    note: string;
  }) => Promise<void> | void;
}

export const ReportVideoModal: React.FC<ReportVideoModalProps> = ({
  video,
  onClose,
  onSubmitReport,
}) => {
  const [selectedReason, setSelectedReason] = useState<ReportReason>(REPORT_REASONS[0]);
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!video) return;
    setSelectedReason(REPORT_REASONS[0]);
    setNote('');
    setIsSubmitting(false);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [video, onClose]);

  if (!video) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onSubmitReport({
        videoId: video.id,
        reason: selectedReason,
        note: note.trim(),
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0F1117]/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-hairline)]">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F06B7E]/15 border border-[#F06B7E]/35 text-[#F06B7E]">
              <Flag className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="report-modal-title" className="text-sm font-semibold text-[var(--text-primary)]">
                動画を通報（報告）する
              </h2>
              <p className="text-xs text-[var(--text-muted)] line-clamp-1 mt-0.5">
                対象: {video.title}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-input)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              通報理由を選択してください
            </p>
            <div className="space-y-1.5">
              {REPORT_REASONS.map((reason) => {
                const active = selectedReason === reason;
                return (
                  <label
                    key={reason}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#5E6AD2]/14 border-[#5E6AD2] text-[var(--text-primary)] font-medium'
                        : 'bg-[var(--bg-input)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="report-reason"
                      value={reason}
                      checked={active}
                      onChange={() => setSelectedReason(reason)}
                      className="accent-[#5E6AD2]"
                    />
                    <span>{reason}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="report-note" className="block text-xs font-medium text-[var(--text-secondary)]">
              詳細・補足（任意）
            </label>
            <textarea
              id="report-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={200}
              placeholder="具体的な該当箇所や背景があればご記入ください"
              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder-[var(--text-subtle)] focus:outline-none focus:border-[#5E6AD2] resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              キャンセル
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F06B7E] hover:bg-[#e1596d] text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isSubmitting ? '送信中...' : '報告を送信'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
