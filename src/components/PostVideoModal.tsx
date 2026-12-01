import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Film,
  Image as ImageIcon,
  Images,
  Lightbulb,
  Loader2,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { CATEGORY_THUMBNAILS } from '../data/thumbnails';
import {
  AbuseTrackerState,
  ModerationPolicyConfig,
  ModerationResult,
} from '../types/moderation';
import {
  NewVideoInput,
  SlideshowSlide,
  VideoCaption,
  VideoCategoryId,
  VideoMonetizationMeta,
} from '../types/video';
import {
  MODERATION_CATEGORY_LABELS,
  evaluateAbuseRateLimit,
  validateVideoUploadFile,
} from '../utils/moderationRules';
import { sanitizeExternalUrl } from '../utils/monetizationUtils';
import { runContentModerationCheck } from '../utils/moderationService';
import {
  extractVideoFrames,
  readImageFileAsCompressedDataUrl,
} from '../utils/videoFrameExtractor';
import {
  CATEGORIES,
  MAX_PR_DURATION_SEC,
  MIN_PR_DURATION_SEC,
  clampDurationSeconds,
  formatTimer,
  generateAiCaptionDraft,
  getDurationValidationError,
  isValidPrDuration,
  parseHashtags,
} from '../utils/videoUtils';
import { PostPublishOptionsSlot } from './MonetizationSlots';

interface PostVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: NewVideoInput) => void;
  moderationPolicy: ModerationPolicyConfig;
  abuseTracker: AbuseTrackerState;
  onModerationChecked: (event: {
    result: ModerationResult;
    title: string;
    creatorName: string;
    targetVideoId: string;
    isViolation: boolean;
    countedSubmission: boolean;
  }) => void;
}

type MediaMode = 'video' | 'slideshow';

