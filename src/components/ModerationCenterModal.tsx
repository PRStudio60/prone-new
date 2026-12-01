import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  FileWarning,
  History,
  RotateCcw,
  Shield,
  ShieldAlert,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import {
  AbuseTrackerState,
  ModerationAction,
  ModerationLogEntry,
  ModerationPolicyConfig,
  ModerationRiskLevel,
} from '../types/moderation';
import { PRVideo } from '../types/video';
import {
  DEFAULT_MODERATION_POLICY,
  MODERATION_CATEGORY_LABELS,
  RISK_LEVEL_LABELS,
} from '../utils/moderationRules';

interface ModerationCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  pendingVideos: PRVideo[];
  logs: ModerationLogEntry[];
  policy: ModerationPolicyConfig;
  abuseTracker: AbuseTrackerState;
  onUpdatePolicy: (next: ModerationPolicyConfig) => void;
  onApproveVideo: (videoId: string) => void;
  onDeleteVideo: (videoId: string) => void;
  onClearCooldown: () => void;
  onClearLogs: () => void;
}

type TabId = 'pending' | 'logs' | 'policy';

const ACTION_LABELS: Record<ModerationAction, string> = {
  approved: '公開許可',
  pending_review: '確認待ち保留',
  blocked: '投稿ブロック',
  deleted: '自動削除',
  admin_approved: '管理者承認',
  admin_deleted: '管理者削除',
};

function getRiskBadgeClass(level: ModerationRiskLevel): string {
  if (level === 'high') {
    return 'bg-[#F06B7E]/15 border-[#F06B7E]/45 text-[#F06B7E]';
  }
  if (level === 'medium') {
    return 'bg-[#D97706]/15 border-[#F59E0B]/45 text-[#D97706] dark:text-[#FBBF24]';
  }
  return 'bg-[#4C9A7A]/15 border-[#4C9A7A]/40 text-[#4C9A7A]';
}

