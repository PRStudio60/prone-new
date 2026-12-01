import { beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_VIDEOS } from '../../data/initialVideos';
import { PRVideo } from '../../types/video';
import {
  clearTrackedEvents,
  getTrackedEvents,
  registerAnalyticsSink,
  trackEvent,
} from '../analytics';
import {
  extractSponsoredVideos,
  getDisclosureLabelMeta,
  isVideoListingActive,
  resolveVideoMonetization,
  sanitizeExternalUrl,
} from '../monetizationUtils';
import { filterVideos } from '../videoUtils';

describe('Monetization metadata schema & safe fallbacks', () => {
  it('safely resolves defaults when monetization metadata is omitted on sample/legacy videos', () => {
    for (const sample of INITIAL_VIDEOS) {
      const resolved = resolveVideoMonetization(sample);
      expect(resolved.planTier).toBe('free');
      expect(resolved.disclosureType).toBe('none');
      expect(resolved.isSponsored).toBe(false);
      expect(resolved.isBoosted).toBe(false);
      expect(resolved.priorityScore).toBe(0);
      expect(resolved.cta).toBeNull();
      expect(resolved.tippingEnabled).toBe(false);
      expect(resolved.expiresAtTs).toBeNull();
      expect(resolved.isExpired).toBe(false);
    }
  });

  it('sanitizes external CTA URLs and rejects unsafe schemes', () => {
    expect(sanitizeExternalUrl('https://prone.jp/campaign')).toBe('https://prone.jp/campaign');
    expect(sanitizeExternalUrl('http://example.com')).toBe('http://example.com/');
    expect(sanitizeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeExternalUrl('not-a-url')).toBeNull();
    expect(sanitizeExternalUrl('')).toBeNull();
  });

  it('produces regulatory-compliant disclosure labels for PR / sponsor / affiliate', () => {
    expect(getDisclosureLabelMeta('none', false)).toBeNull();
    expect(getDisclosureLabelMeta('pr')?.badgeText).toBe('PR');
    expect(getDisclosureLabelMeta('sponsor')?.badgeText).toBe('PR / スポンサー');
    expect(getDisclosureLabelMeta('none', true)?.badgeText).toBe('PR / スポンサー');
    expect(getDisclosureLabelMeta('affiliate')?.badgeText).toBe('PR / 提携');
  });

  it('filters expired listings and extracts active sponsored/boosted videos by priorityScore', () => {
    const now = Date.now();
    const activeSponsored: PRVideo = {
      ...INITIAL_VIDEOS[0],
      id: 'sponsored-active',
      monetization: {
        planTier: 'sponsor',
        isSponsored: true,
        priorityScore: 100,
        expiresAtTs: now + 60_000,
        cta: { label: '詳細を見る', url: 'https://example.com/pr' },
      },
    };
    const expiredSponsored: PRVideo = {
      ...INITIAL_VIDEOS[1],
      id: 'sponsored-expired',
      monetization: {
        planTier: 'pro',
        isBoosted: true,
        priorityScore: 200,
        expiresAtTs: now - 1000,
      },
    };

    expect(isVideoListingActive(activeSponsored, now)).toBe(true);
    expect(isVideoListingActive(expiredSponsored, now)).toBe(false);

    const extracted = extractSponsoredVideos(
      [...INITIAL_VIDEOS, expiredSponsored, activeSponsored],
      2,
      now
    );
    expect(extracted).toHaveLength(1);
    expect(extracted[0].id).toBe('sponsored-active');

    const filtered = filterVideos([expiredSponsored, ...INITIAL_VIDEOS], {
      category: 'all',
      query: '',
    });
    expect(filtered.some((v) => v.id === 'sponsored-expired')).toBe(false);
  });
});

describe('Centralized analytics tracking foundation', () => {
  beforeEach(() => {
    clearTrackedEvents();
  });

  it('records events safely in memory buffer and invokes registered sinks without throwing', () => {
    const sinkMock = vi.fn();
    const throwingSink = vi.fn(() => {
      throw new Error('SDK failure');
    });

    const unsub1 = registerAnalyticsSink(sinkMock);
    const unsub2 = registerAnalyticsSink(throwingSink);

    const record = trackEvent('video_cta_click', {
      videoId: 'prone-business-01',
      category: 'business',
      properties: { ctaUrl: 'https://example.com' },
    });

    expect(record.name).toBe('video_cta_click');
    expect(record.videoId).toBe('prone-business-01');
    expect(sinkMock).toHaveBeenCalledTimes(1);
    expect(throwingSink).toHaveBeenCalledTimes(1);

    const stored = getTrackedEvents();
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe('video_cta_click');

    unsub1();
    unsub2();
  });
});
