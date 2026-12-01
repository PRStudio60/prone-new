import { describe, expect, it } from 'vitest';
import { AbuseTrackerState } from '../../types/moderation';
import {
  DEFAULT_MODERATION_POLICY,
  evaluateAbuseRateLimit,
  evaluateTextAndMetadataModeration,
  mergeModerationResults,
  recordSubmissionAttempt,
  recordViolationAttempt,
  validateVideoUploadFile,
} from '../moderationRules';

describe('PROne text & metadata moderation rule engine', () => {
  it('approves normal PR video submissions with low risk score', () => {
    const res = evaluateTextAndMetadataModeration({
      title: '渋谷区コミュニティカフェ 1分間紹介PR',
      summary: '地域のつながりを育むカフェの新しいイベントと季節メニューをご紹介します。',
      creatorName: '渋谷カフェ運営チーム',
      creatorRole: '地域店舗',
      hashtags: ['#地域PR', '#カフェ'],
      captionsText: '00:00 — 毎朝焼きたてのパンをご用意しています。',
      durationSec: 60,
    });

    expect(res.action).toBe('approved');
    expect(res.riskLevel).toBe('low');
    expect(res.score).toBeLessThan(DEFAULT_MODERATION_POLICY.mediumRiskThreshold);
    expect(res.categories).toEqual(['safe']);
  });

  it('blocks high-risk sexual, violent/illegal, harassment, and scam content immediately', () => {
    const sexual = evaluateTextAndMetadataModeration({
      title: '無修正アダルト動画の限定案内',
      summary: '秘密のサイトはこちら',
      creatorName: '匿名',
      creatorRole: '',
      hashtags: [],
      captionsText: '',
      durationSec: 45,
    });
    expect(sexual.action).toBe('blocked');
    expect(sexual.riskLevel).toBe('high');
    expect(sexual.categories).toContain('sexual');
    expect(sexual.userMessage).toContain('利用規約や安全基準に反する可能性があるため投稿できませんでした');

    const illegal = evaluateTextAndMetadataModeration({
      title: '即日高収入！闇バイト受け子募集',
      summary: '初心者歓迎',
      creatorName: 'リクルーター',
      creatorRole: '',
      hashtags: [],
      captionsText: '',
      durationSec: 30,
    });
    expect(illegal.action).toBe('blocked');
    expect(illegal.riskLevel).toBe('high');
    expect(illegal.categories).toContain('violence');

    const scam = evaluateTextAndMetadataModeration({
      title: '1日5分で月収100万！必ず儲かる投資',
      summary: 'LINE登録で現金配布中',
      creatorName: '投資クラブ',
      creatorRole: '',
      hashtags: [],
      captionsText: '',
      durationSec: 60,
    });
    expect(scam.action).toBe('blocked');
    expect(scam.riskLevel).toBe('high');
    expect(scam.categories).toContain('spam');
  });

  it('holds medium-risk / gray-zone posts and suspicious redirect domains as pending_review', () => {
    const suspiciousLink = evaluateTextAndMetadataModeration({
      title: '新サービスローンチのご案内',
      summary: '詳細はこちらの短縮URLからご確認ください https://bit.ly/example-promo',
      creatorName: 'テスト広報',
      creatorRole: 'スタートアップ',
      hashtags: ['#PR'],
      captionsText: '',
      durationSec: 60,
    });

    expect(suspiciousLink.action).toBe('pending_review');
    expect(suspiciousLink.riskLevel).toBe('medium');
    expect(suspiciousLink.categories).toContain('spam');
    expect(suspiciousLink.score).toBeGreaterThanOrEqual(
      DEFAULT_MODERATION_POLICY.mediumRiskThreshold
    );
    expect(suspiciousLink.score).toBeLessThan(DEFAULT_MODERATION_POLICY.highRiskThreshold);
  });

  it('detects risky expressions inside audioTranscript and custom NG words', () => {
    const transcriptHit = evaluateTextAndMetadataModeration({
      title: '日常Vlog 60秒',
      summary: '普段の様子を紹介します',
      creatorName: 'テストユーザー',
      creatorRole: '',
      hashtags: [],
      captionsText: '',
      audioTranscript: 'この動画の続きは必ず儲かる秘密リンクを見てください',
      durationSec: 60,
      policy: {
        customNgWords: ['秘密リンク'],
      },
    });

    expect(transcriptHit.action).toBe('blocked');
    expect(transcriptHit.riskLevel).toBe('high');
    expect(transcriptHit.findings.some((f) => f.modality === 'audio_transcript')).toBe(true);
  });
});

