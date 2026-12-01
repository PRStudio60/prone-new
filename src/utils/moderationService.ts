import {
  ModerationCheckPayload,
  ModerationPolicyConfig,
  ModerationResult,
} from '../types/moderation';
import {
  evaluateTextAndMetadataModeration,
  mergePolicyConfig,
} from './moderationRules';

const MODERATION_REQUEST_TIMEOUT_MS = 12_000;

export async function runContentModerationCheck(
  payload: ModerationCheckPayload,
  policyOverride?: Partial<ModerationPolicyConfig>
): Promise<ModerationResult> {
  const nowTs = Date.now();
  const policy = mergePolicyConfig(policyOverride ?? payload.policy);
  const fullPayload: ModerationCheckPayload = {
    ...payload,
    policy,
  };

  // 1. Fast deterministic rule check first
  const localRuleResult = evaluateTextAndMetadataModeration(fullPayload, nowTs);
  if (!policy.enableAutoModeration || localRuleResult.action === 'blocked') {
    return localRuleResult;
  }

  // 2. Call server-side multimodal moderation endpoint (/api/moderate) with timeout & safe fallback
  const controller = new AbortController();
  const timeoutId =
    typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), MODERATION_REQUEST_TIMEOUT_MS)
      : null;

  try {
    const response = await fetch('/api/moderate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fullPayload),
      signal: controller.signal,
    });

    if (!response.ok) {
      let errText = `HTTP ${response.status}`;
      try {
        const errBody = (await response.json()) as { error?: string };
        if (errBody?.error) errText = errBody.error;
      } catch {
        // Ignore parse failure
      }
      return {
        ...localRuleResult,
        fallbackUsed: true,
        aiError: `サーバー審査応答エラーのためローカル安全ルールへフォールバックしました (${errText})`,
        checkedAtTs: Date.now(),
      };
    }

    const data = (await response.json()) as ModerationResult;
    if (!data || typeof data.action !== 'string' || typeof data.riskLevel !== 'string') {
      return {
        ...localRuleResult,
        fallbackUsed: true,
        aiError: '審査レスポンス形式が不正だったためローカル安全ルールを適用しました。',
        checkedAtTs: Date.now(),
      };
    }

    return data;
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'モデレーションサーバー応答タイムアウト'
        : 'モデレーションサーバー未接続';
    return {
      ...localRuleResult,
      fallbackUsed: true,
      aiError: `${msg}のため、ルールベース安全審査へ安全にフォールバックしました。`,
      checkedAtTs: Date.now(),
    };
  } finally {
    if (timeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(timeoutId);
    }
  }
}
