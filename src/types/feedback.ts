export type FeedbackCategory = 'ui' | 'feature' | 'bug' | 'other';

export interface FeedbackCategoryOption {
  id: FeedbackCategory;
  label: string;
  description: string;
}

export const FEEDBACK_CATEGORIES: FeedbackCategoryOption[] = [
  {
    id: 'ui',
    label: '使いやすさ・UI改善',
    description: '画面の見やすさや操作導線について',
  },
  {
    id: 'feature',
    label: '新機能のリクエスト',
    description: 'あると嬉しい機能やアイデア',
  },
  {
    id: 'bug',
    label: '不具合・バグ報告',
    description: '動作エラーや表示崩れなど',
  },
  {
    id: 'other',
    label: 'その他',
    description: '感想・応援メッセージ・ご質問など',
  },
];

export interface UserFeedbackEntry {
  id: string;
  category: FeedbackCategory;
  comment: string;
  contact?: string;
  createdAtTs: number;
  pagePath?: string;
}

export interface NewFeedbackInput {
  category: FeedbackCategory;
  comment: string;
  contact?: string;
}

export function getFeedbackCategoryLabel(category: FeedbackCategory): string {
  return (
    FEEDBACK_CATEGORIES.find((item) => item.id === category)?.label ?? 'その他'
  );
}