export const ModerationCenterModal: React.FC<ModerationCenterModalProps> = ({
  isOpen,
  onClose,
  pendingVideos,
  logs,
  policy,
  abuseTracker,
  onUpdatePolicy,
  onApproveVideo,
  onDeleteVideo,
  onClearCooldown,
  onClearLogs,
}) => {
  const [activeTab, setActiveTab] = useState<TabId>('pending');
  const [unblurredIds, setUnblurredIds] = useState<Record<string, boolean>>({});
  const [ngWordsText, setNgWordsText] = useState(policy.customNgWords.join(', '));
  const [domainsText, setDomainsText] = useState(policy.suspiciousDomains.join(', '));
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    setNgWordsText(policy.customNgWords.join(', '));
    setDomainsText(policy.suspiciousDomains.join(', '));
  }, [policy.customNgWords, policy.suspiciousDomains, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isCooldownActive =
    Boolean(abuseTracker.cooldownUntilTs && abuseTracker.cooldownUntilTs > Date.now());
  const cooldownRemainingSec = isCooldownActive && abuseTracker.cooldownUntilTs
    ? Math.max(1, Math.ceil((abuseTracker.cooldownUntilTs - Date.now()) / 1000))
    : 0;

  const handleSaveWordLists = () => {
    const parsedNg = ngWordsText
      .split(/[,、\n]+/)
      .map((w) => w.trim())
      .filter(Boolean);
    const parsedDomains = domainsText
      .split(/[,、\n]+/)
      .map((d) => d.trim())
      .filter(Boolean);

    onUpdatePolicy({
      ...policy,
      customNgWords: parsedNg,
      suspiciousDomains: parsedDomains,
    });
    setSavedNotice('禁止ワード・ドメイン設定を保存しました。');
    window.setTimeout(() => setSavedNotice(''), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1117]/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="moderation-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5E6AD2]/15 border border-[#5E6AD2]/30 text-[#5E6AD2]">
              <Shield className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="moderation-modal-title"
                className="text-base font-semibold text-[var(--text-primary)]"
              >
                安全管理・モデレーションセンター
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                保留中コンテンツの審査・公開承認、判定ログ、NGワード・ファイル制限基準を管理します。
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-input)] transition-colors cursor-pointer"
            aria-label="閉じる"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Cooldown Alert */}
        {isCooldownActive && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-[#F06B7E]/10 border border-[#F06B7E]/40 text-xs text-[#F59EA9]">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#F06B7E] shrink-0" aria-hidden="true" />
              <span>
                連続違反による一時投稿クールダウン中（残り約 {cooldownRemainingSec} 秒）
              </span>
            </div>
            <button
              type="button"
              onClick={onClearCooldown}
              className="px-2.5 py-1 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[#5E6AD2] cursor-pointer"
            >
              制限を解除
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="モデレーション管理タブ"
          className="flex items-center gap-1.5 p-1 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pending'}
            onClick={() => setActiveTab('pending')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'pending'
                ? 'bg-[#5E6AD2] text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            <span>審査待ち ({pendingVideos.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'logs'}
            onClick={() => setActiveTab('logs')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'logs'
                ? 'bg-[#5E6AD2] text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            <span>判定ログ ({logs.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'policy'}
            onClick={() => setActiveTab('policy')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'policy'
                ? 'bg-[#5E6AD2] text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
            <span>基準・NGワード設定</span>
          </button>
        </div>

        {/* Tab 1: Pending Review Queue */}
        {activeTab === 'pending' && (
          <div className="space-y-3">
            {pendingVideos.length === 0 ? (
              <div className="rounded-xl bg-[var(--bg-input)]/60 border border-[var(--border-hairline)] py-12 px-6 text-center space-y-2">
                <CheckCircle2 className="w-7 h-7 text-[#4C9A7A] mx-auto" aria-hidden="true" />
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  現在、確認待ちの投稿はありません
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  中リスク（グレーゾーン）と判定された投稿や通報された動画はここに一時保留され、一般タイムラインからは非表示になります。
                </p>
              </div>
            ) : (
              pendingVideos.map((video) => {
                const isBlurred = policy.blurPendingMedia && !unblurredIds[video.id];
                return (
                  <div
                    key={video.id}
                    className="rounded-xl bg-[var(--bg-input)]/50 border border-[var(--border-hairline)] p-4 flex flex-col sm:flex-row gap-4"
                  >
                    {/* Thumbnail with protective blur */}
                    <div className="relative w-full sm:w-44 aspect-video rounded-lg overflow-hidden bg-[#0F1117] border border-[var(--border-hairline)] shrink-0">
                      <img
                        src={video.thumbnailUrl}
                        alt={video.title}
                        className={`w-full h-full object-cover transition-all duration-200 ${
                          isBlurred ? 'blur-md scale-105 brightness-75' : ''
                        }`}
                      />
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-2 text-center">
                        <span className="px-2 py-0.5 rounded bg-[#0F1117]/85 border border-[#F59E0B]/40 text-[10px] font-medium text-[#FBBF24]">
                          要審査・非公開
                        </span>
                        {policy.blurPendingMedia && (
                          <button
                            type="button"
                            onClick={() =>
                              setUnblurredIds((prev) => ({
                                ...prev,
                                [video.id]: !prev[video.id],
                              }))
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0F1117]/90 border border-[#2A2E3D] text-[10px] text-[#F1F3F9] hover:border-[#5E6AD2] cursor-pointer"
                          >
                            {isBlurred ? (
                              <>
                                <Eye className="w-3 h-3" />
                                <span>ぼかしを解除</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3 h-3" />
                                <span>ぼかしを戻す</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Metadata & Actions */}
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-medium ${getRiskBadgeClass(
                            video.moderationRiskLevel ?? 'medium'
                          )}`}
                        >
                          {RISK_LEVEL_LABELS[video.moderationRiskLevel ?? 'medium']}
                        </span>
                        {typeof video.moderationScore === 'number' && (
                          <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                            スコア: {video.moderationScore}/100
                          </span>
                        )}
                        {(video.moderationCategories ?? []).map((cat) => (
                          <span
                            key={cat}
                            className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[10px] text-[var(--text-muted)]"
                          >
                            {MODERATION_CATEGORY_LABELS[cat]}
                          </span>
                        ))}
                      </div>

                      <div>
                        <h3 className="text-sm font-semibold text-[var(--text-primary)] line-clamp-1">
                          {video.title}
                        </h3>
                        <p className="text-xs text-[var(--text-subtle)]">
                          投稿者: {video.creatorName}
                        </p>
                      </div>

                      <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                        {video.summary}
                      </p>

                      {video.moderationReason && (
                        <div className="flex items-start gap-1.5 rounded-lg bg-[#D97706]/10 border border-[#F59E0B]/30 px-2.5 py-1.5 text-[11px] text-[#D97706] dark:text-[#FBBF24]">
                          <FileWarning className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>判定理由: {video.moderationReason}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onApproveVideo(video.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5E6AD2] hover:bg-[#6B77DE] text-xs font-medium text-white transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>承認して公開</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteVideo(video.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F06B7E]/12 border border-[#F06B7E]/40 hover:bg-[#F06B7E]/20 text-xs font-medium text-[#F06B7E] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>完全削除する</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Tab 2: Audit Logs */}
        {activeTab === 'logs' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[var(--text-muted)]">
                直近の自動審査・ブロック・管理者操作の履歴（最大50件保持）
              </p>
              {logs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearLogs}
                  className="text-xs text-[var(--text-muted)] hover:text-[#F06B7E] transition-colors cursor-pointer"
                >
                  ログをクリア
                </button>
              )}
            </div>

            {logs.length === 0 ? (
              <div className="rounded-xl bg-[var(--bg-input)]/60 border border-[var(--border-hairline)] py-10 px-6 text-center text-xs text-[var(--text-muted)]">
                まだモデレーションログはありません。動画を投稿または審査すると記録されます。
              </div>
            ) : (
              <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
                {logs.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg bg-[var(--bg-input)]/50 border border-[var(--border-hairline)] p-3 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${getRiskBadgeClass(
                            entry.riskLevel
                          )}`}
                        >
                          {ACTION_LABELS[entry.action]}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-[var(--text-subtle)]">
                          スコア {entry.score}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-subtle)]">
                          {entry.source === 'hybrid'
                            ? 'AI + ルール'
                            : entry.source === 'multimodal_ai'
                              ? 'AI審査'
                              : entry.source === 'manual_admin'
                                ? '管理者操作'
                                : 'ルールエンジン'}
                          {entry.fallbackUsed ? ' (フォールバック)' : ''}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono tabular-nums text-[var(--text-subtle)]">
                        {new Date(entry.timestamp).toLocaleString('ja-JP')}
                      </span>
                    </div>

                    <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {entry.title}{' '}
                      <span className="font-normal text-[var(--text-subtle)]">
                        — {entry.creatorName}
                      </span>
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                      {entry.reason}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Policy & NG Word Settings */}
        {activeTab === 'policy' && (
          <div className="space-y-4">
            <div className="divide-y divide-[var(--border-hairline)] rounded-xl bg-[var(--bg-input)]/40 border border-[var(--border-hairline)] px-4">
              <div className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    自動モデレーションを有効にする
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    投稿時に危険テキスト・スパムリンク・禁止ワードを自動で検証します。
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={policy.enableAutoModeration}
                  onChange={(e) =>
                    onUpdatePolicy({ ...policy, enableAutoModeration: e.target.checked })
                  }
                  aria-label="自動モデレーションを有効にする"
                  className="h-4 w-4 accent-[#5E6AD2] cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    マルチモーダルAI解析（サムネイル・動画フレーム・文脈）
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    API未接続やエラー時はルールベース安全審査へ自動フォールバックします。
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={policy.enableMultimodalAi}
                  onChange={(e) =>
                    onUpdatePolicy({ ...policy, enableMultimodalAi: e.target.checked })
                  }
                  aria-label="マルチモーダルAI解析を有効にする"
                  className="h-4 w-4 accent-[#5E6AD2] cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    審査待ちメディアをぼかし表示する
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    グレーゾーンと判定された動画サムネイルを管理画面上で保護表示します。
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={policy.blurPendingMedia}
                  onChange={(e) =>
                    onUpdatePolicy({ ...policy, blurPendingMedia: e.target.checked })
                  }
                  aria-label="審査待ちメディアをぼかし表示する"
                  className="h-4 w-4 accent-[#5E6AD2] cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] space-y-1.5">
                <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                  ブロック閾値（高リスク）
                </label>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={policy.highRiskThreshold}
                  onChange={(e) =>
                    onUpdatePolicy({
                      ...policy,
                      highRiskThreshold: Math.min(100, Math.max(50, Number(e.target.value) || 75)),
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-mono text-[var(--text-primary)]"
                />
              </div>

              <div className="p-3 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] space-y-1.5">
                <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                  要審査閾値（中リスク）
                </label>
                <input
                  type="number"
                  min={20}
                  max={70}
                  value={policy.mediumRiskThreshold}
                  onChange={(e) =>
                    onUpdatePolicy({
                      ...policy,
                      mediumRiskThreshold: Math.min(70, Math.max(20, Number(e.target.value) || 40)),
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-mono text-[var(--text-primary)]"
                />
              </div>

              <div className="p-3 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] space-y-1.5">
                <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                  動画ファイル上限 (MB)
                </label>
                <input
                  type="number"
                  min={5}
                  max={200}
                  value={policy.maxFileSizeMb}
                  onChange={(e) =>
                    onUpdatePolicy({
                      ...policy,
                      maxFileSizeMb: Math.min(200, Math.max(5, Number(e.target.value) || 50)),
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-mono text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="ng-words-input"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                カスタム禁止NGワード（カンマまたは改行区切り）
              </label>
              <textarea
                id="ng-words-input"
                rows={2}
                value={ngWordsText}
                onChange={(e) => setNgWordsText(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#5E6AD2]"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="suspicious-domains-input"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                要確認・スパム警戒ドメイン（カンマまたは改行区切り）
              </label>
              <textarea
                id="suspicious-domains-input"
                rows={2}
                value={domainsText}
                onChange={(e) => setDomainsText(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#5E6AD2]"
              />
            </div>

            {savedNotice && (
              <p className="text-xs text-[#4C9A7A] font-medium">{savedNotice}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => onUpdatePolicy(DEFAULT_MODERATION_POLICY)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-input)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>既定ルールに戻す</span>
              </button>

              <button
                type="button"
                onClick={handleSaveWordLists}
                className="px-4 py-2 rounded-lg bg-[#5E6AD2] hover:bg-[#6B77DE] text-xs font-medium text-white transition-colors cursor-pointer"
              >
                ワード・ドメイン設定を反映
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
