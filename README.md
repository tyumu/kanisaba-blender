# kanisaba-blender

部内向けの Blender 講座サイトおよび連携 Blender アドオンのリポジトリです。

## 構成

- `web/` : Astro (SSR + Node アダプタ) + MDX + React Three Fiber (R3F) + Tailwind CSS + Discord OAuth2 + Firestore
- `addon/` : Blender 4.2+ 用コンパニオンアドオン（Loopback OAuth ワンクリック連携・進捗同期）
- `scripts/setup-gcp-deploy.sh` : Google Cloud Shell 用の自動デプロイ基盤構築スクリプト

## ローカル開発

```bash
cd web
cp .env.example .env
npm install
npm run dev
```

## 講座の追加方法

`web/src/content/courses/<シリーズ名>/<記事>.mdx` を追加するだけで、Web ページと `/api/courses.json`（Blender アドオン連携用 JSON）の両方に自動反映されます。

## Cloud Run 自動デプロイ（GitHub Actions + WIF）

`.github/workflows/deploy.yml` により、`main` ブランチの `web/**` 更新時に Artifact Registry へビルド＆Cloud Run (`asia-northeast1`) へ自動デプロイされます（`GCP_PROJECT_ID` 未設定時はスキップされます）。

### 初回セットアップ（1回だけ）
1. Google Cloud Console の **Cloud Shell** で以下を実行：
   ```bash
   git clone https://github.com/tyumu/kanisaba-blender.git
   cd kanisaba-blender
   PROJECT_ID="<あなたのGCPプロジェクトID>" bash scripts/setup-gcp-deploy.sh
   ```
2. スクリプト末尾に表示された値を GitHub リポジトリの `Settings > Secrets and variables > Actions` に登録：
   - **Variables**: `GCP_PROJECT_ID`
   - **Secrets**: `WIF_PROVIDER`, `WIF_SERVICE_ACCOUNT`
3. GitHub Actions の **Deploy to Cloud Run** を手動実行（または `main` へ push）して初回デプロイを確認。
4. 公開 URL 確定後、Cloud Run の環境変数（`SESSION_SECRET`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`, `DISCORD_WEBHOOK_URL`, `REQUIRE_LOGIN_FOR_ASK`）と Firestore（ネイティブモード）を設定。
5. 独自ドメインを使う場合は、Cloud Run のカスタムドメインマッピングで `blender.kanisaba.com` 等を追加し、Cloudflare DNS に `CNAME`（最初はグレー雲 / DNS のみ）を登録。
