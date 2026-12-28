import type { DesignId, GenreId, MusicId } from '../types';

export interface Genre {
  label: string;
  tag: string;
  color: string;
  design: DesignId;
  music: Exclude<MusicId, 'none'>;
  /** 場面ごとの「何を書けばいいか」 */
  hints: string[];
  endHint: { name: string; message: string; place: string };
}

export const GENRE_ORDER: GenreId[] = ['shop', 'club', 'work', 'biz', 'town', 'trip'];

export const GENRES: Record<GenreId, Genre> = {
  shop: {
    label: 'お店・地域', tag: '#お店紹介', color: '#e8a33d', design: 'bold', music: 'bright',
    hints: ['ひとことで言うと、どんなお店？', 'いちばんのおすすめは？', '来た人に喜ばれることは？', '初めての人に伝えたいことは？'],
    endHint: { name: '例：カフェ こもれび', message: '例：ふらっと、お立ち寄りください', place: '例：駅から歩いて5分／10時〜18時' },
  },
  club: {
    label: '部活・サークル', tag: '#部活紹介', color: '#ef6a4c', design: 'news', music: 'pop',
    hints: ['ひとことで言うと、どんな部活？', 'ふだんは何をしている？', '初心者でも大丈夫？', '入るとどんないいことがある？'],
    endHint: { name: '例：〇〇高校 吹奏楽部', message: '例：見学、いつでも待ってます！', place: '例：毎週水曜 音楽室' },
  },
  work: {
    label: '個人・作品', tag: '#作品紹介', color: '#7a6ff0', design: 'soft', music: 'calm',
    hints: ['何を作っている人？', 'この作品のこだわりは？', 'どんなふうに作っている？', '誰に届けたい？'],
    endHint: { name: '例：活動名・お名前', message: '例：ご依頼、お待ちしています', place: '例：プロフィールのリンクから' },
  },
  biz: {
    label: '商品・サービス', tag: '#サービス紹介', color: '#4f5bd5', design: 'bold', music: 'pop',
    hints: ['どんな困りごとを解決する？', '使うとどうなる？', 'ほかとの違いは？', '始めるのに必要なことは？'],
    endHint: { name: '例：サービス名', message: '例：まずは無料でお試しください', place: '例：プロフィールのリンクから' },
  },
  town: {
    label: 'まち・活動', tag: '#地域活動', color: '#2f9e7a', design: 'news', music: 'calm',
    hints: ['何についてのお知らせ？', 'いちばん伝えたいことは？', '参加するとどうなる？', 'いつ・どこで？'],
    endHint: { name: '例：団体・活動の名前', message: '例：どなたでも参加できます', place: '例：3月10日（日）10時〜 市民会館' },
  },
  trip: {
    label: 'おでかけ・風景', tag: '#おでかけ', color: '#2f9e7a', design: 'soft', music: 'calm',
    hints: ['ここは、どんな場所？', 'いちばん見てほしい所は？', 'そのとき、どう感じた？', 'どんな人に来てほしい？'],
    endHint: { name: '例：場所の名前', message: '例：お散歩に、ちょうどいい場所です', place: '例：駅から歩いて10分' },
  },
};

export const COLORS = ['#e8a33d', '#ef6a4c', '#d6457a', '#7a6ff0', '#4f5bd5', '#2f9e7a', '#22263f'];
