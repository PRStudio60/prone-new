import React, { useEffect, useState } from 'react';
import { CheckCircle2, MessageSquarePlus, Send, X } from 'lucide-react';
import {
  FEEDBACK_CATEGORIES,
  FeedbackCategory,
  NewFeedbackInput,
} from '../types/feedback';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitFeedback: (input: NewFeedbackInput) => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  isOpen,
  onClose,
  onSubmitFeedback,
}) => {
  const [category, setCategory] = useState<FeedbackCategory>('ui');
  const [comment, setComment] = useState('');
  const [contact, setContact] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) {
      setSubmitted(false);
      setErrorMsg('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) {
      setErrorMsg('コメント（ご意見・不具合の詳細など）を入力してください。');
      return;
    }

    onSubmitFeedback({
      category,
      comment: comment.trim(),
      contact: contact.trim() || undefined,
    });

    setComment('');
    setContact('');
    setErrorMsg('');
    setSubmitted(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1117]/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5E6AD2]/14 border border-[#5E6AD2]/30 text-[#5E6AD2] dark:text-[#A6B0FA]"
              aria-hidden="true"
            >
              <MessageSquarePlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="feedback-modal-title"
                className="text-base font-semibold text-[var(--text-primary)]"
              >
                ご意見・不具合報告（フィードバック）
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                ベータ版の改善に活かすため、使い心地や気づいた点をお気軽にお聞かせください。
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-input)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="py-6 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#4C9A7A]/15 border border-[#4C9A7A]/35 text-[#4C9A7A]">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                貴重なご意見ありがとうございます！
              </h3>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed max-w-sm mx-auto">
                お送りいただいたフィードバックを記録しました。今後のアップデートや使いやすさの改善に役立ててまいります。
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                続けて別の意見を送る
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-[#5E6AD2] hover:bg-[#6B77DE] text-xs font-medium text-white transition-colors cursor-pointer"
              >
                閉じる
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <p
                role="alert"
                className="text-xs text-[#F59EA9] bg-[#F06B7E]/10 border border-[#F06B7E]/40 rounded-lg px-3.5 py-2.5"
              >
                {errorMsg}
              </p>
            )}

            {/* 1. Category Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                カテゴリを選択 <span className="text-[#5E6AD2]">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {FEEDBACK_CATEGORIES.map((item) => {
                  const active = category === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCategory(item.id)}
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#5E6AD2]/15 border-[#5E6AD2] text-[var(--text-primary)]'
                          : 'bg-[var(--bg-input)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]'
                      }`}
                    >
                      <span className="block text-xs font-medium">{item.label}</span>
                      <span className="block text-[11px] text-[var(--text-subtle)] mt-0.5">
                        {item.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Comment Textarea (Required) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="feedback-comment"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  コメント（自由記述） <span className="text-[#5E6AD2]">*</span>
                </label>
                <span className="text-[11px] font-mono tabular-nums text-[var(--text-subtle)]">
                  {comment.length}/600
                </span>
              </div>
              <textarea
                id="feedback-comment"
                rows={4}
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                maxLength={600}
                placeholder="例：スマホでプレビュー再生したときの操作感が良かった／検索にこんなフィルターが欲しい／○○ボタンを押すと画面が崩れた など"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder-[var(--text-subtle)] focus:outline-none focus:border-[#5E6AD2] resize-none leading-relaxed"
              />
            </div>

            {/* 3. Optional Contact */}
            <div className="space-y-1.5">
              <label
                htmlFor="feedback-contact"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                返信先（XアカウントID・メールアドレスなど・任意）
              </label>
              <input
                id="feedback-contact"
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                maxLength={120}
                placeholder="例：@your_x_handle または name@example.com（空欄のまま送信できます）"
                className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-subtle)] focus:outline-none focus:border-[#5E6AD2]"
              />
            </div>

            {/* Submit Footer */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5E6AD2] hover:bg-[#6B77DE] text-xs font-medium text-white transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>フィードバックを送信</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
