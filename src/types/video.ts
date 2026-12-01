import {
  ModerationCategory,
  ModerationResult,
  ModerationRiskLevel,
  ModerationStatus,
} from './moderation';

export type CategoryId =
  | 'all'
  | 'politics'
  | 'local'
  | 'school'
  | 'personal'
  | 'business';

export type VideoCategoryId = Exclude<CategoryId, 'all'>;

export interface CategoryMeta {
  id: CategoryId;
  emoji: string;
  label: string;
  shortLabel: string;
  description: string;
}

export interface VideoCaption {
  timeSec: number;
  text: string;
}

export interface SlideshowSlide {
  imageUrl: string;
  caption: string;
}

export type PlanTier = 'free' | 'standard' | 'pro' | 'sponsor';

export type DisclosureType = 'none' | 'pr' | 'sponsor' | 'affiliate';

export interface VideoCtaLink {
  label: string;
  url: string;
}

export interface VideoMonetizationMeta {
  /** 投稿プラン種別（未指定時は 'free' にフォールバック） */
  planTier?: PlanTier;
  /** 景品表示法・ステマ規制に基づく広告/PR表記種別（未指定時は 'none'） */
  disclosureType?: DisclosureType;
  /** スポンサー提供枠フラグ */
  isSponsored?: boolean;
  /** 注目・ブースト枠フラグ */
  isBoosted?: boolean;
  /** フィード内での優先表示スコア（数値が高いほど優先） */
  priorityScore?: number;
  /** 外部誘導・詳細リンク（CTA） */
  cta?: VideoCtaLink;
  /** クリエイター応援・チップ機能の有効化フラグ */
  tippingEnabled?: boolean;
  /** 掲載期限タイムスタンプ（ms、未指定または null は無期限） */
  expiresAtTs?: number | null;
}

export interface PRVideo {
  id: string;
  title: string;
  summary: string;
  category: VideoCategoryId;
  durationSec: number;
  creatorName: string;
  creatorHandle: string;
  creatorRole: string;
  creatorInitials: string;
  creatorAccent: string;
  hashtags: string[];
  thumbnailUrl: string;
  videoUrl?: string;
  slides?: SlideshowSlide[];
  captions: VideoCaption[];
  audioTranscript?: string;
  views: number;
  likes: number;
  postedAtLabel: string;
  createdAtTs: number;
  liked?: boolean;
  bookmarked?: boolean;
  isSample?: boolean;
  moderationStatus?: ModerationStatus;
  moderationScore?: number;
  moderationRiskLevel?: ModerationRiskLevel;
  moderationReason?: string;
  moderationCategories?: ModerationCategory[];
  /** 将来の収益化・広告・CTA導線拡張用オプショナルメタデータ */
  monetization?: VideoMonetizationMeta;
}

export type SortMode = 'latest' | 'popular';
export type ViewMode = 'timeline' | 'trending' | 'saved';
export type TrendingPeriod = 'weekly' | 'alltime';

export interface NewVideoInput {
  title: string;
  summary: string;
  category: VideoCategoryId;
  durationSec: number;
  creatorName: string;
  creatorRole: string;
  hashtagsInput: string;
  thumbnailUrl: string;
  videoUrl?: string;
  slides?: SlideshowSlide[];
  captions?: VideoCaption[];
  audioTranscript?: string;
  moderationResult?: ModerationResult;
  monetization?: VideoMonetizationMeta;
}

export interface RankedVideoItem {
  rank: number;
  video: PRVideo;
  trendScore: number;
  growthLabel: string;
}
