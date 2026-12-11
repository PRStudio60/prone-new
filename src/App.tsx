import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Maximize2,
  MessageSquarePlus,
  Pause,
  Play,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { CategorySidebar } from './components/CategorySidebar';
import { FeedbackModal } from './components/FeedbackModal';
import { ModerationCenterModal } from './components/ModerationCenterModal';
import { SponsoredFeedSlot } from './components/MonetizationSlots';
import { PostVideoModal } from './components/PostVideoModal';
import { ReportReason, ReportVideoModal } from './components/ReportVideoModal';
import { SavedCollectionView } from './components/SavedCollectionView';
import { SettingsModal } from './components/SettingsModal';
import { SpotlightPlayerModal } from './components/SpotlightPlayerModal';
import { TopBar } from './components/TopBar';
import { TrendingRankingSection } from './components/TrendingRankingSection';
import { TrialNoticeBanner } from './components/TrialNoticeBanner';
import { VideoCard } from './components/VideoCard';
import { WelcomeGuideCard } from './components/WelcomeGuideCard';
import { INITIAL_VIDEOS } from './data/initialVideos';
import { NewFeedbackInput, UserFeedbackEntry } from './types/feedback';
import {
  AbuseTrackerState,
  ModerationLogEntry,
  ModerationPolicyConfig,
  ModerationResult,
} from './types/moderation';
import { DEFAULT_USER_SETTINGS, UserSettings } from './types/settings';
import { CategoryId, NewVideoInput, PRVideo, TrendingPeriod, ViewMode } from './types/video';
import { trackEvent } from './utils/analytics';
import {
  clearFeedbackEntries,
  loadFeedbackEntries,
  submitUserFeedback,
} from './utils/feedbackStorage';
import {
  DEFAULT_MODERATION_POLICY,
  mergePolicyConfig,
  recordSubmissionAttempt,
  recordViolationAttempt,
} from './utils/moderationRules';
import { extractSponsoredVideos } from './utils/monetizationUtils';
import { runContentModerationCheck } from './utils/moderationService';
import { prAudioEngine } from './utils/prAudioEngine';
import {
  CATEGORIES,
  computeTrendingRankings,
  extractTrendingHashtags,
  filterVideos,
  formatTimer,
  getCategoryMeta,
  parseHashtags,
} from './utils/videoUtils';

const SETTINGS_STORAGE_KEY = 'prone-settings-v1';
const BOOKMARKS_STORAGE_KEY = 'prone-bookmarks-v1';
const LIKES_STORAGE_KEY = 'prone-likes-v1';
const MODERATION_POLICY_STORAGE_KEY = 'prone-moderation-policy-v1';
const MODERATION_LOGS_STORAGE_KEY = 'prone-moderation-logs-v1';
const ABUSE_TRACKER_STORAGE_KEY = 'prone-abuse-tracker-v1';
const WELCOME_GUIDE_DISMISSED_KEY = 'prone-welcome-guide-dismissed-v1';

function loadWelcomeGuideDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(WELCOME_GUIDE_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

const DEFAULT_ABUSE_TRACKER: AbuseTrackerState = {
  recentSubmissionTimestamps: [],
  violationTimestamps: [],
  cooldownUntilTs: null,
};

function loadModerationPolicy(): ModerationPolicyConfig {
  try {
    const raw = localStorage.getItem(MODERATION_POLICY_STORAGE_KEY);
    if (!raw) return DEFAULT_MODERATION_POLICY;
    return mergePolicyConfig(JSON.parse(raw) as Partial<ModerationPolicyConfig>);
  } catch {
    return DEFAULT_MODERATION_POLICY;
  }
}

function loadModerationLogs(): ModerationLogEntry[] {
  try {
    const raw = localStorage.getItem(MODERATION_LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ModerationLogEntry[];
    return Array.isArray(parsed) ? parsed.slice(0, 50) : [];
  } catch {
    return [];
  }
}

function loadAbuseTracker(): AbuseTrackerState {
  try {
    const raw = localStorage.getItem(ABUSE_TRACKER_STORAGE_KEY);
    if (!raw) return DEFAULT_ABUSE_TRACKER;
    const parsed = JSON.parse(raw) as Partial<AbuseTrackerState>;
    return {
      recentSubmissionTimestamps: Array.isArray(parsed.recentSubmissionTimestamps)
        ? parsed.recentSubmissionTimestamps
        : [],
      violationTimestamps: Array.isArray(parsed.violationTimestamps)
        ? parsed.violationTimestamps
        : [],
      cooldownUntilTs: typeof parsed.cooldownUntilTs === 'number' ? parsed.cooldownUntilTs : null,
    };
  } catch {
    return DEFAULT_ABUSE_TRACKER;
  }
}

function loadInitialSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_USER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      ...DEFAULT_USER_SETTINGS,
      ...parsed,
      notifications: {
        ...DEFAULT_USER_SETTINGS.notifications,
        ...(parsed.notifications ?? {}),
      },
    };
  } catch {
    return DEFAULT_USER_SETTINGS;
  }
}

