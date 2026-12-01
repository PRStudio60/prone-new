/**
 * ブラウザ側で動画ファイルから代表フレーム（開始・中盤・終盤の最大3枚）と
 * カスタムサムネイルを軽量なJPEG Data URLとして抽出するユーティリティ。
 * デコード不可やタイムアウト時も例外を投げず安全にフォールバックする。
 */

const MAX_FRAME_WIDTH = 480;
const JPEG_QUALITY = 0.68;
const FRAME_EXTRACT_TIMEOUT_MS = 5000;

function drawResizedCanvas(
  source: HTMLVideoElement | HTMLImageElement,
  naturalWidth: number,
  naturalHeight: number
): string | null {
  if (!naturalWidth || !naturalHeight || typeof document === 'undefined') {
    return null;
  }
  const scale = Math.min(1, MAX_FRAME_WIDTH / naturalWidth);
  const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
  try {
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  } catch {
    return null;
  }
}

export async function extractVideoFrames(
  videoObjectUrl: string,
  frameCount = 3
): Promise<string[]> {
  if (typeof document === 'undefined' || !videoObjectUrl) {
    return [];
  }

  return new Promise<string[]>((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';

    let settled = false;
    const finish = (frames: string[]) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      video.removeAttribute('src');
      video.load();
      resolve(frames);
    };

    const timeoutId = window.setTimeout(() => {
      finish([]);
    }, FRAME_EXTRACT_TIMEOUT_MS);

    video.onerror = () => finish([]);

    video.onloadeddata = async () => {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;
      const ratios = frameCount <= 1 ? [0.25] : [0.15, 0.5, 0.85].slice(0, frameCount);
      const frames: string[] = [];

      for (const ratio of ratios) {
        const targetTime = Math.min(Math.max(0.1, duration * ratio), Math.max(0.1, duration - 0.1));
        const captured = await new Promise<string | null>((seekResolve) => {
          const seekTimeout = window.setTimeout(() => seekResolve(null), 1500);
          video.onseeked = () => {
            window.clearTimeout(seekTimeout);
            seekResolve(drawResizedCanvas(video, video.videoWidth, video.videoHeight));
          };
          try {
            video.currentTime = targetTime;
          } catch {
            window.clearTimeout(seekTimeout);
            seekResolve(null);
          }
        });
        if (captured) {
          frames.push(captured);
        }
      }

      finish(frames);
    };

    video.src = videoObjectUrl;
  });
}

export async function readImageFileAsCompressedDataUrl(file: File): Promise<string | null> {
  if (typeof document === 'undefined' || !file.type.startsWith('image/')) {
    return null;
  }

  return new Promise<string | null>((resolve) => {
    const reader = new FileReader();
    const timeoutId = window.setTimeout(() => resolve(null), 4000);

    reader.onerror = () => {
      window.clearTimeout(timeoutId);
      resolve(null);
    };

    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (!result) {
        window.clearTimeout(timeoutId);
        resolve(null);
        return;
      }

      const img = new Image();
      img.onload = () => {
        window.clearTimeout(timeoutId);
        resolve(drawResizedCanvas(img, img.naturalWidth, img.naturalHeight) ?? result);
      };
      img.onerror = () => {
        window.clearTimeout(timeoutId);
        resolve(null);
      };
      img.src = result;
    };

    reader.readAsDataURL(file);
  });
}