export const PostVideoModal: React.FC<PostVideoModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  moderationPolicy,
  abuseTracker,
  onModerationChecked,
}) => {
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState<VideoCategoryId>('business');
  const [durationSec, setDurationSec] = useState<number>(60);
  const [creatorName, setCreatorName] = useState('');
  const [creatorRole, setCreatorRole] = useState('');
  const [hashtagsInput, setHashtagsInput] = useState('#PR動画 #60秒ピッチ');
  const [audioTranscript, setAudioTranscript] = useState('');

  const [mediaMode, setMediaMode] = useState<MediaMode>('video');
  const [videoUrl, setVideoUrl] = useState<string | undefined>(undefined);
  const [videoMeta, setVideoMeta] = useState<{ size: number; type: string } | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [customThumbnailDataUrl, setCustomThumbnailDataUrl] = useState<string | undefined>(undefined);
  const [customThumbName, setCustomThumbName] = useState<string>('');

  const [slides, setSlides] = useState<SlideshowSlide[]>([]);
  const [slideshowReadyNotice, setSlideshowReadyNotice] = useState<string>('');

  const [durationNotice, setDurationNotice] = useState<string>('');
  const [generatedCaptions, setGeneratedCaptions] = useState<VideoCaption[] | null>(null);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [isModerating, setIsModerating] = useState(false);
  const [moderationStepLabel, setModerationStepLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [blockedResult, setBlockedResult] = useState<ModerationResult | null>(null);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [monetization, setMonetization] = useState<VideoMonetizationMeta>({
    planTier: 'free',
    disclosureType: 'none',
    tippingEnabled: false,
  });
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!isOpen) return;
    setNowTick(Date.now());
    const timer = window.setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  if (!isOpen) return null;

  const selectableCategories = CATEGORIES.filter((c) => c.id !== 'all');
  const parsedTags = parseHashtags(hashtagsInput);
  const durationError = getDurationValidationError(durationSec);
  const isDurationInvalid = durationError !== null;
  const rateLimitCheck = evaluateAbuseRateLimit(abuseTracker, nowTick, moderationPolicy);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const fileCheck = validateVideoUploadFile(
      { name: file.name, size: file.size, type: file.type },
      moderationPolicy
    );
    if (!fileCheck.valid) {
      setErrorMsg(fileCheck.reason);
      e.target.value = '';
      return;
    }

    setErrorMsg('');
    setBlockedResult(null);
    const objectUrl = URL.createObjectURL(file);
    setVideoUrl(objectUrl);
    setVideoMeta({ size: file.size, type: file.type || 'video/mp4' });
    setUploadedFileName(file.name);
    setDurationNotice('');

    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = objectUrl;
    probe.onloadedmetadata = () => {
      const rawSec = probe.duration;
      if (Number.isFinite(rawSec) && rawSec > 0) {
        const rounded = Math.round(rawSec);
        setDurationSec(rounded);
        if (isValidPrDuration(rounded)) {
          setDurationNotice(`選択動画の長さ（${formatTimer(rounded)}）を自動設定しました。`);
        }
      }
    };
  };

  const handleThumbnailChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMsg('サムネイル画像は JPEG / PNG / WebP 形式を選択してください。');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('サムネイル画像のファイルサイズは 5MB 以内にしてください。');
      e.target.value = '';
      return;
    }

    setErrorMsg('');
    const compressed = await readImageFileAsCompressedDataUrl(file);
    if (compressed) {
      setCustomThumbnailDataUrl(compressed);
      setCustomThumbName(file.name);
    }
  };

  const handleAddSlideshowPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const remainingSlots = Math.max(0, 6 - slides.length);
    const files = Array.from(fileList).slice(0, remainingSlots);
    const added: SlideshowSlide[] = [];

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        setErrorMsg('スライド写真は JPEG / PNG / WebP 形式を選択してください。');
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        setErrorMsg('各写真は 5MB 以内にしてください。');
        continue;
      }
      const compressed = await readImageFileAsCompressedDataUrl(file);
      if (compressed) {
        const idx = slides.length + added.length + 1;
        const defaultCaption =
          idx === 1
            ? title.trim() || '導入：PRのポイントをひとことでご紹介'
            : idx === 2
              ? '本編：特徴・こだわり・現場のリアル'
              : '案内：詳細・お問い合わせはこちら';
        added.push({
          imageUrl: compressed,
          caption: defaultCaption,
        });
      }
    }

    if (added.length > 0) {
      const nextSlides = [...slides, ...added];
      setSlides(nextSlides);
      setErrorMsg('');
      setSlideshowReadyNotice('');
    }
    e.target.value = '';
  };

  const handleBuildSlideshow = () => {
    if (slides.length < 2) {
      setErrorMsg('簡易スライドショーの作成には2枚以上の写真を選択してください。');
      return;
    }
    const safeDur = clampDurationSeconds(durationSec);
    const step = safeDur / slides.length;
    const autoCaptions: VideoCaption[] = slides.map((slide, idx) => {
      const timeSec = Math.floor(idx * step);
      return {
        timeSec,
        text: `${formatTimer(timeSec)} — ${slide.caption.trim() || `スライド ${idx + 1}`}`,
      };
    });

    setGeneratedCaptions(autoCaptions);
    setCustomThumbnailDataUrl(slides[0].imageUrl);
    if (!summary.trim()) {
      setSummary(
        slides
          .map((s) => s.caption.trim())
          .filter(Boolean)
          .slice(0, 3)
          .join(' / ')
          .slice(0, 220)
      );
    }
    setSlideshowReadyNotice(
      `${slides.length}枚の写真とテキストから${safeDur}秒の簡易スライドショー動画を構成しました（投稿時にそのまま再生されます）。`
    );
  };

  const handleGenerateAiCaption = () => {
    setErrorMsg('');
    setBlockedResult(null);
    setIsGeneratingAi(true);

    window.setTimeout(() => {
      const draft = generateAiCaptionDraft({
        title,
        category,
        hashtagsInput,
        durationSec,
      });
      setSummary(draft.summary);
      setGeneratedCaptions(draft.captions);
      setHashtagsInput(draft.suggestedHashtags);
      setIsGeneratingAi(false);
    }, 350);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isModerating) return;

    const latestRateCheck = evaluateAbuseRateLimit(
      abuseTracker,
      Date.now(),
      moderationPolicy
    );
    if (!latestRateCheck.allowed) {
      setErrorMsg(latestRateCheck.reason);
      return;
    }

    if (durationError) {
      setErrorMsg(durationError);
      return;
    }
    if (!title.trim()) {
      setErrorMsg('PR動画のタイトルを入力してください。');
      return;
    }
    if (!creatorName.trim()) {
      setErrorMsg('投稿者名または団体名を入力してください。');
      return;
    }
    if (mediaMode === 'slideshow' && slides.length < 2) {
      setErrorMsg('スライドショーモードでは2枚以上の写真を追加してください。');
      return;
    }
    const rawCtaUrl = monetization.cta?.url?.trim() ?? '';
    if (rawCtaUrl && !sanitizeExternalUrl(rawCtaUrl)) {
      setErrorMsg('公開オプションの詳細リンクURLは http:// または https:// から始まる有効なURLを入力してください。');
      return;
    }
    if (!agreedToTerms) {
      setErrorMsg('投稿前に「著作権・肖像権および法令遵守」の同意チェックボックスにチェックを入れてください。');
      return;
    }

    setErrorMsg('');
    setBlockedResult(null);
    setIsModerating(true);

    try {
      let extractedFrames: string[] = [];
      if (mediaMode === 'video' && videoUrl) {
        setModerationStepLabel('動画フレームを抽出・検査中...');
        extractedFrames = await extractVideoFrames(videoUrl, 3);
      } else if (mediaMode === 'slideshow' && slides.length > 0) {
        setModerationStepLabel(`スライド写真（${slides.length}枚）を安全審査中...`);
        extractedFrames = slides.slice(0, 3).map((s) => s.imageUrl);
      } else {
        setModerationStepLabel('テキスト・安全基準を審査中...');
      }

      if (mediaMode === 'video' && extractedFrames.length > 0) {
        setModerationStepLabel(
          `映像フレーム（${extractedFrames.length}枚）・テキストを安全審査中...`
        );
      }

      const finalSummary =
        summary.trim() ||
        '60秒で要点を伝えるPR動画です。詳細やお問い合わせはプロフィールからご覧ください。';

      const safeDur = clampDurationSeconds(durationSec);
      const effectiveSlides = mediaMode === 'slideshow' ? slides : undefined;
      const effectiveCaptions =
        generatedCaptions && generatedCaptions.length > 0
          ? generatedCaptions
          : effectiveSlides
            ? effectiveSlides.map((s, idx) => {
                const sec = Math.floor((idx * safeDur) / effectiveSlides.length);
                return {
                  timeSec: sec,
                  text: `${formatTimer(sec)} — ${s.caption.trim() || title.trim()}`,
                };
              })
            : undefined;

      const captionsText = (effectiveCaptions ?? []).map((c) => c.text).join(' ');
      const pendingTargetId = `prone-user-${Date.now()}`;

      const result = await runContentModerationCheck(
        {
          title: title.trim(),
          summary: finalSummary,
          creatorName: creatorName.trim(),
          creatorRole: creatorRole.trim() || 'クリエイター',
          hashtags: parsedTags,
          captionsText,
          audioTranscript: [
            audioTranscript.trim(),
            ...(effectiveSlides ?? []).map((s) => s.caption),
          ]
            .filter(Boolean)
            .join(' '),
          durationSec: safeDur,
          fileSizeBytes: mediaMode === 'video' ? videoMeta?.size : undefined,
          fileMimeType: mediaMode === 'video' ? videoMeta?.type : undefined,
          thumbnailDataUrl:
            customThumbnailDataUrl || (effectiveSlides?.[0]?.imageUrl ?? undefined),
          extractedFrames,
        },
        moderationPolicy
      );

      onModerationChecked({
        result,
        title: title.trim(),
        creatorName: creatorName.trim(),
        targetVideoId: pendingTargetId,
        isViolation: result.action === 'blocked',
        countedSubmission: true,
      });

      if (result.action === 'blocked') {
        setBlockedResult(result);
        setErrorMsg(result.userMessage);
        setIsModerating(false);
        setModerationStepLabel('');
        return;
      }

      const validatedCtaUrl = sanitizeExternalUrl(monetization.cta?.url);
      const normalizedMonetization: VideoMonetizationMeta = {
        planTier: monetization.planTier ?? 'free',
        disclosureType: monetization.disclosureType ?? 'none',
        isSponsored: monetization.isSponsored,
        isBoosted: monetization.isBoosted,
        tippingEnabled: Boolean(monetization.tippingEnabled),
        cta: validatedCtaUrl
          ? {
              label: monetization.cta?.label?.trim() || '詳細・公式サイトを見る',
              url: validatedCtaUrl,
            }
          : undefined,
      };

      onSubmit({
        title: title.trim(),
        summary: finalSummary,
        category,
        durationSec: safeDur,
        creatorName: creatorName.trim(),
        creatorRole: creatorRole.trim() || 'クリエイター',
        hashtagsInput,
        thumbnailUrl:
          customThumbnailDataUrl ||
          effectiveSlides?.[0]?.imageUrl ||
          CATEGORY_THUMBNAILS[category],
        videoUrl: mediaMode === 'video' ? videoUrl : undefined,
        slides: effectiveSlides,
        captions: effectiveCaptions,
        audioTranscript: audioTranscript.trim() || undefined,
        moderationResult: result,
        monetization: normalizedMonetization,
      });

      setTitle('');
      setSummary('');
      setCreatorName('');
      setCreatorRole('');
      setHashtagsInput('#PR動画 #60秒ピッチ');
      setAudioTranscript('');
      setDurationSec(60);
      setMediaMode('video');
      setVideoUrl(undefined);
      setVideoMeta(null);
      setUploadedFileName('');
      setCustomThumbnailDataUrl(undefined);
      setCustomThumbName('');
      setSlides([]);
      setSlideshowReadyNotice('');
      setDurationNotice('');
      setGeneratedCaptions(null);
      setErrorMsg('');
      setBlockedResult(null);
      setAgreedToTerms(false);
      setMonetization({
        planTier: 'free',
        disclosureType: 'none',
        tippingEnabled: false,
      });
      setIsModerating(false);
      setModerationStepLabel('');
      onClose();
    } catch {
      setErrorMsg('投稿の安全チェック中に予期せぬエラーが発生しました。時間をおいて再度お試しください。');
      setIsModerating(false);
      setModerationStepLabel('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1117]/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-modal-title"
      onClick={() => {
        if (!isModerating) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
          <div>
            <h2 id="post-modal-title" className="text-base font-semibold text-[var(--text-primary)]">
              60秒PR動画を投稿する
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              30秒（00:30）〜60秒（01:00）の動画ファイル、または複数枚の写真から作成できます。
            </p>
          </div>
          <button
            type="button"
            disabled={isModerating}
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-input)] transition-colors cursor-pointer disabled:opacity-40"
            aria-label="閉じる"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Shooting & 60s Structure Guide */}
        <div className="rounded-xl bg-[#5E6AD2]/8 border border-[#5E6AD2]/25 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#5E6AD2] text-white text-[11px] font-medium">
              <Smartphone className="w-3 h-3" aria-hidden="true" />
              <span>スマホ一発撮りでもOK！</span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-primary)]">
              <Lightbulb className="w-3.5 h-3.5 text-[#5E6AD2]" aria-hidden="true" />
              <span>伝わりやすい1分構成のヒント</span>
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
            <div className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-2.5 py-2">
              <p className="font-mono font-semibold text-[#5E6AD2]">0:00〜0:15 導入</p>
              <p className="text-[var(--text-muted)] mt-0.5">誰のどんな課題・魅力か結論から伝える</p>
            </div>
            <div className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-2.5 py-2">
              <p className="font-mono font-semibold text-[#5E6AD2]">0:15〜0:45 本編</p>
              <p className="text-[var(--text-muted)] mt-0.5">現場の様子・商品や活動のリアルを見せる</p>
            </div>
            <div className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-2.5 py-2">
              <p className="font-mono font-semibold text-[#5E6AD2]">0:45〜1:00 案内</p>
              <p className="text-[var(--text-muted)] mt-0.5">次のアクション（見学・予約・詳細検索）を案内</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {!rateLimitCheck.allowed && (
            <div
              role="alert"
              className="flex items-start gap-2.5 text-xs text-[#F59EA9] bg-[#F06B7E]/10 border border-[#F06B7E]/40 rounded-lg px-3.5 py-2.5"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#F06B7E]" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="font-semibold">投稿が一時制限されています</p>
                <p className="leading-relaxed">{rateLimitCheck.reason}</p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="text-xs text-[#F59EA9] bg-[#F06B7E]/10 border border-[#F06B7E]/40 rounded-lg px-3.5 py-2.5 space-y-1.5"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#F06B7E]" aria-hidden="true" />
                <p className="leading-relaxed">{errorMsg}</p>
              </div>
              {blockedResult && (
                <div className="pl-6 flex flex-wrap items-center gap-2 text-[11px] text-[#F59EA9]/90">
                  <span className="font-mono">リスクスコア: {blockedResult.score}/100</span>
                  {blockedResult.categories
                    .filter((c) => c !== 'safe')
                    .map((cat) => (
                      <span
                        key={cat}
                        className="px-1.5 py-0.5 rounded bg-[#F06B7E]/20 border border-[#F06B7E]/35"
                      >
                        {MODERATION_CATEGORY_LABELS[cat]}
                      </span>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* Category Selection */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              カテゴリ
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {selectableCategories.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    disabled={isModerating}
                    onClick={() => setCategory(cat.id as VideoCategoryId)}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors whitespace-nowrap truncate cursor-pointer ${
                      active
                        ? 'bg-[#5E6AD2]/18 border-[#5E6AD2] text-[var(--text-primary)]'
                        : 'bg-[var(--bg-input)] border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title */}
          <div className="space-y-1.5">
            <label htmlFor="pr-title" className="block text-xs font-medium text-[var(--text-secondary)]">
              タイトル <span className="text-[#5E6AD2]">*</span>
            </label>
            <input
              id="pr-title"
              type="text"
              value={title}
              disabled={isModerating}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errorMsg) setErrorMsg('');
                if (blockedResult) setBlockedResult(null);
              }}
              placeholder="例：1分でわかる！渋谷区スタートアップ支援プログラム"
              maxLength={80}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder-[var(--text-subtle)] focus:outline-none focus:border-[#5E6AD2]"
            />
          </div>

          {/* Creator Name & Role */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="pr-creator" className="block text-xs font-medium text-[var(--text-secondary)]">
                投稿者名・団体名 <span className="text-[#5E6AD2]">*</span>
              </label>
              <input
                id="pr-creator"
                type="text"
                value={creatorName}
                disabled={isModerating}
                onChange={(e) => {
                  setCreatorName(e.target.value);
                  if (errorMsg) setErrorMsg('');
                  if (blockedResult) setBlockedResult(null);
                }}
                placeholder="例：山田 太郎 / ○○高校放送部"
                className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder-[var(--text-subtle)] focus:outline-none focus:border-[#5E6AD2]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pr-role" className="block text-xs font-medium text-[var(--text-secondary)]">
                肩書き・地域（任意）
              </label>
              <input
                id="pr-role"
                type="text"
                value={creatorRole}
                disabled={isModerating}
                onChange={(e) => setCreatorRole(e.target.value)}
                placeholder="例：広報担当 / 北海道札幌市"
                className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder-[var(--text-subtle)] focus:outline-none focus:border-[#5E6AD2]"
              />
            </div>
          </div>

          {/* Media Creation Mode Switcher: Upload Video vs Photo Slideshow */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                動画ソースの作成方法
              </span>
              <div
                role="tablist"
                aria-label="動画ソースの作成方法"
                className="inline-flex items-center p-0.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mediaMode === 'video'}
                  disabled={isModerating}
                  onClick={() => setMediaMode('video')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    mediaMode === 'video'
                      ? 'bg-[#5E6AD2] text-white'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>動画ファイル</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mediaMode === 'slideshow'}
                  disabled={isModerating}
                  onClick={() => setMediaMode('slideshow')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    mediaMode === 'slideshow'
                      ? 'bg-[#5E6AD2] text-white'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Images className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>写真から簡易スライドショー作成</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Duration 30-60s */}
              <div
                className={`p-3.5 rounded-lg bg-[var(--bg-input)] border space-y-2 transition-colors ${
                  isDurationInvalid ? 'border-[#F06B7E]/70' : 'border-[var(--border-hairline)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                    <Clock className="w-3.5 h-3.5 text-[#5E6AD2]" />
                    PR尺（30〜60秒）
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      disabled={isModerating}
                      value={Number.isFinite(durationSec) ? durationSec : ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setDurationSec(raw === '' ? Number.NaN : Number(raw));
                      }}
                      aria-label="PR動画の秒数入力"
                      className="w-14 px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-right text-xs font-mono tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[#5E6AD2]"
                    />
                    <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                      秒 ({isDurationInvalid ? '--:--' : formatTimer(durationSec)})
                    </span>
                  </div>
                </div>
                <input
                  type="range"
                  min={MIN_PR_DURATION_SEC}
                  max={MAX_PR_DURATION_SEC}
                  disabled={isModerating}
                  value={clampDurationSeconds(durationSec)}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  aria-label="PR動画の長さ（30〜60秒スライダー）"
                  className="w-full accent-[#5E6AD2] cursor-pointer"
                />
                <p className="text-[11px] text-[var(--text-subtle)]">
                  ※30秒〜60秒の範囲で設定できます
                </p>
              </div>

              {/* Media Upload Box (Video or Slideshow Photo Picker) */}
              {mediaMode === 'video' ? (
                <div className="p-3.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      動画・サムネイル（任意）
                    </span>
                    <span className="text-[10px] font-mono text-[var(--text-subtle)]">
                      MP4 / WebM / MOV · {moderationPolicy.maxFileSizeMb}MB以下
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[#5E6AD2] text-xs text-[var(--text-primary)] cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5 text-[#5E6AD2]" />
                      <span className="truncate max-w-[180px]">
                        {uploadedFileName || '動画ファイルを選択'}
                      </span>
                      <input
                        type="file"
                        accept=".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime"
                        disabled={isModerating}
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                    <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[#5E6AD2] text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors">
                      <ImageIcon className="w-3 h-3 text-[#5E6AD2]" />
                      <span className="truncate max-w-[180px]">
                        {customThumbName || 'カスタムサムネイル画像（任意）'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={isModerating}
                        onChange={handleThumbnailChange}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      スライド写真（2〜6枚）
                    </span>
                    <span className="text-[10px] font-mono text-[var(--text-subtle)]">
                      JPEG / PNG / WebP
                    </span>
                  </div>
                  <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[var(--bg-surface)] border border-dashed border-[#5E6AD2]/60 hover:border-[#5E6AD2] text-xs font-medium text-[var(--text-primary)] cursor-pointer transition-colors">
                    <Images className="w-3.5 h-3.5 text-[#5E6AD2]" />
                    <span>写真を追加（現在 {slides.length}/6 枚）</span>
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      disabled={isModerating || slides.length >= 6}
                      onChange={handleAddSlideshowPhotos}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={slides.length < 2 || isModerating}
                    onClick={handleBuildSlideshow}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-[#5E6AD2]/15 border border-[#5E6AD2]/50 text-xs font-medium text-[#5E6AD2] dark:text-[#A6B0FA] hover:bg-[#5E6AD2]/25 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>1分スライドショーを自動構成</span>
                  </button>
                </div>
              )}
            </div>

            {/* Slideshow Slide Editor List */}
            {mediaMode === 'slideshow' && slides.length > 0 && (
              <div className="rounded-lg bg-[var(--bg-input)]/70 border border-[var(--border-hairline)] p-3 space-y-2">
                <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                  スライド一覧と表示テキスト（順番に表示されます）
                </p>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {slides.map((slide, idx) => (
                    <div
                      key={`${idx}-${slide.imageUrl.slice(0, 24)}`}
                      className="flex items-center gap-2.5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg p-2"
                    >
                      <img
                        src={slide.imageUrl}
                        alt={`スライド ${idx + 1}`}
                        className="w-16 h-10 rounded object-cover shrink-0 border border-[var(--border-hairline)]"
                      />
                      <div className="flex-1 min-w-0">
                        <input
                          type="text"
                          value={slide.caption}
                          disabled={isModerating}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSlides((prev) =>
                              prev.map((s, sIdx) => (sIdx === idx ? { ...s, caption: val } : s))
                            );
                          }}
                          placeholder={`スライド ${idx + 1} の字幕テキスト`}
                          maxLength={80}
                          className="w-full px-2.5 py-1.5 rounded bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#5E6AD2]"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isModerating}
                        onClick={() =>
                          setSlides((prev) => prev.filter((_, sIdx) => sIdx !== idx))
                        }
                        aria-label={`スライド ${idx + 1} を削除`}
                        className="p-1.5 rounded text-[var(--text-muted)] hover:text-[#F06B7E] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                {slideshowReadyNotice && (
                  <p className="text-[11px] text-[#4C9A7A] font-medium">{slideshowReadyNotice}</p>
                )}
              </div>
            )}

            {durationError && (
              <p
                role="alert"
                className="text-xs text-[#F59EA9] bg-[#F06B7E]/10 border border-[#F06B7E]/40 rounded-lg px-3 py-2"
              >
                {durationError}
              </p>
            )}

            {!durationError && durationNotice && (
              <p className="text-xs text-[#5E6AD2]">{durationNotice}</p>
            )}
          </div>

          {/* Hashtags */}
          <div className="space-y-1.5">
            <label htmlFor="pr-hashtags" className="block text-xs font-medium text-[var(--text-secondary)]">
              ハッシュタグ（スペース区切り・最大5つ）
            </label>
            <input
              id="pr-hashtags"
              type="text"
              value={hashtagsInput}
              disabled={isModerating}
              onChange={(e) => setHashtagsInput(e.target.value)}
              placeholder="#地方創生 #選挙 #部活PR"
              className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder-[var(--text-subtle)] focus:outline-none focus:border-[#5E6AD2]"
            />
            {parsedTags.length > 0 && (
              <div className="flex flex-wrap gap-2.5 pt-1 text-xs text-[var(--text-muted)]">
                {parsedTags.map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
            )}
          </div>

          {/* Summary + AI Caption Generator */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pr-summary" className="block text-xs font-medium text-[var(--text-secondary)]">
                1分間の要点メッセージ・キャプション
              </label>
              <button
                type="button"
                onClick={handleGenerateAiCaption}
                disabled={isGeneratingAi || isModerating}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#5E6AD2]/14 border border-[#5E6AD2]/60 hover:bg-[#5E6AD2]/22 text-xs font-medium text-[#5E6AD2] dark:text-[#A6B0FA] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isGeneratingAi ? '生成中...' : 'AIキャプション自動生成'}</span>
              </button>
            </div>

            <textarea
              id="pr-summary"
              rows={3}
              value={summary}
              disabled={isModerating}
              onChange={(e) => {
                setSummary(e.target.value);
                if (blockedResult) setBlockedResult(null);
              }}
              placeholder="視聴者に60秒で伝えたいポイントを入力、または「AIキャプション自動生成」で下書きを作成できます。"
              maxLength={240}
              className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder-[var(--text-subtle)] focus:outline-none focus:border-[#5E6AD2] resize-none"
            />

            {generatedCaptions && generatedCaptions.length > 0 && (
              <div className="p-3 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] space-y-1.5">
                <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                  自動生成された60秒タイムライン字幕（公開時に動画プレイヤーと連動します）
                </p>
                <ul className="space-y-1">
                  {generatedCaptions.map((cap) => (
                    <li
                      key={cap.timeSec}
                      className="text-[11px] text-[var(--text-muted)] leading-relaxed"
                    >
                      {cap.text}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Optional Audio/Voice Transcript for Moderation */}
          <div className="space-y-1.5">
            <label htmlFor="pr-transcript" className="block text-xs font-medium text-[var(--text-secondary)]">
              音声の文字起こし・発話メモ（任意・安全審査対象）
            </label>
            <input
              id="pr-transcript"
              type="text"
              value={audioTranscript}
              disabled={isModerating}
              onChange={(e) => setAudioTranscript(e.target.value)}
              placeholder="動画内のナレーションやセリフがあれば入力（AI・ルール審査に活用されます）"
              maxLength={300}
              className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder-[var(--text-subtle)] focus:outline-none focus:border-[#5E6AD2]"
            />
          </div>

          {/* Publish / CTA / Legal Disclosure Extension Slot */}
          <PostPublishOptionsSlot
            value={monetization}
            onChange={setMonetization}
            disabled={isModerating}
          />

          {/* Mandatory Rights & Legal Compliance Checkbox */}
          <div className="rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] p-3 space-y-2">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={agreedToTerms}
                disabled={isModerating}
                onChange={(e) => {
                  setAgreedToTerms(e.target.checked);
                  if (e.target.checked && errorMsg) setErrorMsg('');
                }}
                className="mt-0.5 h-4 w-4 accent-[#5E6AD2] shrink-0 cursor-pointer"
              />
              <span className="text-xs text-[var(--text-primary)] leading-relaxed">
                投稿する動画・画像・音声について、
                <strong className="font-semibold">著作権・肖像権を侵害していないこと</strong>
                および
                <strong className="font-semibold">公職選挙法や法令・公序良俗に反しないこと</strong>
                に同意します <span className="text-[#F06B7E]">*</span>
              </span>
            </label>
            <div className="flex items-center gap-1.5 pl-6 text-[11px] text-[var(--text-muted)]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#5E6AD2] shrink-0" aria-hidden="true" />
              <span>
                {moderationPolicy.enableAutoModeration
                  ? '投稿時にテキスト・画像・動画フレームの自動安全審査が実行されます。'
                  : '自動モデレーションは現在オフに設定されています。'}
              </span>
            </div>
          </div>

          {/* Submit Footer */}
          <div className="flex items-center justify-between gap-2.5 pt-3 border-t border-[var(--border-hairline)]">
            <div className="text-xs text-[#5E6AD2] min-w-0 truncate">
              {isModerating && moderationStepLabel}
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={isModerating}
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-45"
              >
                キャンセル
              </button>
              <button
                type="submit"
                disabled={
                  isDurationInvalid ||
                  isModerating ||
                  !rateLimitCheck.allowed ||
                  !agreedToTerms
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5E6AD2] hover:bg-[#6B77DE] text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-[#5E6AD2]"
              >
                {isModerating && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>{isModerating ? '安全審査中...' : '投稿する'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
