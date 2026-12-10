import {
  DisclosureType,
  PRVideo,
  PlanTier,
  VideoCtaLink,
  VideoMonetizationMeta,
} from '../types/video';

export interface ResolvedMonetizationMeta {
  planTier: PlanTier;
  disclosureType: DisclosureType;
  isSponsored: boolean;
  isBoosted: boolean;
  priorityScore: number;
  cta: VideoCtaLink | null;
  tippingEnabled: boolean;
  expiresAtTs: number | null;
  isExpired: boolean;
}

/**
 * Feature flags controlling whether future monetization UI controls are displayed.
 * Kept false during the completely free beta to avoid any billing/paid-plan confusion.
 */
export const MONETIZATION_FEATURE_FLAGS = {
  showPaidTierOptions: false,
  enableTippingUi: false,
} as const;

export const PLAN_TIER_LABELS: Record<PlanTier, string> = {
  free: '無料プラン（標準）',
  standard: 'スタンダード（CTA拡張）',
  pro: 'プロ（注目・優先枠）',
  sponsor: 'スポンサー（公式PR枠）',
};

export interface DisclosureBadgeMeta {
  badgeText: string;
  longLabel: string;
  legalNote: string;
}

/**
 * Safely validates external CTA URLs so only http/https links are rendered.
 */
export function sanitizeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Normalizes optional monetization metadata with safe defaults so legacy/sample items
 * lacking `monetization` never throw or behave unexpectedly.
 */
export function resolveVideoMonetization(
  video: { monetization?: VideoMonetizationMeta } | null | undefined,
  nowTs = Date.now()
): ResolvedMonetizationMeta {
  const raw = video?.monetization;
  const planTier: PlanTier = raw?.planTier ?? 'free';
  const isSponsored = Boolean(raw?.isSponsored || planTier === 'sponsor');
  const rawDisclosure: DisclosureType = raw?.disclosureType ?? 'none';
  const disclosureType: DisclosureType =
    rawDisclosure === 'none' && isSponsored ? 'sponsor' : rawDisclosure;
  const isBoosted = Boolean(raw?.isBoosted || planTier === 'pro');
  const priorityScore =
    typeof raw?.priorityScore === 'number' && Number.isFinite(raw.priorityScore)
      ? raw.priorityScore
      : 0;

  const safeCtaUrl = sanitizeExternalUrl(raw?.cta?.url);
  const cta: VideoCtaLink | null = safeCtaUrl
    ? {
        label: raw?.cta?.label?.trim() || '詳細・公式サイトを見る',
        url: safeCtaUrl,
      }
    : null;

  const expiresAtTs =
    typeof raw?.expiresAtTs === 'number' && Number.isFinite(raw.expiresAtTs)
      ? raw.expiresAtTs
      : null;

  return {
    planTier,
    disclosureType,
    isSponsored,
    isBoosted,
    priorityScore,
    cta,
    tippingEnabled: Boolean(raw?.tippingEnabled),
    expiresAtTs,
    isExpired: expiresAtTs !== null && expiresAtTs <= nowTs,
  };
}

export function isVideoListingActive(
  video: { monetization?: VideoMonetizationMeta },
  nowTs = Date.now()
): boolean {
  return !resolveVideoMonetization(video, nowTs).isExpired;
}

/**
 * Returns regulatory-compliant label text for promotional / sponsored content
 * in accordance with Japan's Act against Unjustifiable Premiums and Misleading Representations (ステマ規制).
 */
export function getDisclosureLabelMeta(
  disclosureType?: DisclosureType,
  isSponsored?: boolean
): DisclosureBadgeMeta | null {
  const resolved: DisclosureType =
    disclosureType && disclosureType !== 'none'
      ? disclosureType
      : isSponsored
        ? 'sponsor'
        : 'none';

  switch (resolved) {
    case 'pr':
      return {
        badgeText: 'PR',
        longLabel: 'PR・広告',
        legalNote: '景品表示法に基づくプロモーション表記（広告・PR）',
      };
    case 'sponsor':
      return {
        badgeText: 'PR / スポンサー',
        longLabel: 'スポンサー提供（PR）',
        legalNote: 'スポンサー提供枠としての広告・プロモーション表記',
      };
    case 'affiliate':
      return {
        badgeText: 'PR / 提携',
        longLabel: '提携・アフィリエイト（PR）',
        legalNote: '提携リンクを含むプロモーション表記',
      };
    default:
      return null;
  }
}

/**
 * Selects active sponsored or boosted videos for feed highlight slots.
 */
export function extractSponsoredVideos(
  videos: PRVideo[],
  limit = 2,
  nowTs = Date.now()
): PRVideo[] {
  return videos
    .filter((video) => {
      const meta = resolveVideoMonetization(video, nowTs);
      return !meta.isExpired && (meta.isSponsored || meta.isBoosted);
    })
    .sort((a, b) => {
      const metaA = resolveVideoMonetization(a, nowTs);
      const metaB = resolveVideoMonetization(b, nowTs);
      if (metaB.priorityScore !== metaA.priorityScore) {
        return metaB.priorityScore - metaA.priorityScore;
      }
      return b.createdAtTs - a.createdAtTs;
    })
    .slice(0, limit);
}
