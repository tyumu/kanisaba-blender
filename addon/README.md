# Kanisaba Blender 講座コンパニオン アドオン (v0.3.0)

Blender 4.2+ 対応の軽量コンパニオンアドオンです（Python 標準ライブラリのみで動作し、外部パッケージ不要）。

## 機能

- **ワンクリック連携（Loopback OAuth）**: N パネルの「Discordでワンクリック連携」からブラウザを開き、許可するだけでトークンが自動保存されます。
- **講座・ステップ自動取得**: 起動後に「講座を更新」を押すと `/api/courses.json` を非同期取得するため、サイトに講座を追加するだけでアドオンの再配布なしに反映されます。
- **双方向進捗同期**: N パネルでチェックしたステップは非同期スレッドで `/api/progress` へ送信され、Web サイトと即時同期されます（UI フリーズなし）。
- **操作の自動検知（Phase 3）**: `depsgraph_update_post` で以下を自動検知してステップを完了＆同期します（N パネルからオン・オフ可能）。
  - `object_deleted:<名前>`（例: 初期キューブ削除 `object_deleted:Cube`）
  - `object_added:<名前>`（例: スザンヌ追加 `object_added:Suzanne`）
  - `modifier_added:<種類>`（例: `MIRROR` / `BEVEL` / `SUBSURF`）
  - `mode_entered:<モード>`（例: 編集モード移行 `mode_entered:EDIT`）

## ビルド・インストール手順

1. 配布用 ZIP を作成：
   ```bash
   cd addon
   python3 build_zip.py
   ```
2. Blender 4.2+ を開き、`編集 > プリファレンス > アドオン` の右上メニューから **「ディスクからインストール」** で `kanisaba_blender_addon.zip` を選択して有効化します。
3. 3D ビューポートで `N` キーを押し、**「Blender講座」** タブを開いて「Discordでワンクリック連携」→「講座を更新」を押します。
