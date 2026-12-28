export type GenreId = 'shop' | 'club' | 'work' | 'biz' | 'town' | 'trip';
export type Ratio = 'tall' | 'square' | 'wide';
export type DesignId = 'bold' | 'soft' | 'news';
export type MusicId = 'bright' | 'calm' | 'pop' | 'none';
export type Pace = 'slow' | 'normal' | 'fast';

export interface Scene {
  id: string;
  kind: 'image' | 'video';
  blob: Blob;
  width: number;
  height: number;
  text: string;
  /** 動画の場面だけで使う（秒） */
  clipLength?: number;
  clipStart?: number;
  clipUse?: number;
  clipSound?: boolean;
  /** 端を切らずに写真全体を見せる */
  showWhole?: boolean;
}

export interface EndCard {
  name: string;
  message: string;
  place: string;
}

export interface Project {
  id: string;
  genre: GenreId;
  ratio: Ratio;
  design: DesignId;
  color: string;
  music: MusicId;
  pace: Pace;
  scenes: Scene[];
  end: EndCard;
  credit: boolean;
  createdAt: number;
  updatedAt: number;
}
