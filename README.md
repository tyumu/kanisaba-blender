# kanisaba-blender

部内向けの Blender 講座サイト（`https://kanisaba.cloud.run`）および連携 Blender アドオンのリポジトリです。

## 構成

- `web/` : Astro (SSR + Node アダプタ) + MDX + React Three Fiber (R3F) + Tailwind CSS + Discord OAuth2 + Firestore
- `addon/` : Blender 4.2+ 用コンパニオンアドオン（Loopback OAuth ワンクリック連携・進捗同期）

## ローカル開発

```bash
cd web
cp .env.example .env
npm install
npm run dev
```

## 講座の追加方法

`web/src/content/courses/<シリーズ名>/<記事>.mdx` を追加するだけで、Web ページと `/api/courses.json`（Blender アドオン連携用 JSON）の両方に自動反映されます。

※ Three.js / R3F コンポーネント（`<BlenderViewport />` 等）は SSR ランタイムから除外するため、MDX 内では必ず `client:only="react"` を指定してください。

## デプロイ（Google Cloud Starter Tier）

本番環境は Google Cloud Starter Tier（`useful-parsec-2f6vf` / `asia-southeast1` / サービス名 `kanisaba` / URL `https://kanisaba.cloud.run`）で稼働しています。

ビルド後に `npm prune --omit=dev` でビルド専用・クライアントバンドル済みパッケージ（Three.js / R3F / Tailwind / TypeScript 等）を落としてから、ソース直接アップロードでデプロイします。

```bash
cd web
npm ci
npm run prepare:deploy   # astro build && npm prune --omit=dev
gcloud run deploy kanisaba \
  --project=useful-parsec-2f6vf \
  --region=asia-southeast1 \
  --source=. \
  --no-build \
  --base-image=nodejs22 \
  --run-upload \
  --max-instances=1 \
  --no-cpu-boost
```

### 運用上の注意（Starter Tier 制約）
- Cloud Run サービス `kanisaba` や `.cloud.run` ドメインマッピングは削除しないこと。
- Secret Manager / Artifact Registry / WIF / 追加 API 有効化は Starter Tier 非対応のため使用しません。
- 本番の環境変数には `NODE_ENV=production` と `HOST=0.0.0.0` を設定します（Discord 関連の環境変数が未設定でもサイト閲覧・`localStorage` 進捗チェックは動作します）。
