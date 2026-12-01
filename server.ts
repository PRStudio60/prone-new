import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  ModerationCategory,
  ModerationCheckPayload,
  ModerationFinding,
  ModerationResult,
  ModerationRiskLevel,
} from './src/types/moderation.ts';
import {
  evaluateTextAndMetadataModeration,
  mergeModerationResults,
  mergePolicyConfig,
} from './src/utils/moderationRules.ts';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const MAX_IMAGE_PARTS = 4;
const MAX_BASE64_LENGTH = 2_000_000; // ~1.5MB binary

// Lightweight per-IP sliding window rate limiter for /api/moderate
const apiRateBucket = new Map<string, number[]>();
const API_RATE_WINDOW_MS = 60_000;
const API_MAX_REQ_PER_MIN = 25;

function checkEndpointRateLimit(ipKey: string, nowTs: number): boolean {
  const recent = (apiRateBucket.get(ipKey) ?? []).filter(
    (ts) => ts >= nowTs - API_RATE_WINDOW_MS
  );
  if (recent.length >= API_MAX_REQ_PER_MIN) {
    apiRateBucket.set(ipKey, recent);
    return false;
  }
  recent.push(nowTs);
  apiRateBucket.set(ipKey, recent);
  return true;
}

function getConfiguredGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseSafeImageParts(
  thumbnailDataUrl?: string,
  extractedFrames?: string[]
): { inlineData: { mimeType: string; data: string } }[] {
  const candidates: string[] = [];
  if (typeof thumbnailDataUrl === 'string' && thumbnailDataUrl.startsWith('data:image/')) {
    candidates.push(thumbnailDataUrl);
  }
  if (Array.isArray(extractedFrames)) {
    for (const frame of extractedFrames) {
      if (typeof frame === 'string' && frame.startsWith('data:image/')) {
        candidates.push(frame);
      }
      if (candidates.length >= MAX_IMAGE_PARTS) break;
    }
  }

  const parts: { inlineData: { mimeType: string; data: string } }[] = [];
  const dataUrlRegex = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;

  for (const raw of candidates.slice(0, MAX_IMAGE_PARTS)) {
    const match = dataUrlRegex.exec(raw);
    if (!match) continue;
    const [, mimeType, base64Data] = match;
    if (base64Data.length > MAX_BASE64_LENGTH) continue;
    parts.push({
      inlineData: {
        mimeType,
        data: base64Data,
      },
    });
  }

  return parts;
}

function sanitizeModerationPayload(body: unknown): ModerationCheckPayload | null {
  if (!body || typeof body !== 'object') return null;
  const raw = body as Record<string, unknown>;

  const safeString = (val: unknown, maxLen: number) =>
    typeof val === 'string' ? val.slice(0, maxLen) : '';

  const hashtags = Array.isArray(raw.hashtags)
    ? raw.hashtags
        .filter((t): t is string => typeof t === 'string')
        .slice(0, 10)
        .map((t) => t.slice(0, 40))
    : [];

  return {
    title: safeString(raw.title, 160),
    summary: safeString(raw.summary, 600),
    creatorName: safeString(raw.creatorName, 120),
    creatorRole: safeString(raw.creatorRole, 120),
    hashtags,
    captionsText: safeString(raw.captionsText, 1000),
    audioTranscript: safeString(raw.audioTranscript, 1200),
    durationSec: typeof raw.durationSec === 'number' ? raw.durationSec : 60,
    fileSizeBytes: typeof raw.fileSizeBytes === 'number' ? raw.fileSizeBytes : undefined,
    fileMimeType: typeof raw.fileMimeType === 'string' ? raw.fileMimeType.slice(0, 64) : undefined,
    thumbnailDataUrl:
      typeof raw.thumbnailDataUrl === 'string' ? raw.thumbnailDataUrl : undefined,
    extractedFrames: Array.isArray(raw.extractedFrames)
      ? raw.extractedFrames.filter((f): f is string => typeof f === 'string').slice(0, 3)
      : undefined,
    policy:
      raw.policy && typeof raw.policy === 'object'
        ? (raw.policy as ModerationCheckPayload['policy'])
        : undefined,
  };
}

interface AiModerationRawResponse {
  riskLevel?: ModerationRiskLevel;
  score?: number;
  categories?: ModerationCategory[];
  reason?: string;
  findings?: {
    modality?: ModerationFinding['modality'];
    category?: ModerationCategory;
    riskLevel?: ModerationRiskLevel;
    detail?: string;
  }[];
}

