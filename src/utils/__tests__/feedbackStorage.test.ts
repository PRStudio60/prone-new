import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearTrackedEvents, getTrackedEvents } from '../analytics';
import {
  clearFeedbackEntries,
  loadFeedbackEntries,
  submitUserFeedback,
} from '../feedbackStorage';
import { MONETIZATION_FEATURE_FLAGS } from '../monetizationUtils';

describe('Feedback storage & analytics integration', () => {
  beforeEach(() => {
    clearFeedbackEntries();
    clearTrackedEvents();
    vi.spyOn(console, 'info').mockImplementation(() => {});
  });

  it('persists submitted feedback and emits a feedback_submit analytics event', () => {
    const entry = submitUserFeedback({
      category: 'feature',
      comment: '検索履歴のショートカットがあると嬉しいです',
      contact: '@test_user',
    });

    expect(entry.id).toMatch(/^fb-/);
    expect(entry.category).toBe('feature');
    expect(entry.comment).toBe('検索履歴のショートカットがあると嬉しいです');
    expect(entry.contact).toBe('@test_user');

    const stored = loadFeedbackEntries();
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe(entry.id);

    const events = getTrackedEvents();
    expect(events.some((e) => e.name === 'feedback_submit')).toBe(true);
  });

  it('keeps paid tier and tipping UI flags disabled during free beta', () => {
    expect(MONETIZATION_FEATURE_FLAGS.showPaidTierOptions).toBe(false);
    expect(MONETIZATION_FEATURE_FLAGS.enableTippingUi).toBe(false);
  });
});
