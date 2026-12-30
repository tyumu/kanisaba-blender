# kanisaba-blender

部内向けの Blender 講座サイトおよび連携 Blender アドオンのリポジトリです。

## 構成

- `web/` : Astro (SSR + Node アダプタ) + MDX + React Three Fiber (R3F) + Tailwind CSS
- `addon/` : Blender 4.x+ 用コンパニオンアドオン（Phase 2 で実装予定）

## ローカル開発

```bash
cd web
cp .env.example .env
npm install
npm run dev
```

## 講座の追加方法

`web/src/content/courses/<シリーズ名>/<記事>.mdx` を追加するだけで、Web ページと `/api/courses.json`（Blender アドオン連携用 JSON）の両方に自動反映されます。

## Cloud Run へのデプロイ

### 方法 A: Cloud Run の GitHub 継続的デプロイ（推奨）
1. Google Cloud Console の Cloud Run でサービスを作成（または既存サービスを選択）
2. 「ソースリポジトリから継続的にデプロイ」で `tyumu/kanisaba-blender` を接続
3. ビルド構成で **Dockerfile** を選択し、パスに `web/Dockerfile`（ビルドコンテキスト `web`）を指定
4. 環境変数（`DISCORD_WEBHOOK_URL` 等）を設定すれば、以降 `main` への push で自動デプロイされます。

### 方法 B: 手動ビルド・確認（Docker）
```bash
cd web
docker build -t kanisaba-blender .
docker run -p 8080:8080 kanisaba-blender
```
