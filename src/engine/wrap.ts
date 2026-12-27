const NO_START = /^[、。，．・：；？！?!ー〜）)」』】〉》ゃゅょっぁぃぅぇぉャュョッァィゥェォ…]/;

function pieces(text: string): string[] {
  type Seg = { segment(input: string): Iterable<{ segment: string }> };
  const Ctor = (Intl as unknown as { Segmenter?: new (l: string, o: object) => Seg }).Segmenter;
  const raw = Ctor
    ? Array.from(new Ctor('ja', { granularity: 'word' }).segment(text), (s) => s.segment)
    : [...text];
  // 助詞や句読点だけが行頭に来ると読みにくいので、前の言葉にくっつける
  const out: string[] = [];
  for (const p of raw) {
    if (out.length && /^[ごお]$/.test(out[out.length - 1])) {
      out[out.length - 1] += p;
      continue;
    }
    // 「スマ|ホ」のように、辞書にないカタカナ語が途中で切れるのを防ぐ
    const before = out[out.length - 1] ?? '';
    if (/[ァ-ヶー]$/.test(before) && /^[ァ-ヶー]+$/.test(p) && [...before].length + [...p].length <= 10) {
      out[out.length - 1] += p;
      continue;
    }
    const particle = !/^[ごお]$/.test(p) && ( /^[ぁ-ん]{1,2}$/.test(p) || NO_START.test(p));
    if (out.length && particle && [...out[out.length - 1]].length + [...p].length <= 8) out[out.length - 1] += p;
    else out.push(p);
  }
  return out;
}

/** 日本語を言葉の切れ目で折り返す。改行はそのまま生かす。 */
export function wrapText(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const piece of pieces(paragraph.trim())) {
      // 句読点は、少しはみ出しても行末に残す
      if (measure(line + piece) <= maxWidth || (line && NO_START.test(piece) && [...piece].length === 1)) {
        line += piece;
        continue;
      }
      if (line.trim()) lines.push(line.trim());
      line = '';
      for (const ch of [...piece]) {
        if (line && measure(line + ch) > maxWidth && !NO_START.test(ch)) {
          lines.push(line);
          line = '';
        }
        line += ch;
      }
    }
    if (line.trim()) lines.push(line.trim());
  }
  return lines;
}

/** 最後の行に1文字だけ残らないように、行の長さをそろえる。 */
function balance(text: string, lines: string[], maxWidth: number, measure: (s: string) => number): string[] {
  let best = lines;
  if (lines.length < 2 || text.includes('\n')) return best;
  for (let rate = 0.95; rate >= 0.5; rate -= 0.05) {
    const next = wrapText(text, maxWidth * rate, measure);
    if (next.length > lines.length) break;
    best = next;
  }
  return best;
}

/** 指定した行数に収まる、いちばん大きな文字サイズを選ぶ。 */
export function fitText(
  text: string,
  maxWidth: number,
  maxLines: number,
  size: number,
  measureAt: (s: string, size: number) => number,
): { lines: string[]; size: number } {
  let current = size;
  for (;;) {
    const lines = wrapText(text, maxWidth, (s) => measureAt(s, current));
    if (lines.length <= maxLines || current <= size * 0.45) return { lines: balance(text, lines, maxWidth, (s) => measureAt(s, current)), size: current };
    current *= 0.93;
  }
}
