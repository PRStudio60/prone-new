import { NewFeedbackInput, UserFeedbackEntry } from '../types/feedback';
import { trackEvent } from './analytics';

export const FEEDBACK_STORAGE_KEY = 'prone-user-feedback-v1';
const MAX_STORED_FEEDBACK = 100;

let inMemoryFeedbackBuffer: UserFeedbackEntry[] = [];

export function loadFeedbackEntries(): UserFeedbackEntry[] {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(FEEDBACK_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as UserFeedbackEntry[];
        if (Array.isArray(parsed)) {
          inMemoryFeedbackBuffer = parsed
            .filter(
              (item) =>
                item &&
                typeof item.id === 'string' &&
                typeof item.comment === 'string' &&
                typeof item.createdAtTs === 'number'
            )
            .slice(0, MAX_STORED_FEEDBACK);
        }
      }
    } catch {
      // Ignore storage parse or privacy errors and fall back to memory buffer
    }
  }
  return [...inMemoryFeedbackBuffer];
}

export function saveFeedbackEntries(entries: UserFeedbackEntry[]): void {
  inMemoryFeedbackBuffer = entries.slice(0, MAX_STORED_FEEDBACK);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      FEEDBACK_STORAGE_KEY,
      JSON.stringify(inMemoryFeedbackBuffer)
    );
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export function submitUserFeedback(input: NewFeedbackInput): UserFeedbackEntry {
  const trimmedComment = input.comment.trim();
  const trimmedContact = input.contact?.trim() || undefined;

  const entry: UserFeedbackEntry = {
    id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    category: input.category,
    comment: trimmedComment,
    contact: trimmedContact,
    createdAtTs: Date.now(),
    pagePath:
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : undefined,
  };

  const nextList = [entry, ...loadFeedbackEntries()].slice(0, MAX_STORED_FEEDBACK);
  saveFeedbackEntries(nextList);

  trackEvent('feedback_submit', {
    properties: {
      feedbackId: entry.id,
      category: entry.category,
      commentLength: entry.comment.length,
      hasContact: Boolean(entry.contact),
    },
  });

  if (typeof console !== 'undefined') {
    console.info('[PROne Feedback]', {
      id: entry.id,
      category: entry.category,
      comment: entry.comment,
      contact: entry.contact ?? '(未入力)',
      createdAt: new Date(entry.createdAtTs).toISOString(),
    });
  }

  return entry;
}

export function clearFeedbackEntries(): void {
  inMemoryFeedbackBuffer = [];
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(FEEDBACK_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
