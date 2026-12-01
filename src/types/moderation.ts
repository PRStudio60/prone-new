export type ModerationRiskLevel = 'low' | 'medium' | 'high';

export type ModerationCategory =
  | 'safe'
  | 'sexual'
  | 'violence'
  | 'harassment'
  | 'spam'
  | 'abuse_limit';

export type ModerationStatus = 'published' | 'pending_review' | 'blocked';

export type ModerationAction =
  | 'approved'
  | 'pending_review'
  | 'blocked'
  | 'deleted'
  | 'admin_approved'
  | 'admin_deleted';

export type ModerationModality =
  | 'text'
  | 'thumbnail'
  | 'video_frame'
  | 'audio_transcript'
  | 'policy';

export type ModerationSource =
  | 'multimodal_ai'
  | 'rule_engine'
  | 'hybrid'
  | 'manual_admin';

export interface ModerationFinding {
  modality: ModerationModality;
  category: ModerationCategory;
  riskLevel: ModerationRiskLevel;
  detail: string;
}

export interface ModerationResult {
  riskLevel: ModerationRiskLevel;
  score: number;
  categories: ModerationCategory[];
  action: 'approved' | 'pending_review' | 'blocked';
  reason: string;
  userMessage: string;
  findings: ModerationFinding[];
  source: ModerationSource;
  fallbackUsed: boolean;
  aiError?: string;
  checkedAtTs: number;
}

export interface ModerationLogEntry {
  id: string;
  targetVideoId: string;
  title: string;
  creatorName: string;
  riskLevel: ModerationRiskLevel;
  score: number;
  categories: ModerationCategory[];
  action: ModerationAction;
  reason: string;
  source: ModerationSource;
  fallbackUsed: boolean;
  timestamp: number;
}

export interface ModerationPolicyConfig {
  enableAutoModeration: boolean;
  enableMultimodalAi: boolean;
  highRiskThreshold: number;
  mediumRiskThreshold: number;
  maxFileSizeMb: number;
  allowedMimeTypes: string[];
  rateLimitWindowSec: number;
  maxPostsPerWindow: number;
  violationCooldownSec: number;
  maxViolationsBeforeCooldown: number;
  blurPendingMedia: boolean;
  customNgWords: string[];
  suspiciousDomains: string[];
}

export interface AbuseTrackerState {
  recentSubmissionTimestamps: number[];
  violationTimestamps: number[];
  cooldownUntilTs: number | null;
}

export interface ModerationCheckPayload {
  title: string;
  summary: string;
  creatorName: string;
  creatorRole: string;
  hashtags: string[];
  captionsText: string;
  audioTranscript?: string;
  durationSec: number;
  fileSizeBytes?: number;
  fileMimeType?: string;
  thumbnailDataUrl?: string;
  extractedFrames?: string[];
  policy?: Partial<ModerationPolicyConfig>;
}