describe('Video upload validation, rate limiting, and multimodal merging', () => {
  it('validates allowed video formats and enforces file size limit', () => {
    expect(
      validateVideoUploadFile({ name: 'promo.mp4', size: 10 * 1024 * 1024, type: 'video/mp4' })
    ).toEqual({ valid: true });

    expect(
      validateVideoUploadFile({ name: 'promo.webm', size: 5 * 1024 * 1024, type: 'video/webm' })
    ).toEqual({ valid: true });

    const badExt = validateVideoUploadFile({
      name: 'malware.exe',
      size: 1024,
      type: 'application/x-msdownload',
    });
    expect(badExt.valid).toBe(false);

    const oversized = validateVideoUploadFile({
      name: 'huge.mp4',
      size: 65 * 1024 * 1024,
      type: 'video/mp4',
    });
    expect(oversized.valid).toBe(false);
  });

  it('enforces rapid-posting rate limits and temporary cooldown after consecutive violations', () => {
    const baseTime = 1_700_000_000_000;
    let tracker: AbuseTrackerState = {
      recentSubmissionTimestamps: [],
      violationTimestamps: [],
      cooldownUntilTs: null,
    };

    tracker = recordSubmissionAttempt(tracker, baseTime);
    tracker = recordSubmissionAttempt(tracker, baseTime + 5_000);
    tracker = recordSubmissionAttempt(tracker, baseTime + 10_000);

    const rateBlocked = evaluateAbuseRateLimit(tracker, baseTime + 15_000);
    expect(rateBlocked.allowed).toBe(false);
    if (!rateBlocked.allowed) {
      expect(rateBlocked.isCooldown).toBe(false);
      expect(rateBlocked.remainingSec).toBeGreaterThan(0);
    }

    // Trigger cooldown after consecutive violations
    tracker = recordViolationAttempt(tracker, baseTime + 20_000);
    tracker = recordViolationAttempt(tracker, baseTime + 25_000);
    const cooldownBlocked = evaluateAbuseRateLimit(tracker, baseTime + 30_000);
    expect(cooldownBlocked.allowed).toBe(false);
    if (!cooldownBlocked.allowed) {
      expect(cooldownBlocked.isCooldown).toBe(true);
    }
  });

  it('merges deterministic rule output with multimodal AI score without downgrading high risk', () => {
    const ruleLow = evaluateTextAndMetadataModeration({
      title: '綺麗な風景',
      summary: '旅の記録',
      creatorName: '旅人',
      creatorRole: '',
      hashtags: [],
      captionsText: '',
      durationSec: 60,
    });

    const mergedWithAiFlag = mergeModerationResults(ruleLow, {
      riskLevel: 'high',
      score: 88,
      categories: ['violence'],
      reason: '動画フレーム内に危険な暴力描写が含まれています。',
      findings: [
        {
          modality: 'video_frame',
          category: 'violence',
          riskLevel: 'high',
          detail: 'フレーム2に暴力的な場面を検出しました。',
        },
      ],
    });

    expect(mergedWithAiFlag.action).toBe('blocked');
    expect(mergedWithAiFlag.riskLevel).toBe('high');
    expect(mergedWithAiFlag.score).toBe(88);
    expect(mergedWithAiFlag.source).toBe('hybrid');
  });
});
