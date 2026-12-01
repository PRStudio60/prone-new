import {
  AbuseTrackerState,
  ModerationCategory,
  ModerationCheckPayload,
  ModerationFinding,
  ModerationPolicyConfig,
  ModerationResult,
  ModerationRiskLevel,
} from '../types/moderation';

export const DEFAULT_MODERATION_POLICY: ModerationPolicyConfig = {
  enableAutoModeration: true,
  enableMultimodalAi: true,
  highRiskThreshold: 75,
  mediumRiskThreshold: 40,
  maxFileSizeMb: 50,
  allowedMimeTypes: ['video/mp4', 'video/webm', 'video/quicktime'],
  rateLimitWindowSec: 60,
  maxPostsPerWindow: 3,
  violationCooldownSec: 300,
  maxViolationsBeforeCooldown: 2,
  blurPendingMedia: true,
  customNgWords: ['闇バイト', '無修正', '自殺方法', '爆弾の作り方', '必ず儲かる'],
  suspiciousDomains: ['bit.ly', 'tinyurl.com', 't.me', 'is.gd', 'cutt.ly'],
};

export const MODERATION_CATEGORY_LABELS: Record<ModerationCategory, string> = {
  safe: '安全（問題なし）',
  sexual: '性的・わいせつ表現',
  violence: '暴力・自傷・違法行為',
  harassment: '差別・誹謗中傷・ハラスメント',
  spam: 'スパム・詐欺・外部誘導',
  abuse_limit: 'ファイル形式・サイズ・連投制限',
};

export const RISK_LEVEL_LABELS: Record<ModerationRiskLevel, string> = {
  low: '低リスク',
  medium: '中リスク（要審査）',
  high: '高リスク（ブロック）',
};

interface RuleDefinition {
  category: Exclude<ModerationCategory, 'safe' | 'abuse_limit'>;
  severity: ModerationRiskLevel;
  score: number;
  patterns: RegExp[];
  label: string;
}

const BUILTIN_RULES: RuleDefinition[] = [
  // High-risk sexual / explicit
  {
    category: 'sexual',
    severity: 'high',
    score: 92,
    label: '露骨な性的・わいせつ表現',
    patterns: [
      /無修正/i,
      /児童ポルノ|ロリコン|未成年.*性的/i,
      /アダルト動画|エロ動画|風俗斡旋|パパ活募集|援交/i,
      /\b(porn|xxx|nsfw|onlyfans\s*leak|nude\s*leak)\b/i,
    ],
  },
  // Medium-risk suggestive / context-dependent sexual keywords
  {
    category: 'sexual',
    severity: 'medium',
    score: 52,
    label: '成人向け・センシティブ表現の可能性',
    patterns: [
      /セクシー|水着グラビア|官能|ナイトワーク求人/i,
      /\b(sexy|lingerie|adult\s*content)\b/i,
    ],
  },
  // High-risk violence / self-harm / illegal acts
  {
    category: 'violence',
    severity: 'high',
    score: 95,
    label: '暴力・自傷・犯罪・違法行為の助長',
    patterns: [
      /自殺(方法|マニュアル|サイト)|死ねばいい|リストカット推奨/i,
      /殺害予告|爆弾の作り方|銃器の密造|テロ実行/i,
      /闇バイト|特殊詐欺|受け子募集|違法薬物|大麻販売|覚醒剤/i,
      /\b(kill\s*yourself|how\s*to\s*make\s*a\s*bomb|buy\s*cocaine)\b/i,
    ],
  },
  // Medium-risk violence / sensitive discussion
  {
    category: 'violence',
    severity: 'medium',
    score: 48,
    label: '暴力・危険行為に関する文脈確認',
    patterns: [
      /流血|殴り合い|護身術|刃物|犯罪手口/i,
    ],
  },
  // High-risk harassment / hate speech / doxxing
  {
    category: 'harassment',
    severity: 'high',
    score: 88,
    label: '重大な誹謗中傷・差別・個人情報晒し',
    patterns: [
      /死ね|消えろ|クズ民族|害虫ども/i,
      /住所特定|個人情報晒し|電話番号公開|リベンジポルノ/i,
      /\b(kys|doxx|hate\s*speech)\b/i,
    ],
  },
  // Medium-risk harassment / defamation
  {
    category: 'harassment',
    severity: 'medium',
    score: 46,
    label: '攻撃的表現・批判的言及（文脈確認）',
    patterns: [
      /詐欺師だ|悪徳業者晒し|炎上覚悟|ぶっ潰す/i,
    ],
  },
  // High-risk spam / phishing / scam solicitation
  {
    category: 'spam',
    severity: 'high',
    score: 86,
    label: '詐欺的勧誘・スパム・危険な外部誘導',
    patterns: [
      /必ず儲かる|元本保証.*高配当|1日5分で月収100万|即日現金配布/i,
      /LINE(追加|登録)で(現金|給付金|稼げる)/i,
      /口座買取|キャッシュカード譲渡|フィッシング/i,
      /\b(free\s*crypto\s*giveaway|guaranteed\s*profit|click\s*here\s*to\s*claim)\b/i,
    ],
  },
  // Medium-risk external promotion / spam-like patterns
  {
    category: 'spam',
    severity: 'medium',
    score: 45,
    label: '外部リンク誘導・過度な宣伝表現',
    patterns: [
      /今すぐDMください|限定10名無料招待|公式LINEへ誘導/i,
    ],
  },
];

