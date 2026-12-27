import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Xなどのリンク画像は絶対URLが必要なので、Vercelが教えてくれる公開先のアドレスを付ける */
const absoluteOgImage = (): Plugin => ({
  name: 'absolute-og-image',
  transformIndexHtml(html) {
    const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    return host ? html.replace('content="/og-image.png"', `content="https://${host}/og-image.png"`) : html;
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), absoluteOgImage()],
  build: { chunkSizeWarningLimit: 1300 },
});
