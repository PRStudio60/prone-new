import { afterEach, describe, expect, it, vi } from 'vitest';
import handler, { buildWebhookPayload } from '../api/feedback';
import { inkOn, showsWhole } from '../src/engine/draw';
import { MAX_SECONDS, buildTimeline, imageSeconds, segmentAt } from '../src/engine/timeline';
import { fitText, wrapText } from '../src/engine/wrap';
import { buildPostText, isInAppBrowser, xLength } from '../src/lib/post';

const end = { name: '', message: '', place: '' };
const image = (text = '') => ({ kind: 'image' as const, text });
const clip = (clipLength: number, clipUse?: number, clipStart = 0) => ({ kind: 'video' as const, text: '', clipLength, clipUse, clipStart });

describe('時間割', () => {
  it('文字が多いほど長く、速さで変わる', () => {
    expect(imageSeconds('長い文章ですよ'.repeat(4), 'normal')).toBeGreaterThan(imageSeconds('短い', 'normal'));
    expect(imageSeconds('a', 'slow')).toBeGreaterThan(imageSeconds('a', 'fast'));
  });
  it('案内は書いたときだけ付く', () => {
    expect(buildTimeline({ pace: 'normal', end, scenes: [image()] }).segments).toHaveLength(1);
    const t = buildTimeline({ pace: 'normal', end: { ...end, name: '店' }, scenes: [image()] });
    expect(t.segments.at(-1)?.kind).toBe('end');
  });
  it.each([
    ['写真だけ', Array.from({ length: 12 }, () => image('あ'.repeat(60)))],
    ['動画だけ', [clip(50), clip(50)]],
    ['まざり', [clip(58), ...Array.from({ length: 11 }, () => image('あ'.repeat(60)))]],
  ])('どんな組み合わせでも60秒に収まる：%s', (_, scenes) => {
    const t = buildTimeline({ pace: 'slow', end: { ...end, name: '店' }, scenes });
    expect(t.total).toBeLessThanOrEqual(MAX_SECONDS + 0.001);
    expect(t.squeezed).toBe(true);
    expect(Math.min(...t.segments.map((s) => s.duration))).toBeGreaterThan(0.5);
  });
  it('動画は残りの長さを超えない', () => {
    expect(buildTimeline({ pace: 'normal', end, scenes: [clip(10, 8, 6)] }).total).toBe(4);
  });
  it('時刻から場面がわかる', () => {
    const t = buildTimeline({ pace: 'normal', end, scenes: [image(), image()] });
    expect([segmentAt(t, 0), segmentAt(t, t.segments[1].start), segmentAt(t, 999)]).toEqual([0, 1, 1]);
  });
});

describe('文字の折り返し', () => {
  const measure = (s: string) => [...s].length;
  it('句読点が行頭に来ない・文字が消えない', () => {
    const text = '自家焙煎の一杯と、手仕事の器をご用意しています。どうぞ、お気軽に！';
    for (let w = 5; w < 20; w += 1) {
      const lines = wrapText(text, w, measure);
      expect(lines.join('')).toBe(text);
      expect(lines.some((l) => /^[、。！]/.test(l))).toBe(false);
      expect(lines.some((l) => /[^ぁ-ん]ご$|をご$/.test(l))).toBe(false);
    }
  });
  it('改行を生かし、長い英字も切る', () => {
    expect(wrapText('一行目\n二行目', 10, measure)).toEqual(['一行目', '二行目']);
    expect(Math.max(...wrapText('a'.repeat(50), 10, measure).map((l) => l.length))).toBeLessThanOrEqual(10);
  });
  it('カタカナ語を途中で切らない', () => {
    for (let w = 5; w < 18; w += 1) {
      expect(wrapText('いい写真、スマホに眠っていませんか？', w, measure).some((l) => /スマ$|ス$/.test(l))).toBe(false);
    }
  });
  it('最後の行に1文字だけ残さない', () => {
    const { lines } = fitText('夕暮れに灯る、小さな珈琲店', 12, 3, 1, (s, z) => [...s].length * z);
    expect(lines).toHaveLength(2);
    expect([...lines[1]].length).toBeGreaterThan(3);
  });
  it('行数に収まるまで小さくする', () => {
    const r = fitText('あ'.repeat(40), 100, 3, 20, (s, z) => s.length * z);
    expect(r.size).toBeLessThan(20);
    expect(r.lines.length).toBeLessThanOrEqual(5);
  });
});

describe('見た目', () => {
  it('背景に合わせて文字色を選ぶ', () => {
    expect(inkOn('#e8a33d')).toBe('#14162b');
    expect(inkOn('#22263f')).toBe('#ffffff');
  });
  it('よこ長の写真をたて動画に入れると全体を見せる。本人の指定が優先', () => {
    expect(showsWhole({ width: 1600, height: 900 }, 1080, 1920)).toBe(true);
    expect(showsWhole({ width: 900, height: 1200 }, 1080, 1920)).toBe(false);
    expect(showsWhole({ width: 1600, height: 900, showWhole: false }, 1080, 1920)).toBe(false);
  });
});

describe('投稿文', () => {
  const scenes = (texts: string[]) => texts.map((text) => ({ text })) as never;
  it('Xの文字数に収まる', () => {
    const text = buildPostText({ genre: 'shop', scenes: scenes(['あ'.repeat(60), 'い'.repeat(60), 'う'.repeat(60)]), end: { name: 'え'.repeat(20), message: '', place: '' } });
    expect(xLength(text)).toBeLessThanOrEqual(280);
    expect(text).toContain('#PROne');
  });
  it('何も書いていなくても崩れない', () => {
    expect(buildPostText({ genre: 'club', scenes: scenes(['', '']), end })).toBe('#部活紹介 #PROne');
  });
  it('アプリ内ブラウザを見分ける', () => {
    expect(isInAppBrowser('Mozilla/5.0 Twitter for iPhone')).toBe(true);
    expect(isInAppBrowser('Mozilla/5.0 Safari/605')).toBe(false);
  });
});

describe('ご意見', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  const call = async (body: unknown, ip: string, method = 'POST') => {
    let code = 0;
    const res = { status: (c: number) => ((code = c), res), json: (b: unknown) => b };
    await handler({ method, body, headers: { 'x-real-ip': ip } }, res);
    return code;
  };
  it('届け先に合わせた形で送り、一斉通知はさせない', () => {
    const d = buildWebhookPayload(new URL('https://discord.com/api/webhooks/1/x'), '@everyone <b>', '');
    expect(d).toMatchObject({ allowed_mentions: { parse: [] } });
    expect(String(d.content)).toContain('＜b＞');
    expect(buildWebhookPayload(new URL('https://hooks.slack.com/x'), 'a', '')).toHaveProperty('text');
  });
  it('設定なし・空・違うメソッドは断る', async () => {
    vi.stubEnv('FEEDBACK_WEBHOOK_URL', '');
    expect(await call({ message: 'a' }, '1')).toBe(503);
    expect(await call({ message: ' ' }, '1')).toBe(400);
    expect(await call(null, '1', 'GET')).toBe(405);
  });
  it('送れる。続けて送りすぎると止まる', async () => {
    vi.stubEnv('FEEDBACK_WEBHOOK_URL', 'https://hooks.slack.com/x');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('ok')));
    const codes = [];
    for (let i = 0; i < 6; i += 1) codes.push(await call({ message: 'a' }, '2'));
    expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
  });
});
