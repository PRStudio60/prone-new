interface Req {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}
interface Res {
  status(code: number): Res;
  json(body: unknown): unknown;
}

const MAX = 1000;
const recent = new Map<string, number[]>();

export function buildWebhookPayload(url: URL, message: string, contact: string): Record<string, unknown> {
  const safe = (v: string) => v.replace(/</g, '＜').replace(/>/g, '＞');
  const text = [`【PROne】ご意見`, safe(message), contact && `連絡先: ${safe(contact)}`].filter(Boolean).join('\n');
  if (/(^|\.)discord(app)?\.com$/.test(url.hostname)) return { content: text.slice(0, 1900), allowed_mentions: { parse: [] } };
  if (url.hostname === 'hooks.slack.com') return { text };
  return { app: 'PROne', message, contact };
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, MAX) : '';
  const contact = typeof body.contact === 'string' ? body.contact.trim().slice(0, 120) : '';
  if (!message) return res.status(400).json({ ok: false });

  const forwarded = req.headers?.['x-real-ip'] ?? req.headers?.['x-forwarded-for'];
  const ip = String(Array.isArray(forwarded) ? forwarded[0] : (forwarded ?? '')).split(',')[0].trim();
  const now = Date.now();
  if (recent.size > 5000) recent.clear();
  const times = (recent.get(ip) ?? []).filter((t) => t > now - 600_000);
  if (times.length >= 5) return res.status(429).json({ ok: false });
  recent.set(ip, [...times, now]);

  let url: URL;
  try {
    url = new URL(process.env.FEEDBACK_WEBHOOK_URL ?? '');
    if (url.protocol !== 'https:') throw new Error('https only');
  } catch {
    return res.status(503).json({ ok: false });
  }
  try {
    const sent = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildWebhookPayload(url, message, contact)),
      signal: AbortSignal.timeout(6000),
    });
    return sent.ok ? res.status(200).json({ ok: true }) : res.status(502).json({ ok: false });
  } catch {
    return res.status(502).json({ ok: false });
  }
}