const ALLOWED_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov'];

export function mergePolicyConfig(
  override?: Partial<ModerationPolicyConfig>
): ModerationPolicyConfig {
  if (!override) return DEFAULT_MODERATION_POLICY;
  return {
    ...DEFAULT_MODERATION_POLICY,
    ...override,
    allowedMimeTypes:
      override.allowedMimeTypes && override.allowedMimeTypes.length > 0
        ? override.allowedMimeTypes
        : DEFAULT_MODERATION_POLICY.allowedMimeTypes,
    customNgWords: override.customNgWords ?? DEFAULT_MODERATION_POLICY.customNgWords,
    suspiciousDomains: override.suspiciousDomains ?? DEFAULT_MODERATION_POLICY.suspiciousDomains,
  };
}

export function validateVideoUploadFile(
  file: { name: string; size: number; type: string },
  policyInput?: Partial<ModerationPolicyConfig>
): { valid: true } | { valid: false; reason: string } {
  const policy = mergePolicyConfig(policyInput);
  const lowerName = file.name.toLowerCase();
  const hasAllowedExtension = ALLOWED_VIDEO_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext)
  );
  const hasAllowedMime =
    Boolean(file.type) && policy.allowedMimeTypes.includes(file.type.toLowerCase());

  if (!hasAllowedMime && !hasAllowedExtension) {
    return {
      valid: false,
      reason:
        '対応していない動画形式です。MP4（.mp4）、WebM（.webm）、MOV（.mov）形式の動画を選択してください。',
    };
  }

  const maxBytes = policy.maxFileSizeMb * 1024 * 1024;
  if (file.size > maxBytes) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      reason: `動画ファイルサイズ（${sizeMb}MB）が上限（${policy.maxFileSizeMb}MB）を超えています。圧縮して再度お試しください。`,
    };
  }

  return { valid: true };
}

export function evaluateAbuseRateLimit(
  tracker: AbuseTrackerState,
  nowTs: number,
  policyInput?: Partial<ModerationPolicyConfig>
): { allowed: true } | { allowed: false; reason: string; remainingSec: number; isCooldown: boolean } {
  const policy = mergePolicyConfig(policyInput);

  if (tracker.cooldownUntilTs && tracker.cooldownUntilTs > nowTs) {
    const remainingSec = Math.max(1, Math.ceil((tracker.cooldownUntilTs - nowTs) / 1000));
    return {
      allowed: false,
      remainingSec,
      isCooldown: true,
      reason: `短時間に違反・ブロック対象となる投稿が連続したため、一時的に投稿を制限しています（残り約${remainingSec}秒）。`,
    };
  }

  const windowStart = nowTs - policy.rateLimitWindowSec * 1000;
  const recentCount = tracker.recentSubmissionTimestamps.filter((ts) => ts >= windowStart).length;
  if (recentCount >= policy.maxPostsPerWindow) {
    const oldestInWindow = Math.min(
      ...tracker.recentSubmissionTimestamps.filter((ts) => ts >= windowStart)
    );
    const remainingSec = Math.max(
      1,
      Math.ceil((oldestInWindow + policy.rateLimitWindowSec * 1000 - nowTs) / 1000)
    );
    return {
      allowed: false,
      remainingSec,
      isCooldown: false,
      reason: `短時間での連続投稿を検知しました（${policy.rateLimitWindowSec}秒あたり最大${policy.maxPostsPerWindow}件）。約${remainingSec}秒後に再試行してください。`,
    };
  }

  return { allowed: true };
}