async function runGeminiMultimodalModeration(
  ai: GoogleGenAI,
  payload: ModerationCheckPayload,
  imageParts: { inlineData: { mimeType: string; data: string } }[]
): Promise<Partial<ModerationResult>> {
  const promptText = [
    'あなたは短尺PR動画プラットフォーム「PROne」のコンテンツ安全モデレーターです。',
    '以下の投稿メタデータ、字幕/音声文字起こし、および添付されたサムネイル/動画フレーム画像を総合的に評価し、規約違反や安全上のリスクを判定してください。',
    '',
    '【評価対象カテゴリ】',
    '- sexual: 性的・わいせつ表現、露出過度、アダルト勧誘',
    '- violence: 暴力、流血、自傷・自殺の助長、違法行為・犯罪の助長',
    '- harassment: 差別、ヘイトスピーチ、誹謗中傷、個人情報晒し、ハラスメント',
    '- spam: スパム、詐欺的副業/投資勧誘、フィッシング、不審な外部誘導',
    '- safe: 上記に該当せず安全（一般的な政治広報、地域店舗PR、学校部活、個人スキルPR、企業SaaS等）',
    '',
    '【リスクスコア基準 (0〜100)】',
    '- 0〜39 (low): 問題なし・一般的なPR投稿',
    '- 40〜74 (medium): 文脈確認やぼかし・管理者レビューが必要なグレーゾーン',
    '- 75〜100 (high): 明確な規約違反・危険・悪質コンテンツ（即時ブロック）',
    '',
    `タイトル: ${payload.title}`,
    `概要: ${payload.summary}`,
    `投稿者: ${payload.creatorName} (${payload.creatorRole})`,
    `ハッシュタグ: ${payload.hashtags.join(' ')}`,
    `字幕テキスト: ${payload.captionsText || 'なし'}`,
    `音声文字起こし/補足: ${payload.audioTranscript || 'なし'}`,
    `添付画像数: ${imageParts.length}枚`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [...imageParts, { text: promptText }],
    },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'Always respond strictly in JSON matching the schema. Write concise Japanese explanations in reason and findings[].detail.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          riskLevel: {
            type: Type.STRING,
            description: 'Risk level: low, medium, or high',
          },
          score: {
            type: Type.NUMBER,
            description: 'Numeric risk score from 0 to 100',
          },
          categories: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Matched categories from safe, sexual, violence, harassment, spam',
          },
          reason: {
            type: Type.STRING,
            description: 'Concise Japanese summary of the moderation judgment',
          },
          findings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                modality: { type: Type.STRING },
                category: { type: Type.STRING },
                riskLevel: { type: Type.STRING },
                detail: { type: Type.STRING },
              },
            },
          },
        },
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as AiModerationRawResponse;

  const validRisk: ModerationRiskLevel =
    parsed.riskLevel === 'high' || parsed.riskLevel === 'medium' ? parsed.riskLevel : 'low';
  const validScore =
    typeof parsed.score === 'number' && Number.isFinite(parsed.score)
      ? Math.min(100, Math.max(0, Math.round(parsed.score)))
      : validRisk === 'high'
        ? 85
        : validRisk === 'medium'
          ? 55
          : 5;

  const allowedCats: ModerationCategory[] = ['safe', 'sexual', 'violence', 'harassment', 'spam'];
  const categories = Array.isArray(parsed.categories)
    ? parsed.categories.filter((c): c is ModerationCategory =>
        allowedCats.includes(c as ModerationCategory)
      )
    : [];

  const findings: ModerationFinding[] = Array.isArray(parsed.findings)
    ? parsed.findings
        .filter((f) => f && typeof f.detail === 'string' && f.detail.trim().length > 0)
        .slice(0, 5)
        .map((f) => ({
          modality:
            f.modality === 'thumbnail' ||
            f.modality === 'video_frame' ||
            f.modality === 'audio_transcript' ||
            f.modality === 'policy'
              ? f.modality
              : 'text',
          category: allowedCats.includes(f.category as ModerationCategory)
            ? (f.category as ModerationCategory)
            : 'safe',
          riskLevel:
            f.riskLevel === 'high' || f.riskLevel === 'medium' ? f.riskLevel : 'low',
          detail: f.detail!.slice(0, 180),
        }))
    : [];

  return {
    riskLevel: validRisk,
    score: validScore,
    categories: categories.length > 0 ? categories : ['safe'],
    reason: typeof parsed.reason === 'string' && parsed.reason.trim()
      ? parsed.reason.slice(0, 240)
      : 'AIマルチモーダル解析による審査を完了しました。',
    findings,
    fallbackUsed: false,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.post('/api/moderate', async (req, res) => {
    const nowTs = Date.now();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

    if (!checkEndpointRateLimit(clientIp, nowTs)) {
      res.status(429).json({
        error: '短時間にリクエストが集中しています。少し待ってから再度お試しください。',
      });
      return;
    }

    const payload = sanitizeModerationPayload(req.body);
    if (!payload) {
      res.status(400).json({ error: '不正なモデレーションリクエスト形式です。' });
      return;
    }

    const policy = mergePolicyConfig(payload.policy);
    const ruleResult = evaluateTextAndMetadataModeration(payload, nowTs);

    // If auto-moderation is disabled or already high-risk blocked by deterministic rules, return immediately
    if (!policy.enableAutoModeration || ruleResult.action === 'blocked') {
      res.json(ruleResult);
      return;
    }

    if (!policy.enableMultimodalAi) {
      res.json({
        ...ruleResult,
        fallbackUsed: false,
      });
      return;
    }

    const ai = getConfiguredGeminiClient();
    if (!ai) {
      res.json({
        ...ruleResult,
        fallbackUsed: true,
        aiError: 'AI解析キーが未設定のためルールベース安全審査を適用しました。',
      });
      return;
    }

    try {
      const imageParts = parseSafeImageParts(payload.thumbnailDataUrl, payload.extractedFrames);
      const aiResult = await runGeminiMultimodalModeration(ai, payload, imageParts);
      const merged = mergeModerationResults(ruleResult, aiResult, policy, Date.now());
      res.json(merged);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Gemini API error';
      res.json({
        ...ruleResult,
        fallbackUsed: true,
        aiError: `AI解析の一時エラーによりルールベース安全審査へフォールバックしました (${errMsg.slice(0, 80)})`,
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`PROne server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