function loadInitialVideos(): PRVideo[] {
  try {
    const rawBookmarks = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    const rawLikes = localStorage.getItem(LIKES_STORAGE_KEY);
    const bookmarkSet = rawBookmarks ? new Set<string>(JSON.parse(rawBookmarks) as string[]) : null;
    const likeSet = rawLikes ? new Set<string>(JSON.parse(rawLikes) as string[]) : null;

    return INITIAL_VIDEOS.map((video) => {
      const bookmarked = bookmarkSet ? bookmarkSet.has(video.id) : Boolean(video.bookmarked);
      const wasLikedDefault = Boolean(video.liked);
      const liked = likeSet ? likeSet.has(video.id) : wasLikedDefault;
      const likesDelta = liked === wasLikedDefault ? 0 : liked ? 1 : -1;

      return {
        ...video,
        bookmarked,
        liked,
        likes: Math.max(0, video.likes + likesDelta),
      };
    });
  } catch {
    return INITIAL_VIDEOS;
  }
}

function getInitialTheaterVideoId(videos: PRVideo[]): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const paramId = new URLSearchParams(window.location.search).get('v');
    if (!paramId) return null;
    return videos.some((v) => v.id === paramId) ? paramId : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [videos, setVideos] = useState<PRVideo[]>(loadInitialVideos);
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('timeline');
  const [trendingPeriod, setTrendingPeriod] = useState<TrendingPeriod>('weekly');
  const [previewPlayingId, setPreviewPlayingId] = useState<string | null>(null);
  const [theaterVideoId, setTheaterVideoId] = useState<string | null>(() =>
    getInitialTheaterVideoId(INITIAL_VIDEOS)
  );
  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isModerationModalOpen, setIsModerationModalOpen] = useState(false);
  const [reportingVideo, setReportingVideo] = useState<PRVideo | null>(null);
  const [welcomeGuideDismissed, setWelcomeGuideDismissed] = useState<boolean>(
    loadWelcomeGuideDismissed
  );
  const [feedbackEntries, setFeedbackEntries] = useState<UserFeedbackEntry[]>(
    loadFeedbackEntries
  );

  const [settings, setSettings] = useState<UserSettings>(loadInitialSettings);
  const [isMuted, setIsMuted] = useState<boolean>(() => loadInitialSettings().defaultMuted);

  const [moderationPolicy, setModerationPolicy] = useState<ModerationPolicyConfig>(loadModerationPolicy);
  const [moderationLogs, setModerationLogs] = useState<ModerationLogEntry[]>(loadModerationLogs);
  const [abuseTracker, setAbuseTracker] = useState<AbuseTrackerState>(loadAbuseTracker);
  const [moderationFeedback, setModerationFeedback] = useState<{
    tone: 'warning' | 'info';
    message: string;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Sync theme class (.dark) and persist user settings
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage write errors
    }
  }, [settings]);

  // Persist bookmarked and liked video IDs
  useEffect(() => {
    try {
      const bookmarkedIds = videos.filter((v) => v.bookmarked).map((v) => v.id);
      const likedIds = videos.filter((v) => v.liked).map((v) => v.id);
      localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(bookmarkedIds));
      localStorage.setItem(LIKES_STORAGE_KEY, JSON.stringify(likedIds));
    } catch {
      // Ignore storage errors
    }
  }, [videos]);

  // Persist moderation policy, logs, and abuse tracker
  useEffect(() => {
    try {
      localStorage.setItem(MODERATION_POLICY_STORAGE_KEY, JSON.stringify(moderationPolicy));
      localStorage.setItem(
        MODERATION_LOGS_STORAGE_KEY,
        JSON.stringify(moderationLogs.slice(0, 50))
      );
      localStorage.setItem(ABUSE_TRACKER_STORAGE_KEY, JSON.stringify(abuseTracker));
    } catch {
      // Ignore storage errors
    }
  }, [moderationPolicy, moderationLogs, abuseTracker]);

  // Sync active spotlight video ID to ?v= query parameter for shareable & indexable URLs
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (theaterVideoId) {
        url.searchParams.set('v', theaterVideoId);
      } else {
        url.searchParams.delete('v');
      }
      window.history.replaceState(null, '', url.toString());
    } catch {
      // Ignore history API errors
    }
  }, [theaterVideoId]);

  // Cmd/Ctrl + K or "/" focuses search bar (Raycast/Linear ergonomics)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const publicVideos = useMemo(
    () => videos.filter((v) => !v.moderationStatus || v.moderationStatus === 'published'),
    [videos]
  );

  const pendingModerationVideos = useMemo(
    () => videos.filter((v) => v.moderationStatus === 'pending_review'),
    [videos]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryId, number> = {
      all: publicVideos.length,
      politics: 0,
      local: 0,
      school: 0,
      personal: 0,
      business: 0,
    };
    for (const v of publicVideos) {
      counts[v.category] += 1;
    }
    return counts;
  }, [publicVideos]);

  const savedCategoryCounts = useMemo(() => {
    const saved = publicVideos.filter((v) => v.bookmarked);
    const counts: Record<CategoryId, number> = {
      all: saved.length,
      politics: 0,
      local: 0,
      school: 0,
      personal: 0,
      business: 0,
    };
    for (const v of saved) {
      counts[v.category] += 1;
    }
    return counts;
  }, [publicVideos]);

  const savedCount = savedCategoryCounts.all;

  const trendingHashtags = useMemo(
    () => extractTrendingHashtags(publicVideos, 8),
    [publicVideos]
  );

  const filteredVideos = useMemo(() => {
    return filterVideos(publicVideos, {
      category: selectedCategory,
      query: searchQuery,
      onlyBookmarked: viewMode === 'saved',
      sortBy: viewMode === 'trending' ? 'popular' : 'latest',
    });
  }, [publicVideos, selectedCategory, searchQuery, viewMode]);

  const rankedVideos = useMemo(
    () => computeTrendingRankings(filteredVideos, trendingPeriod, 5),
    [filteredVideos, trendingPeriod]
  );

  const weeklyTopHighlight = useMemo(
    () => computeTrendingRankings(publicVideos, 'weekly', 1)[0] ?? null,
    [publicVideos]
  );

  const sponsoredSlotVideos = useMemo(
    () => extractSponsoredVideos(publicVideos, 2),
    [publicVideos]
  );

  const activeTheaterVideo = useMemo(
    () => publicVideos.find((v) => v.id === theaterVideoId) ?? null,
    [publicVideos, theaterVideoId]
  );

  // Debounced search query tracking
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    const timer = window.setTimeout(() => {
      trackEvent('search_query', {
        category: selectedCategory,
        viewMode,
        properties: {
          queryLength: trimmed.length,
          isHashtag: trimmed.startsWith('#'),
        },
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [searchQuery, selectedCategory, viewMode]);

  const handleTogglePreview = useCallback((videoId: string) => {
    prAudioEngine.unlock();
    setPreviewPlayingId((prev) => {
      if (prev === videoId) {
        prAudioEngine.stopAll();
        trackEvent('video_preview_stop', { videoId });
        return null;
      }
      trackEvent('video_preview_start', { videoId });
      return videoId;
    });
  }, []);

  const handleOpenTheater = useCallback((videoId: string) => {
    prAudioEngine.unlock();
    setPreviewPlayingId(null);
    setTheaterVideoId(videoId);
    trackEvent('video_theater_open', { videoId });
    setVideos((prev) =>
      prev.map((v) => (v.id === videoId ? { ...v, views: v.views + 1 } : v))
    );
  }, []);

  const handleToggleLike = useCallback((videoId: string) => {
    setVideos((prev) =>
      prev.map((v) => {
        if (v.id !== videoId) return v;
        const nextLiked = !v.liked;
        trackEvent('video_like_toggle', {
          videoId,
          category: v.category,
          properties: { liked: nextLiked },
        });
        return {
          ...v,
          liked: nextLiked,
          likes: nextLiked ? v.likes + 1 : Math.max(0, v.likes - 1),
        };
      })
    );
  }, []);

  const handleToggleBookmark = useCallback((videoId: string) => {
    setVideos((prev) =>
      prev.map((v) => {
        if (v.id !== videoId) return v;
        const nextBookmarked = !v.bookmarked;
        trackEvent('video_bookmark_toggle', {
          videoId,
          category: v.category,
          properties: { bookmarked: nextBookmarked },
        });
        return { ...v, bookmarked: nextBookmarked };
      })
    );
  }, []);

  const handleSelectHashtag = useCallback((tag: string) => {
    trackEvent('hashtag_select', { properties: { tag } });
    setSearchQuery((prev) => (prev.trim().toLowerCase() === tag.toLowerCase() ? '' : tag));
  }, []);

  const handleOpenReportModal = useCallback((video: PRVideo) => {
    trackEvent('video_report_open', { videoId: video.id, category: video.category });
    setReportingVideo(video);
  }, []);

  const handleOpenFeedbackModal = useCallback(() => {
    trackEvent('feedback_open', { viewMode, category: selectedCategory });
    setIsFeedbackModalOpen(true);
  }, [viewMode, selectedCategory]);

  const handleSubmitFeedback = useCallback((input: NewFeedbackInput) => {
    const saved = submitUserFeedback(input);
    setFeedbackEntries((prev) => [saved, ...prev]);
  }, []);

  const handleClearFeedbackEntries = useCallback(() => {
    clearFeedbackEntries();
    setFeedbackEntries([]);
  }, []);

  const handleDismissWelcomeGuide = useCallback(() => {
    setWelcomeGuideDismissed(true);
    trackEvent('welcome_guide_dismiss');
    try {
      window.localStorage.setItem(WELCOME_GUIDE_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleUpdateSettings = useCallback((next: UserSettings) => {
    setSettings(next);
    setIsMuted(next.defaultMuted);
  }, []);

  const appendModerationLog = useCallback((entry: Omit<ModerationLogEntry, 'id'>) => {
    const withId: ModerationLogEntry = {
      ...entry,
      id: `modlog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };
    setModerationLogs((prev) => [withId, ...prev].slice(0, 50));
  }, []);

  const handleModerationChecked = useCallback(
    (event: {
      result: ModerationResult;
      title: string;
      creatorName: string;
      targetVideoId: string;
      isViolation: boolean;
      countedSubmission: boolean;
    }) => {
      const nowTs = Date.now();
      appendModerationLog({
        targetVideoId: event.targetVideoId,
        title: event.title,
        creatorName: event.creatorName,
        riskLevel: event.result.riskLevel,
        score: event.result.score,
        categories: event.result.categories,
        action: event.result.action,
        reason: event.result.aiError
          ? `${event.result.reason} (${event.result.aiError})`
          : event.result.reason,
        source: event.result.source,
        fallbackUsed: event.result.fallbackUsed,
        timestamp: nowTs,
      });

      setAbuseTracker((prev) => {
        let next = event.countedSubmission
          ? recordSubmissionAttempt(prev, nowTs, moderationPolicy)
          : prev;
        if (event.isViolation) {
          next = recordViolationAttempt(next, nowTs, moderationPolicy);
        }
        return next;
      });
    },
    [appendModerationLog, moderationPolicy]
  );

  const handleCreateVideo = useCallback((input: NewVideoInput) => {
    prAudioEngine.unlock();
    const hashtags = parseHashtags(input.hashtagsInput);
    const initials = input.creatorName.trim().slice(0, 1).toUpperCase() || 'P';
    const newId = `prone-user-${Date.now()}`;
    const modResult = input.moderationResult;
    const isPending = modResult?.action === 'pending_review';

    const created: PRVideo = {
      id: newId,
      title: input.title,
      summary: input.summary,
      category: input.category,
      durationSec: input.durationSec,
      creatorName: input.creatorName,
      creatorHandle: `@${input.creatorName.replace(/\s+/g, '_').toLowerCase().slice(0, 14)}`,
      creatorRole: input.creatorRole,
      creatorInitials: initials,
      creatorAccent: '#5E6AD2',
      hashtags: hashtags.length > 0 ? hashtags : ['#PROne', '#60秒PR'],
      thumbnailUrl: input.thumbnailUrl,
      videoUrl: input.videoUrl,
      slides: input.slides && input.slides.length > 0 ? input.slides : undefined,
      captions:
        input.captions && input.captions.length > 0
          ? input.captions
          : [
              { timeSec: 0, text: `00:00 — ${input.title}` },
              { timeSec: Math.floor(input.durationSec * 0.45), text: input.summary },
            ],
      audioTranscript: input.audioTranscript,
      views: 1,
      likes: 0,
      postedAtLabel: 'たった今',
      createdAtTs: Date.now(),
      liked: false,
      bookmarked: false,
      moderationStatus: isPending ? 'pending_review' : 'published',
      moderationScore: modResult?.score ?? 0,
      moderationRiskLevel: modResult?.riskLevel ?? 'low',
      moderationReason: modResult?.reason,
      moderationCategories: modResult?.categories,
      monetization: input.monetization,
    };

    trackEvent('video_post_submit', {
      videoId: newId,
      category: input.category,
      properties: {
        durationSec: input.durationSec,
        hasSlideshow: Boolean(input.slides && input.slides.length > 0),
        hasCta: Boolean(input.monetization?.cta?.url),
        planTier: input.monetization?.planTier ?? 'free',
        moderationAction: modResult?.action ?? 'approved',
      },
    });

    setVideos((prev) => [created, ...prev]);

    if (isPending) {
      setPreviewPlayingId(null);
      setModerationFeedback({
        tone: 'warning',
        message: `「${input.title}」は要確認判定（スコア ${modResult?.score ?? 50}）のため一般公開を保留し、安全管理センターの「審査待ち」に格納しました。`,
      });
      return;
    }

    if (modResult?.fallbackUsed) {
      setModerationFeedback({
        tone: 'info',
        message: `「${input.title}」を公開しました（ルールベース安全審査によるフォールバック判定を適用）。`,
      });
    } else {
      setModerationFeedback(null);
    }

    setViewMode('timeline');
    setSelectedCategory(input.category);
    setSearchQuery('');
    setPreviewPlayingId(newId);
  }, []);

  const handleApprovePendingVideo = useCallback(
    (videoId: string) => {
      const target = videos.find((v) => v.id === videoId);
      setVideos((prev) =>
        prev.map((v) =>
          v.id === videoId
            ? { ...v, moderationStatus: 'published', moderationRiskLevel: 'low' }
            : v
        )
      );
      if (target) {
        appendModerationLog({
          targetVideoId: target.id,
          title: target.title,
          creatorName: target.creatorName,
          riskLevel: 'low',
          score: target.moderationScore ?? 0,
          categories: target.moderationCategories ?? ['safe'],
          action: 'admin_approved',
          reason: '管理者確認により問題なしと判断し一般公開を承認しました。',
          source: 'manual_admin',
          fallbackUsed: false,
          timestamp: Date.now(),
        });
        setModerationFeedback({
          tone: 'info',
          message: `「${target.title}」を承認し、タイムラインへ公開しました。`,
        });
      }
    },
    [videos, appendModerationLog]
  );

  const handleDeleteModeratedVideo = useCallback(
    (videoId: string) => {
      const target = videos.find((v) => v.id === videoId);
      setVideos((prev) => prev.filter((v) => v.id !== videoId));
      if (theaterVideoId === videoId) setTheaterVideoId(null);
      if (previewPlayingId === videoId) setPreviewPlayingId(null);

      if (target) {
        appendModerationLog({
          targetVideoId: target.id,
          title: target.title,
          creatorName: target.creatorName,
          riskLevel: target.moderationRiskLevel ?? 'high',
          score: target.moderationScore ?? 80,
          categories: target.moderationCategories ?? ['harassment'],
          action: 'admin_deleted',
          reason: '管理者操作により規約違反コンテンツとして完全削除しました。',
          source: 'manual_admin',
          fallbackUsed: false,
          timestamp: Date.now(),
        });
        setModerationFeedback({
          tone: 'info',
          message: `「${target.title}」を削除しました。`,
        });
      }
    },
    [videos, theaterVideoId, previewPlayingId, appendModerationLog]
  );

  const handleSubmitReport = useCallback(
    async ({
      videoId,
      reason,
      note,
    }: {
      videoId: string;
      reason: ReportReason;
      note: string;
    }) => {
      const target = videos.find((v) => v.id === videoId);
      if (!target) return;

      trackEvent('video_report_submit', {
        videoId: target.id,
        category: target.category,
        properties: { reason, isSample: Boolean(target.isSample) },
      });

      const noteDetail = note ? ` / 詳細: ${note}` : '';

      if (target.isSample) {
        appendModerationLog({
          targetVideoId: target.id,
          title: target.title,
          creatorName: target.creatorName,
          riskLevel: 'low',
          score: 10,
          categories: ['safe'],
          action: 'approved',
          reason: `ユーザー通報を記録（理由: ${reason}${noteDetail}）。サンプル動画のため表示は維持しています。`,
          source: 'manual_admin',
          fallbackUsed: false,
          timestamp: Date.now(),
        });
        setModerationFeedback({
          tone: 'info',
          message: `ご報告（「${reason}」）を受け付け、モデレーションログに記録しました。`,
        });
        return;
      }

      if (theaterVideoId === videoId) setTheaterVideoId(null);
      if (previewPlayingId === videoId) setPreviewPlayingId(null);

      const recheck = await runContentModerationCheck(
        {
          title: target.title,
          summary: target.summary,
          creatorName: target.creatorName,
          creatorRole: target.creatorRole,
          hashtags: target.hashtags,
          captionsText: target.captions.map((c) => c.text).join(' '),
          audioTranscript: target.audioTranscript,
          durationSec: target.durationSec,
        },
        moderationPolicy
      );

      if (recheck.action === 'blocked') {
        setVideos((prev) => prev.filter((v) => v.id !== videoId));
        appendModerationLog({
          targetVideoId: target.id,
          title: target.title,
          creatorName: target.creatorName,
          riskLevel: 'high',
          score: recheck.score,
          categories: recheck.categories,
          action: 'deleted',
          reason: `通報（理由: ${reason}${noteDetail}）に伴う再審査で高リスクと判定されたため自動削除しました（${recheck.reason}）。`,
          source: recheck.source,
          fallbackUsed: recheck.fallbackUsed,
          timestamp: Date.now(),
        });
        setModerationFeedback({
          tone: 'warning',
          message: `通報を受けた「${target.title}」は再審査で高リスク判定となり、自動削除されました。`,
        });
        return;
      }

      setVideos((prev) =>
        prev.map((v) =>
          v.id === videoId
            ? {
                ...v,
                moderationStatus: 'pending_review',
                moderationRiskLevel: 'medium',
                moderationScore: Math.max(recheck.score, 45),
                moderationReason: `ユーザー通報（理由: ${reason}${noteDetail}）により一般公開を一時停止し審査待ちへ移動しました。`,
                moderationCategories: recheck.categories,
              }
            : v
        )
      );
      appendModerationLog({
        targetVideoId: target.id,
        title: target.title,
        creatorName: target.creatorName,
        riskLevel: 'medium',
        score: Math.max(recheck.score, 45),
        categories: recheck.categories,
        action: 'pending_review',
        reason: `ユーザー通報（理由: ${reason}${noteDetail}）により一般公開を一時非表示にし、要審査キューへ移動しました。`,
        source: 'manual_admin',
        fallbackUsed: recheck.fallbackUsed,
        timestamp: Date.now(),
      });
      setModerationFeedback({
        tone: 'warning',
        message: `「${target.title}」の通報（「${reason}」）を受け付け、一般タイムラインから一時非表示にしました（安全管理センターで確認可能）。`,
      });
    },
    [videos, moderationPolicy, theaterVideoId, previewPlayingId, appendModerationLog]
  );

  const activeCategoryMeta = getCategoryMeta(selectedCategory);

  return (
    <div id="top" className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <TopBar
        viewMode={viewMode}
        onChangeViewMode={(mode) => {
          trackEvent('view_mode_change', { viewMode: mode, category: selectedCategory });
          setViewMode(mode);
          setPreviewPlayingId(null);
          prAudioEngine.stopAll();
        }}
        onOpenPostModal={() => setIsPostModalOpen(true)}
        onOpenFeedbackModal={handleOpenFeedbackModal}
        onOpenSettingsModal={() => setIsSettingsModalOpen(true)}
        onOpenModerationModal={() => setIsModerationModalOpen(true)}
        savedCount={savedCount}
        pendingModerationCount={pendingModerationVideos.length}
      />

      <div className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 flex flex-col lg:flex-row">
        <CategorySidebar
          selectedCategory={selectedCategory}
          onSelectCategory={(cat) => {
            trackEvent('category_select', { category: cat, viewMode });
            setSelectedCategory(cat);
            setPreviewPlayingId(null);
            prAudioEngine.stopAll();
          }}
          categoryCounts={viewMode === 'saved' ? savedCategoryCounts : categoryCounts}
          trendingHashtags={trendingHashtags}
          activeQuery={searchQuery}
          onSelectHashtag={handleSelectHashtag}
        />

        <main className="flex-1 min-w-0 py-6 lg:pl-7 space-y-5">
          {!welcomeGuideDismissed && (
            <WelcomeGuideCard
              onDismiss={handleDismissWelcomeGuide}
              onOpenPostModal={() => setIsPostModalOpen(true)}
              onOpenFeedbackModal={handleOpenFeedbackModal}
            />
          )}

          <TrialNoticeBanner onOpenFeedbackModal={handleOpenFeedbackModal} />

          {moderationFeedback && (
            <div
              role="status"
              className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                moderationFeedback.tone === 'warning'
                  ? 'bg-[#D97706]/10 border-[#F59E0B]/40 text-[var(--text-primary)]'
                  : 'bg-[#5E6AD2]/10 border-[#5E6AD2]/35 text-[var(--text-primary)]'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <ShieldAlert
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    moderationFeedback.tone === 'warning' ? 'text-[#D97706]' : 'text-[#5E6AD2]'
                  }`}
                  aria-hidden="true"
                />
                <div className="space-y-1 min-w-0">
                  <p className="leading-relaxed break-words">{moderationFeedback.message}</p>
                  {pendingModerationVideos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setIsModerationModalOpen(true)}
                      className="text-[#5E6AD2] hover:underline font-medium cursor-pointer"
                    >
                      安全管理・モデレーションセンターを開く ({pendingModerationVideos.length}件)
                    </button>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModerationFeedback(null)}
                aria-label="通知を閉じる"
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Workspace Header + Search Bar */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h1 className="text-lg sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)] leading-snug text-balance">
                  {viewMode === 'saved'
                    ? 'お気に入り・保存済み'
                    : viewMode === 'trending'
                      ? `人気順 · ${
                          selectedCategory === 'all'
                            ? '注目の60秒PR動画'
                            : activeCategoryMeta.label
                        }`
                      : selectedCategory === 'all'
                        ? '60秒以内で魅力を伝える・見つけるPR動画'
                        : `${activeCategoryMeta.label}の60秒PR動画`}
                </h1>
                <span className="text-xs font-mono tabular-nums text-[var(--text-subtle)] shrink-0">
                  {filteredVideos.length}件
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-[var(--text-muted)] leading-relaxed max-w-2xl break-words">
                {viewMode === 'saved'
                  ? '保存した60秒PR動画をカテゴリ別に整理して、いつでも見返したりSNSで共有できます。'
                  : viewMode === 'trending'
                    ? '再生数・いいね数の伸びから、今よく見られている60秒以内のPR動画をチェックできます。'
                    : selectedCategory === 'all'
                      ? '長い動画を作るほどではない地域のお店・部活・個人・ビジネス・行政の活動も、60秒以内の短い動画で気軽に投稿・視聴できます。'
                      : `${activeCategoryMeta.description} — 60秒以内で手軽に視聴・投稿できます。`}
              </p>
            </div>

            {/* Raycast/Linear Search Input */}
            <div className="relative w-full md:w-80 shrink-0">
              <Search
                className="w-4 h-4 text-[var(--text-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="タイトル・投稿者・#ハッシュタグで検索"
                aria-label="PR動画を検索"
                className="w-full pl-9 pr-16 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs sm:text-[13px] text-[var(--text-primary)] placeholder-[var(--text-subtle)] focus:outline-none focus:border-[#5E6AD2] transition-colors"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="検索をクリア"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-subtle)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded pointer-events-none">
                  ⌘K
                </kbd>
              )}
            </div>
          </div>

          {/* Mobile & Tablet Minimal Horizontal Category Tabs (shown in timeline & trending) */}
          {viewMode !== 'saved' && (
            <div
              role="tablist"
              aria-label="カテゴリ絞り込み"
              className="flex lg:hidden items-center gap-1.5 overflow-x-auto pb-1"
            >
              {CATEGORIES.map((cat) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      trackEvent('category_select', { category: cat.id, viewMode });
                      setSelectedCategory(cat.id);
                      setPreviewPlayingId(null);
                      prAudioEngine.stopAll();
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#5E6AD2] border-[#5E6AD2] text-white'
                        : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* 今週の注目PR Pickup Showcase */}
          {viewMode === 'timeline' && weeklyTopHighlight && !searchQuery.trim() && (
            <section
              aria-label="今週の注目PR"
              className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4"
            >
              <button
                type="button"
                onClick={() => handleOpenTheater(weeklyTopHighlight.video.id)}
                className="relative w-full sm:w-44 aspect-video rounded-lg overflow-hidden border border-[var(--border-hairline)] bg-[#0F1117] shrink-0 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5E6AD2]"
                aria-label={`今週の注目PR「${weeklyTopHighlight.video.title}」を拡大視聴`}
              >
                <img
                  src={weeklyTopHighlight.video.thumbnailUrl}
                  alt={weeklyTopHighlight.video.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#0F1117]/80 via-transparent to-[#0F1117]/30 pointer-events-none"
                  aria-hidden="true"
                />
                <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#5E6AD2] text-white text-[10px] font-semibold">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  今週の注目PR
                </span>
                <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-[#0F1117]/85 text-[10px] font-mono tabular-nums text-[#F1F3F9]">
                  {formatTimer(weeklyTopHighlight.video.durationSec)}
                </span>
              </button>

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#5E6AD2]">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    今週の注目PR
                  </span>
                  <span className="font-mono tabular-nums text-[#5E6AD2] font-medium">
                    {weeklyTopHighlight.growthLabel}
                  </span>
                  <span className="text-[var(--text-subtle)]">
                    · {getCategoryMeta(weeklyTopHighlight.video.category).label}
                  </span>
                  {weeklyTopHighlight.video.isSample && (
                    <span className="px-1.5 py-0.5 rounded bg-[#D97706]/15 border border-[#D97706]/40 text-[#D97706] text-[10px] font-mono font-semibold">
                      SAMPLE・デモ値
                    </span>
                  )}
                </div>

                <h2 className="text-sm sm:text-[15px] font-semibold text-[var(--text-primary)] leading-snug line-clamp-1">
                  <button
                    type="button"
                    onClick={() => handleOpenTheater(weeklyTopHighlight.video.id)}
                    className="text-left hover:text-[#5E6AD2] transition-colors cursor-pointer"
                  >
                    {weeklyTopHighlight.video.title}
                  </button>
                </h2>

                <p className="text-xs text-[var(--text-muted)] line-clamp-1">
                  {weeklyTopHighlight.video.summary}
                </p>

                <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTogglePreview(weeklyTopHighlight.video.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        previewPlayingId === weeklyTopHighlight.video.id
                          ? 'bg-[#5E6AD2] border-[#5E6AD2] text-white'
                          : 'bg-[var(--bg-input)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[#5E6AD2] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {previewPlayingId === weeklyTopHighlight.video.id ? (
                        <>
                          <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>プレビュー停止</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 text-[#5E6AD2] fill-[#5E6AD2]" aria-hidden="true" />
                          <span>60秒プレビュー</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenTheater(weeklyTopHighlight.video.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#5E6AD2]/12 border border-[#5E6AD2]/40 text-xs font-medium text-[#5E6AD2] dark:text-[#A6B0FA] hover:bg-[#5E6AD2]/20 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Maximize2 className="w-3 h-3" aria-hidden="true" />
                      <span>拡大視聴</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setTrendingPeriod('weekly');
                      setViewMode('trending');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#5E6AD2] hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>ランキングを見る</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Dedicated Trending Ranking Section in Popular/Trending Tab */}
          {viewMode === 'trending' && rankedVideos.length > 0 && (
            <TrendingRankingSection
              rankings={rankedVideos}
              period={trendingPeriod}
              onChangePeriod={setTrendingPeriod}
              onOpenTheater={handleOpenTheater}
              onTogglePreview={handleTogglePreview}
              previewPlayingId={previewPlayingId}
            />
          )}

          {/* Future Sponsored / Boosted Feed Slot (renders null unless active sponsored items exist) */}
          {viewMode !== 'saved' && !searchQuery.trim() && (
            <SponsoredFeedSlot
              sponsoredVideos={sponsoredSlotVideos}
              placement={viewMode === 'trending' ? 'trending' : 'timeline'}
              onOpenTheater={handleOpenTheater}
              onTogglePreview={handleTogglePreview}
              previewPlayingId={previewPlayingId}
            />
          )}

          {/* Active Search Filter Indicator */}
          {searchQuery.trim() && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs">
              <span className="text-[var(--text-muted)]">
                絞り込み条件:{' '}
                <strong className="text-[var(--text-primary)] font-medium">{searchQuery}</strong>
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-[#5E6AD2] hover:opacity-80 font-medium cursor-pointer whitespace-nowrap"
              >
                条件を解除
              </button>
            </div>
          )}

          {/* Main Content Area: Saved Collection View OR Timeline/Trending Grid */}
          {viewMode === 'saved' ? (
            <SavedCollectionView
              savedVideos={filteredVideos}
              allSavedVideosCountByCategory={savedCategoryCounts}
              selectedCategory={selectedCategory}
              onSelectCategory={(cat) => {
                setSelectedCategory(cat);
                setPreviewPlayingId(null);
                prAudioEngine.stopAll();
              }}
              previewPlayingId={previewPlayingId}
              isMuted={isMuted}
              volume={settings.volume}
              enableNarration={settings.enableNarration}
              showCaptions={settings.showCaptions}
              onToggleMute={() => setIsMuted((m) => !m)}
              onTogglePreview={handleTogglePreview}
              onOpenTheater={handleOpenTheater}
              onToggleLike={handleToggleLike}
              onToggleBookmark={handleToggleBookmark}
              onSelectHashtag={handleSelectHashtag}
              onReportVideo={handleOpenReportModal}
              onBackToTimeline={() => {
                setSelectedCategory('all');
                setSearchQuery('');
                setViewMode('timeline');
              }}
            />
          ) : filteredVideos.length > 0 ? (
            <section
              aria-label="60秒PR動画タイムライン"
              className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
            >
              {filteredVideos.map((video) => (
                <VideoCard
                  key={video.id}
                  video={video}
                  isPreviewPlaying={previewPlayingId === video.id}
                  isMuted={isMuted}
                  volume={settings.volume}
                  enableNarration={settings.enableNarration}
                  showCaptions={settings.showCaptions}
                  onToggleMute={() => setIsMuted((m) => !m)}
                  onTogglePreview={handleTogglePreview}
                  onOpenTheater={handleOpenTheater}
                  onToggleLike={handleToggleLike}
                  onToggleBookmark={handleToggleBookmark}
                  onSelectHashtag={handleSelectHashtag}
                  onReportVideo={handleOpenReportModal}
                />
              ))}
            </section>
          ) : (
            <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl py-16 px-6 text-center space-y-3">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                該当する60秒PR動画が見つかりませんでした
              </p>
              <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                検索キーワードや選択中のカテゴリを変更するか、新しい1分PR動画を投稿してみましょう。
              </p>
              <div className="pt-2 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    setSearchQuery('');
                    setViewMode('timeline');
                  }}
                  className="px-4 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-hover)] transition-colors cursor-pointer"
                >
                  すべて表示に戻す
                </button>
                <button
                  type="button"
                  onClick={() => setIsPostModalOpen(true)}
                  className="px-4 py-2 rounded-lg bg-[#5E6AD2] hover:bg-[#6B77DE] text-xs font-medium text-white transition-colors cursor-pointer"
                >
                  PR動画を投稿する
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Minimal Free-Beta Footer with Feedback Shortcut */}
      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/50">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
          <p className="leading-relaxed">
            PROne（ピーアールワン）完全無料ベータ試験運用中 · 現在すべての機能を課金なしでご利用いただけます
          </p>
          <button
            type="button"
            onClick={handleOpenFeedbackModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[#5E6AD2]/60 text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 text-[#5E6AD2]" aria-hidden="true" />
            <span>ご意見・不具合報告（フィードバック）</span>
          </button>
        </div>
      </footer>

      <SpotlightPlayerModal
        video={activeTheaterVideo}
        queue={filteredVideos}
        isMuted={isMuted}
        volume={settings.volume}
        enableNarration={settings.enableNarration}
        defaultPlaybackRate={settings.defaultPlaybackRate}
        onToggleMute={() => setIsMuted((m) => !m)}
        onChangeVolume={(vol) =>
          setSettings((prev) => ({ ...prev, volume: vol }))
        }
        onClose={() => setTheaterVideoId(null)}
        onSelectVideo={(id) => handleOpenTheater(id)}
        onToggleLike={handleToggleLike}
        onToggleBookmark={handleToggleBookmark}
        onSelectHashtag={handleSelectHashtag}
        onReportVideo={handleOpenReportModal}
      />

      <ReportVideoModal
        video={reportingVideo}
        onClose={() => setReportingVideo(null)}
        onSubmitReport={handleSubmitReport}
      />

      <FeedbackModal
        isOpen={isFeedbackModalOpen}
        onClose={() => setIsFeedbackModalOpen(false)}
        onSubmitFeedback={handleSubmitFeedback}
      />

      <PostVideoModal
        isOpen={isPostModalOpen}
        onClose={() => setIsPostModalOpen(false)}
        onSubmit={handleCreateVideo}
        moderationPolicy={moderationPolicy}
        abuseTracker={abuseTracker}
        onModerationChecked={handleModerationChecked}
      />

      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        feedbackEntries={feedbackEntries}
        onClearFeedbackEntries={handleClearFeedbackEntries}
        onOpenFeedbackModal={handleOpenFeedbackModal}
      />

      <ModerationCenterModal
        isOpen={isModerationModalOpen}
        onClose={() => setIsModerationModalOpen(false)}
        pendingVideos={pendingModerationVideos}
        logs={moderationLogs}
        policy={moderationPolicy}
        abuseTracker={abuseTracker}
        onUpdatePolicy={setModerationPolicy}
        onApproveVideo={handleApprovePendingVideo}
        onDeleteVideo={handleDeleteModeratedVideo}
        onClearCooldown={() => setAbuseTracker(DEFAULT_ABUSE_TRACKER)}
        onClearLogs={() => setModerationLogs([])}
      />
    </div>
  );
}