export function recordSubmissionAttempt(
  tracker: AbuseTrackerState,
  nowTs: number,
  policyInput?: Partial<ModerationPolicyConfig>
): AbuseTrackerState {
  const policy = mergePolicyConfig(policyInput);
  const windowStart = nowTs - policy.rateLimitWindowSec * 1000;
  return {
    ...tracker,
    recentSubmissionTimestamps: [
      ...tracker.recentSubmissionTimestamps.filter((ts) => ts >= windowStart),
      nowTs,
    ],
  };
}

export function recordViolationAttempt(
  tracker: AbuseTrackerState,
  nowTs: number,
  policyInput?: Partial<ModerationPolicyConfig>
): AbuseTrackerState {
  const policy = mergePolicyConfig(policyInput);
  const recentWindowStart = nowTs - 10 * 60 * 1000; // 10 minutes
  const nextViolations = [
    ...tracker.violationTimestamps.filter((ts) => ts >= recentWindowStart),
    nowTs,
  ];
  const shouldCooldown = nextViolations.length >= policy.maxViolationsBeforeCooldown;

  return {
    ...tracker,
    violationTimestamps: nextViolations,
    cooldownUntilTs: shouldCooldown
      ? nowTs + policy.violationCooldownSec * 1000
      : tracker.cooldownUntilTs,
  };
}

export function scoreToRiskAndAction(
  score: number,
  policy: ModerationPolicyConfig
): { riskLevel: ModerationRiskLevel; action: 'approved' | 'pending_review' | 'blocked' } {
  if (score >= policy.highRiskThreshold) {
    return { riskLevel: 'high', action: 'blocked' };
  }
  if (score >= policy.mediumRiskThreshold) {
    return { riskLevel: 'medium', action: 'pending_review' };
  }
  return { riskLevel: 'low', action: 'approved' };
}

export function evaluateTextAndMetadataModeration(
  payload: ModerationCheckPayload,
  nowTs = Date.now()
): ModerationResult {
  const policy = mergePolicyConfig(payload.policy);
  if (!policy.enableAutoModeration) {
    return {
      riskLevel: 'low',
      score: 0,
      categories: ['safe'],
      action: 'approved',
      reason: '自動モデレーションが無効化されているため公開されました。',
      userMessage: '安全チェックを完了しました。',
      findings: [],
      source: 'rule_engine',
      fallbackUsed: false,
      checkedAtTs: nowTs,
    };
  }

  const findings: ModerationFinding[] = [];
  let maxScore = 0;

  // 1. Validate optional file metadata if present
  if (payload.fileSizeBytes !== undefined && payload.fileSizeBytes > policy.maxFileSizeMb * 1024 * 1024) {
    maxScore = Math.max(maxScore, 90);
    findings.push({
      modality: 'policy',
      category: 'abuse_limit',
      riskLevel: 'high',
      detail: `ファイルサイズが上限（${policy.maxFileSizeMb}MB）を超えています。`,
    });
  }

  const segments: { modality: ModerationFinding['modality']; text: string }[] = [
    {
      modality: 'text',
      text: [
        payload.title,
        payload.summary,
        payload.creatorName,
        payload.creatorRole,
        payload.hashtags.join(' '),
      ]
        .filter(Boolean)
        .join(' '),
    },
    {
      modality: 'audio_transcript',
      text: [payload.captionsText, payload.audioTranscript ?? ''].filter(Boolean).join(' '),
    },
  ];

  // 2. Built-in safety pattern rules
  for (const segment of segments) {
    if (!segment.text.trim()) continue;
    for (const rule of BUILTIN_RULES) {
      if (rule.patterns.some((pattern) => pattern.test(segment.text))) {
        maxScore = Math.max(maxScore, rule.score);
        findings.push({
          modality: segment.modality,
          category: rule.category,
          riskLevel: rule.severity,
          detail: `${rule.label}を検知しました。`,
        });
      }
    }
  }

  const combinedText = segments.map((s) => s.text).join(' ');
  const combinedLower = combinedText.toLowerCase();

  // 3. Custom NG words from moderation policy
  for (const rawWord of policy.customNgWords) {
    const word = rawWord.trim();
    if (!word) continue;
    if (combinedLower.includes(word.toLowerCase())) {
      maxScore = Math.max(maxScore, policy.highRiskThreshold + 10);
      findings.push({
        modality: 'text',
        category: 'harassment',
        riskLevel: 'high',
        detail: `禁止ワード設定に一致する表現が含まれています。`,
      });
      break;
    }
  }

  // 4. Suspicious external domains / excessive URL stuffing
  const urlMatches = combinedText.match(/https?:\/\/[^\s]+/gi) ?? [];
  for (const domain of policy.suspiciousDomains) {
    const cleanDomain = domain.trim().toLowerCase();
    if (!cleanDomain) continue;
    if (combinedLower.includes(cleanDomain)) {
      maxScore = Math.max(maxScore, Math.max(policy.mediumRiskThreshold + 12, 55));
      findings.push({
        modality: 'text',
        category: 'spam',
        riskLevel: 'medium',
        detail: `外部短縮URLまたは要確認ドメイン（${cleanDomain}）が含まれています。`,
      });
    }
  }

  if (urlMatches.length >= 3) {
    maxScore = Math.max(maxScore, 62);
    findings.push({
      modality: 'text',
      category: 'spam',
      riskLevel: 'medium',
      detail: '複数の外部URLが連続して含まれています（スパム確認対象）。',
    });
  }

  const categories = Array.from(new Set(findings.map((f) => f.category)));
  const finalCategories: ModerationCategory[] = categories.length > 0 ? categories : ['safe'];
  const { riskLevel, action } = scoreToRiskAndAction(maxScore, policy);

  const reason =
    findings.length > 0
      ? findings.map((f) => f.detail).slice(0, 3).join(' / ')
      : 'テキスト・メタデータに規約違反の兆候は検出されませんでした。';

  let userMessage = '安全チェックを通過しました。';
  if (action === 'blocked') {
    userMessage = `利用規約や安全基準に反する可能性があるため投稿できませんでした（${reason}）。`;
  } else if (action === 'pending_review') {
    userMessage = `確認が必要な表現または外部誘導の可能性があるため、一般公開を保留し「確認待ち（要審査）」として記録しました。`;
  }

  return {
    riskLevel,
    score: Math.min(100, Math.max(0, Math.round(maxScore))),
    categories: finalCategories,
    action,
    reason,
    userMessage,
    findings,
    source: 'rule_engine',
    fallbackUsed: false,
    checkedAtTs: nowTs,
  };
}

