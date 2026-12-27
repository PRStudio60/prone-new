# PROne（ピーアールワン）

写真を選んでひとこと添えると、音楽つきの60秒以内のPR動画（MP4）ができるアプリです。

- 動画は端末の中で作ります。写真・動画・文章は外に送りません。
- AIや有料のAPIは使っていません。
- 作りかけの内容は、ブラウザの中（IndexedDB）に保存します。

## 動かす

```
bun install
bun run dev
```

## 公開（Vercel）

このフォルダの中身をGitHubに置き、Vercelで読み込みます。必須の環境変数はありません。
`FEEDBACK_WEBHOOK_URL` にDiscordかSlackのWebhook URLを入れると、アプリの「ご意見・不具合」が届きます。

動画の書き出しには [Mediabunny](https://mediabunny.dev/)（MPL-2.0）を使っています。
