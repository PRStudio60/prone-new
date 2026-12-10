import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  HeartHandshake,
  Link2,
  Megaphone,
  Sparkles,
} from 'lucide-react';
import {
  DisclosureType,
  PRVideo,
  PlanTier,
  VideoCtaLink,
  VideoMonetizationMeta,
} from '../types/video';
import { trackEvent } from '../utils/analytics';
import {
  MONETIZATION_FEATURE_FLAGS,
  PLAN_TIER_LABELS,
  getDisclosureLabelMeta,
  resolveVideoMonetization,
  sanitizeExternalUrl,
} from '../utils/monetizationUtils';
import { formatTimer, getCategoryMeta } from '../utils/videoUtils';

/* -------------------------------------------------------------------------- */
/* 1. Legal Disclosure Label (景品表示法・ステルスマーケティング規制対応)      */
/* -------------------------------------------------------------------------- */

interface DisclosureBadgeProps {
  disclosureType?: DisclosureType;
  isSponsored?: boolean;
  compact?: boolean;
}

export const DisclosureBadge: React.FC<DisclosureBadgeProps> = ({
  disclosureType,
  isSponsored,
  compact = false,
}) => {
  const meta = getDisclosureLabelMeta(disclosureType, isSponsored);
  if (!meta) return null;

  return (
    <span
      title={meta.legalNote}
      aria-label={meta.legalNote}
      className={`inline-flex items-center gap-1 rounded-md border border-[#8F7AE5]/60 bg-[#0F1117]/90 text-[#D8D0FA] font-semibold tracking-wide whitespace-nowrap shrink-0 ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      }`}
    >
      <Megaphone className="w-3 h-3 text-[#A794F6]" aria-hidden="true" />
      <span>{compact ? meta.badgeText : meta.longLabel}</span>
    </span>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Feed / Timeline Sponsored & Boosted Slot                                */
/* -------------------------------------------------------------------------- */

interface SponsoredFeedSlotProps {
  sponsoredVideos: PRVideo[];
  placement: 'timeline' | 'trending';
  onOpenTheater: (videoId: string) => void;
  onTogglePreview?: (videoId: string) => void;
  previewPlayingId?: string | null;
}

export const SponsoredFeedSlot: React.FC<SponsoredFeedSlotProps> = ({
  sponsoredVideos,
  placement,
  onOpenTheater,
  onTogglePreview,
  previewPlayingId,
}) => {
  if (sponsoredVideos.length === 0) return null;

  return (
    <section
      aria-label="注目のPR・スポンサー枠"
      data-slot={`sponsored-feed-${placement}`}
      className="rounded-xl bg-[var(--bg-surface)] border border-[#8F7AE5]/40 p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[#8F7AE5]" aria-hidden="true" />
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            注目のプロモーション枠
          </span>
        </div>
        <span className="text-[10px] text-[var(--text-subtle)]">
          景品表示法に基づくPR表記
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {sponsoredVideos.map((video) => {
          const meta = resolveVideoMonetization(video);
          const category = getCategoryMeta(video.category);
          const isPreviewing = previewPlayingId === video.id;

          return (
            <div
              key={video.id}
              className="flex items-center gap-3 p-2.5 rounded-lg bg-[var(--bg-input)]/70 border border-[var(--border-hairline)] hover:border-[#8F7AE5]/60 transition-colors"
            >
              <button
                type="button"
                onClick={() => {
                  trackEvent('video_theater_open', {
                    videoId: video.id,
                    category: video.category,
                    properties: { source: `sponsored_slot_${placement}` },
                  });
                  onOpenTheater(video.id);
                }}
                className="relative w-24 h-14 rounded-md overflow-hidden border border-[var(--border-hairline)] bg-[#0F1117] shrink-0 cursor-pointer"
                aria-label={`${video.title}を拡大視聴`}
              >
                <img
                  src={video.thumbnailUrl}
                  alt={video.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-[#0F1117]/85 text-[10px] font-mono tabular-nums text-[#F1F3F9]">
                  {formatTimer(video.durationSec)}
                </span>
              </button>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <DisclosureBadge
                    disclosureType={meta.disclosureType}
                    isSponsored={meta.isSponsored}
                    compact
                  />
                  <span className="text-[11px] text-[var(--text-subtle)] truncate">
                    {category.shortLabel} · {video.creatorName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenTheater(video.id)}
                  className="block text-left text-xs font-semibold text-[var(--text-primary)] hover:text-[#5E6AD2] line-clamp-1 cursor-pointer"
                >
                  {video.title}
                </button>
                <div className="flex items-center gap-2 pt-0.5">
                  {onTogglePreview && (
                    <button
                      type="button"
                      onClick={() => onTogglePreview(video.id)}
                      className="text-[11px] font-medium text-[#5E6AD2] hover:underline cursor-pointer"
                    >
                      {isPreviewing ? 'プレビュー停止' : '60秒プレビュー'}
                    </button>
                  )}
                  {meta.cta && (
                    <a
                      href={meta.cta.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        trackEvent('video_cta_click', {
                          videoId: video.id,
                          category: video.category,
                          properties: {
                            ctaUrl: meta.cta?.url,
                            source: `sponsored_slot_${placement}`,
                          },
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <span>{meta.cta.label}</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Spotlight Modal CTA Slot (詳細リンク・お問い合わせ導線)                 */
/* -------------------------------------------------------------------------- */

interface SpotlightCtaSlotProps {
  video: PRVideo;
  onCtaClick?: (video: PRVideo, cta: VideoCtaLink) => void;
}

export const SpotlightCtaSlot: React.FC<SpotlightCtaSlotProps> = ({
  video,
  onCtaClick,
}) => {
  const meta = resolveVideoMonetization(video);
  if (!meta.cta) return null;

  return (
    <div
      data-slot="spotlight-cta"
      className="rounded-lg bg-[#5E6AD2]/10 border border-[#5E6AD2]/35 p-3 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
          詳細リンク・お問い合わせ導線
        </span>
        <DisclosureBadge
          disclosureType={meta.disclosureType}
          isSponsored={meta.isSponsored}
          compact
        />
      </div>
      <a
        href={meta.cta.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          trackEvent('video_cta_click', {
            videoId: video.id,
            category: video.category,
            properties: {
              ctaLabel: meta.cta?.label,
              ctaUrl: meta.cta?.url,
              planTier: meta.planTier,
            },
          });
          if (meta.cta) {
            onCtaClick?.(video, meta.cta);
          }
        }}
        className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#5E6AD2] hover:bg-[#6B77DE] text-xs font-semibold text-white transition-colors"
      >
        <span>{meta.cta.label}</span>
        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
      </a>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. Spotlight Modal Creator Support / Tipping Slot                          */
/* -------------------------------------------------------------------------- */

interface SpotlightSupportSlotProps {
  video: PRVideo;
  onSupportClick?: (video: PRVideo) => void;
}

export const SpotlightSupportSlot: React.FC<SpotlightSupportSlotProps> = ({
  video,
  onSupportClick,
}) => {
  const [supportMessage, setSupportMessage] = useState('');
  const meta = resolveVideoMonetization(video);

  if (!MONETIZATION_FEATURE_FLAGS.enableTippingUi || !meta.tippingEnabled) {
    return null;
  }

  return (
    <div
      data-slot="spotlight-support"
      className="rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] p-3 flex flex-col gap-2"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--text-primary)]">
          投稿者・活動を応援する
        </span>
        <button
          type="button"
          onClick={() => {
            trackEvent('video_support_click', {
              videoId: video.id,
              category: video.category,
              properties: { creatorName: video.creatorName },
            });
            setSupportMessage('応援シグナルを記録しました（決済連携準備中）');
            onSupportClick?.(video);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4C9A7A]/15 border border-[#4C9A7A]/45 text-xs font-medium text-[#4C9A7A] hover:bg-[#4C9A7A]/25 transition-colors cursor-pointer"
        >
          <HeartHandshake className="w-3.5 h-3.5" aria-hidden="true" />
          <span>応援・サポート</span>
        </button>
      </div>
      {supportMessage && (
        <p className="text-[11px] text-[#4C9A7A]">{supportMessage}</p>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. Post Modal Publish / Monetization Extension Slot                        */
/* -------------------------------------------------------------------------- */

interface PostPublishOptionsSlotProps {
  value: VideoMonetizationMeta;
  onChange: (next: VideoMonetizationMeta) => void;
  disabled?: boolean;
}

export const PostPublishOptionsSlot: React.FC<PostPublishOptionsSlotProps> = ({
  value,
  onChange,
  disabled = false,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const rawCtaUrl = value.cta?.url ?? '';
  const hasInvalidUrl =
    rawCtaUrl.trim().length > 0 && sanitizeExternalUrl(rawCtaUrl) === null;
  const disclosureActive =
    (value.disclosureType && value.disclosureType !== 'none') || Boolean(value.isSponsored);

  return (
    <div
      data-slot="post-publish-options"
      className="rounded-lg bg-[var(--bg-input)]/70 border border-[var(--border-hairline)] overflow-hidden"
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsExpanded((prev) => !prev)}
        aria-expanded={isExpanded}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-input)] transition-colors cursor-pointer disabled:opacity-50"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Link2 className="w-3.5 h-3.5 text-[#5E6AD2] shrink-0" aria-hidden="true" />
          <span className="text-xs font-medium text-[var(--text-primary)] truncate">
            公開オプション・詳細リンク（CTA）／PR表記設定（任意）
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-[#4C9A7A] font-medium hidden sm:inline">
            完全無料
          </span>
          {isExpanded ? (
            <ChevronUp className="w-4 h-4 text-[var(--text-muted)]" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--text-muted)]" aria-hidden="true" />
          )}
        </div>
      </button>

      {isExpanded && (
        <div className="px-3.5 pb-3.5 pt-2 border-t border-[var(--border-hairline)] space-y-3">
          {/* External CTA Link */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label
                htmlFor="pr-cta-url"
                className="block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                詳細・予約・公式サイトURL（任意）
              </label>
              <input
                id="pr-cta-url"
                type="url"
                disabled={disabled}
                value={rawCtaUrl}
                onChange={(e) =>
                  onChange({
                    ...value,
                    cta: {
                      label: value.cta?.label ?? '詳細・公式サイトを見る',
                      url: e.target.value,
                    },
                  })
                }
                placeholder="https://example.com/campaign"
                className={`w-full px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border text-xs text-[var(--text-primary)] placeholder-[var(--text-subtle)] focus:outline-none ${
                  hasInvalidUrl
                    ? 'border-[#F06B7E]'
                    : 'border-[var(--border-hairline)] focus:border-[#5E6AD2]'
                }`}
              />
              {hasInvalidUrl && (
                <p className="text-[10px] text-[#F06B7E]">
                  http:// または https:// から始まる有効なURLを入力してください
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label
                htmlFor="pr-cta-label"
                className="block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                リンクボタンの表示名（任意）
              </label>
              <input
                id="pr-cta-label"
                type="text"
                disabled={disabled}
                maxLength={28}
                value={value.cta?.label ?? ''}
                onChange={(e) =>
                  onChange({
                    ...value,
                    cta: {
                      label: e.target.value,
                      url: value.cta?.url ?? '',
                    },
                  })
                }
                placeholder="例：公式サイト・詳細を見る"
                className="w-full px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder-[var(--text-subtle)] focus:outline-none focus:border-[#5E6AD2]"
              />
            </div>
          </div>

          {/* Legal Disclosure (& future Tipping Toggle behind feature flag) */}
          <div
            className={`grid grid-cols-1 ${
              MONETIZATION_FEATURE_FLAGS.enableTippingUi ? 'sm:grid-cols-2' : ''
            } gap-2.5`}
          >
            <label className="flex items-start gap-2 p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] cursor-pointer">
              <input
                type="checkbox"
                disabled={disabled}
                checked={disclosureActive}
                onChange={(e) =>
                  onChange({
                    ...value,
                    disclosureType: e.target.checked ? 'pr' : 'none',
                  })
                }
                className="mt-0.5 accent-[#5E6AD2] cursor-pointer"
              />
              <span className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                <strong className="font-medium text-[var(--text-primary)] block">
                  「PR・広告」表記を明示する
                </strong>
                商品提供・タイアップ等の広告案件の場合は景品表示法に基づきオンにしてください。
              </span>
            </label>

            {MONETIZATION_FEATURE_FLAGS.enableTippingUi && (
              <label className="flex items-start gap-2 p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] cursor-pointer">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={Boolean(value.tippingEnabled)}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      tippingEnabled: e.target.checked,
                    })
                  }
                  className="mt-0.5 accent-[#5E6AD2] cursor-pointer"
                />
                <span className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  <strong className="font-medium text-[var(--text-primary)] block">
                    応援・サポート枠を表示する
                  </strong>
                  拡大視聴画面に応援アクション枠を表示します。
                </span>
              </label>
            )}
          </div>

          {MONETIZATION_FEATURE_FLAGS.showPaidTierOptions ? (
            <div className="space-y-1">
              <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
                公開プラン
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(['free', 'standard', 'pro', 'sponsor'] as PlanTier[]).map((tier) => {
                  const isSelected = (value.planTier ?? 'free') === tier;
                  return (
                    <button
                      key={tier}
                      type="button"
                      disabled={disabled}
                      onClick={() => onChange({ ...value, planTier: tier })}
                      className={`px-2 py-1.5 rounded-md border text-[11px] text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#5E6AD2]/15 border-[#5E6AD2] text-[var(--text-primary)] font-medium'
                          : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <span className="block truncate">{PLAN_TIER_LABELS[tier]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-[var(--text-muted)]">
              ※試験運用中は詳細リンクの設定を含め、すべての機能を完全無料でご利用いただけます。
            </p>
          )}
        </div>
      )}
    </div>
  );
};
