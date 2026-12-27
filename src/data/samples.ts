import { newId } from '../engine/media';
import type { EndCard, GenreId, Project, Ratio } from '../types';
import { GENRES } from './genres';

interface Sample {
  genre: GenreId;
  title: string;
  images: string[];
  texts: string[];
  end: EndCard;
}

/** お手本。お店・学校・人物・サービスはすべて架空。 */
export const SAMPLES: Sample[] = [
  {
    genre: 'shop', title: '灯りのともる、珈琲と工芸の店', images: ['shop1', 'shop2', 'shop3'],
    texts: ['夕暮れに灯る、小さな珈琲店', '自家焙煎の一杯と、手仕事の器', '店主が一杯ずつ、ていねいに'],
    end: { name: '絆珈琲＆工芸', message: 'お散歩の途中に、どうぞ', place: '宵まち商店街／11時〜20時' },
  },
  {
    genre: 'club', title: 'ロボット部、部員募集中！', images: ['club2', 'club1', 'club3'],
    texts: ['ロボット、作ってみない？', '設計もプログラムも、全部自分たちで', 'はんだ付けから教えます。初心者歓迎！'],
    end: { name: 'ロボット研究部', message: '見学、いつでも待ってます！', place: '毎週 水・金 放課後 実習室' },
  },
  {
    genre: 'work', title: '手描きから始めるデザイナー', images: ['work1', 'work2', 'work3'],
    texts: ['手描きから、かたちにする', '毎日のスケッチが、道具になる', '長く使えるものを、一つずつ'],
    end: { name: 'デザイナー 高橋', message: 'ご依頼、お待ちしています', place: 'プロフィールのリンクから' },
  },
  {
    genre: 'biz', title: '会議を短くするサービス', images: ['biz1', 'biz3', 'biz2'],
    texts: ['その会議、もっと短くできます', '数字も予定も、ひとつの画面に', 'みんなで見て、その場で決まる'],
    end: { name: 'まとめボード', message: 'まずは無料でお試しください', place: 'プロフィールのリンクから' },
  },
  {
    genre: 'town', title: 'まちの話し合い、参加者募集', images: ['town1', 'town2', 'town3'],
    texts: ['まちのこと、一緒に話しませんか', '子育ても、防災も、身近な話から', '聞くだけの参加も、大歓迎です'],
    end: { name: 'まちづくり話そう会', message: 'どなたでも参加できます', place: '毎月 第2日曜 10時〜' },
  },
];

const cache = new Map<string, Promise<Project>>();

export function loadSample(sample: Sample, ratio: Ratio = 'tall'): Promise<Project> {
  const key = sample.genre + ratio;
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      const g = GENRES[sample.genre];
      const blobs = await Promise.all(
        sample.images.map(async (name) => {
          const res = await fetch(`/samples/${name}.jpg`);
          if (!res.ok) throw new Error('sample');
          return res.blob();
        }),
      );
      return {
        id: `sample-${sample.genre}`, genre: sample.genre, ratio, design: g.design, color: g.color, music: g.music,
        pace: 'normal' as const, end: sample.end, credit: true, createdAt: 0, updatedAt: 0,
        scenes: blobs.map((blob, i) => ({ id: `${sample.genre}${i}`, kind: 'image' as const, blob, width: 720, height: 960, text: sample.texts[i] })),
      };
    })();
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return p;
}

export function emptyProject(genre: GenreId): Project {
  const g = GENRES[genre];
  const now = Date.now();
  return {
    id: newId(), genre, ratio: 'tall', design: g.design, color: g.color, music: g.music, pace: 'normal',
    scenes: [], end: { name: '', message: '', place: '' }, credit: true, createdAt: now, updatedAt: now,
  };
}