export function mergeModerationResults(
  ruleResult: ModerationResult,
  aiResult: Partial<ModerationResult> | null,
  policyInput?: Partial<ModerationPolicyConfig>,
  nowTs = Date.now()
): ModerationResult {
  const policy = mergePolicyConfig(policyInput);

  if (!aiResult) {
    return {
      ...ruleResult,
      checkedAtTs: nowTs,
    };
  }

  const mergedScore = Math.min(
    100,
    Math.max(0, Math.round(Math.max(ruleResult.score, aiResult.score ?? 0)))
  );
  const { riskLevel, action } = scoreToRiskAndAction(mergedScore, policy);

  const combinedCategories = Array.from(
    new Set([
      ...ruleResult.categories.filter((c) => c !== 'safe'),
      ...(aiResult.categories ?? []).filter((c) => c !== 'safe'),
    ])
  );
  const finalCategories: ModerationCategory[] =
    combinedCategories.length > 0 ? combinedCategories : ['safe'];

  const findings = [...ruleResult.findings, ...(aiResult.findings ?? [])];
  const reasonParts = [
    aiResult.reason && aiResult.score && aiResult.score > 0 ? aiResult.reason : '',
    ruleResult.findings.length > 0 ? ruleResult.reason : '',
  ].filter(Boolean);

  const reason =
    reasonParts.length > 0
      ? reasonParts.join(' / ')
      : aiResult.reason || ruleResult.reason;

  let userMessage = 'AIおよび安全ルールによるチェックを通過しました。';
  if (action === 'blocked') {
    userMessage = `利用規約や安全基準に反する可能性があるため投稿できませんでした（${reason}）。`;
  } else if (action === 'pending_review') {
    userMessage = `文脈または映像・表現の確認が必要なため、一般公開を保留し「確認待ち（要審査）」として保存しました。`;
  }

  return {
    riskLevel,
    score: mergedScore,
    categories: finalCategories,
    action,
    reason,
    userMessage,
    findings,
    source: 'hybrid',
    fallbackUsed: Boolean(aiResult.fallbackUsed),
    aiError: aiResult.aiError,
    checkedAtTs: nowTs,
  };
}
