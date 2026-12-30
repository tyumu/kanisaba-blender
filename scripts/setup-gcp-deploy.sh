#!/usr/bin/env bash
# Google Cloud Shell で1回だけ実行して、GitHub Actions -> Cloud Run 自動デプロイ基盤を構築するスクリプト
# 使い方:
#   PROJECT_ID="your-gcp-project-id" bash scripts/setup-gcp-deploy.sh

set -euo pipefail

PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}"
REGION="${REGION:-asia-northeast1}"
SERVICE_NAME="${SERVICE_NAME:-kanisaba-blender}"
AR_REPO="${AR_REPO:-kanisaba-blender}"
GITHUB_REPO="${GITHUB_REPO:-tyumu/kanisaba-blender}"
POOL_ID="${POOL_ID:-github-pool}"
PROVIDER_ID="${PROVIDER_ID:-github-provider}"
DEPLOY_SA_NAME="${DEPLOY_SA_NAME:-github-deployer}"

if [[ -z "$PROJECT_ID" ]]; then
  echo "エラー: PROJECT_ID を指定してください。例: PROJECT_ID=my-project bash scripts/setup-gcp-deploy.sh" >&2
  exit 1
fi

echo "==> GCP プロジェクトを設定: $PROJECT_ID (リージョン: $REGION)"
gcloud config set project "$PROJECT_ID"
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"

echo "==> 必要な API を有効化"
gcloud services enable \
  run.googleapis.com \
  artifactregistry.googleapis.com \
  iamcredentials.googleapis.com \
  firestore.googleapis.com \
  secretmanager.googleapis.com

echo "==> Artifact Registry (Docker) を作成"
gcloud artifacts repositories describe "$AR_REPO" --location="$REGION" >/dev/null 2>&1 || \
  gcloud artifacts repositories create "$AR_REPO" \
    --repository-format=docker \
    --location="$REGION" \
    --description="Docker images for kanisaba-blender"

echo "==> デプロイ用サービスアカウントを作成・権限付与"
DEPLOY_SA_EMAIL="${DEPLOY_SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
gcloud iam service-accounts describe "$DEPLOY_SA_EMAIL" >/dev/null 2>&1 || \
  gcloud iam service-accounts create "$DEPLOY_SA_NAME" \
    --display-name="GitHub Actions Cloud Run Deployer"

for ROLE in roles/run.admin roles/artifactregistry.writer roles/iam.serviceAccountUser; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:${DEPLOY_SA_EMAIL}" \
    --role="$ROLE" \
    --quiet >/dev/null
done

echo "==> Workload Identity Pool / Provider (GitHub OIDC) を作成"
gcloud iam workload-identity-pools describe "$POOL_ID" --location="global" >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools create "$POOL_ID" \
    --location="global" \
    --display-name="GitHub Actions Pool"

gcloud iam workload-identity-pools providers describe "$PROVIDER_ID" \
  --location="global" --workload-identity-pool="$POOL_ID" >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER_ID" \
    --location="global" \
    --workload-identity-pool="$POOL_ID" \
    --display-name="GitHub Provider" \
    --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.actor=assertion.actor,attribute.repository=assertion.repository" \
    --attribute-condition="assertion.repository=='${GITHUB_REPO}'"

WIF_PROVIDER="projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL_ID}/providers/${PROVIDER_ID}"

gcloud iam service-accounts add-iam-policy-binding "$DEPLOY_SA_EMAIL" \
  --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL_ID}/attribute.repository/${GITHUB_REPO}" \
  --quiet >/dev/null

echo ""
echo "=================================================================="
echo "セットアップ完了！GitHub リポジトリ設定に以下を登録してください："
echo "=================================================================="
echo ""
echo "[Repository Variables] (Settings > Secrets and variables > Actions > Variables)"
echo "  GCP_PROJECT_ID = ${PROJECT_ID}"
echo ""
echo "[Repository Secrets]   (Settings > Secrets and variables > Actions > Secrets)"
echo "  WIF_PROVIDER        = ${WIF_PROVIDER}"
echo "  WIF_SERVICE_ACCOUNT = ${DEPLOY_SA_EMAIL}"
echo ""
echo "登録後、GitHub Actions の 'Deploy to Cloud Run' を手動実行（または main へ push）すると自動デプロイされます。"
