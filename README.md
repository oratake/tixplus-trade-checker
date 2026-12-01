# チケプラTrade リセール監視・Discord通知アプリ

チケプラTradeの特定公演ページを定期的に監視し、条件に合致するリセールチケットの出品状況を確認して、変化があった場合にDiscordへ通知するアプリ。

## 監視対象

- https://trade.tixplus.jp/artists/tour/15257
- ミュージカル『刀剣乱舞』 〜真剣乱舞祭2026〜

## 機能

- 1時間ごとにページをFetch (06:00〜23:00 + 11:30, Asia/Tokyo)
- 「1枚」の選択肢が存在するかどうかを監視
- 新規出品を検出（取り下げは通知しない）
- 11:30に当日の状況報告をDiscordへ送信
- 12:00境界をまたいだFetch時は出品状態をリセットして再通知
- 会場フィルタ（通知対象会場の選択）
- Discord Bot（Slash Command + UI）

## セットアップ

### 環境変数

`.env` ファイルを設定する（`.env.example` をコピー）：

```bash
cp .env.example .env
```

| 変数 | 用途 |
|---|---|
| `DISCORD_WEBHOOK_URL` | Webhook通知用 |
| `DISCORD_BOT_TOKEN` | Bot起動用（Slash Command・UI） |
| `DISCORD_CHANNEL_ID` | UI送信チャンネル（`npm run show-ui`用） |

### 依存関係

```bash
npm install
```

## Docker Compose で起動（本番）

```bash
# .env を設定済みであることを確認
docker compose up -d

# ログ確認
docker compose logs -f

# 停止
docker compose down
```

コンテナ内では `dist/scheduler.js` が実行され、node-cron で定期監視を行います。
DB は `./data` にマウントされ、コンテナ再起動後も保持されます。

## 使い方（直接実行）

### 本番運用

```bash
# ワンショット実行 (Fetch → 差分通知)
npm run once

# クリーンワンショット実行 (状態を消去 → Fetch → 全出品をサマリ通知)
npm run reset

# DBの状態のみリセット (Fetchなし・通知なし、動作確認用)
npm run reset-silent

# 全テーブルをクリア
npm run force-reset

# 通知テスト (Discordにテストメッセージを送信)
npm run test-notify

# ステータス確認 (DBの状態を表示)
npm run status

# 常駐実行 (node-cronで定期監視)
npm run scheduler

# 毎分発火のテスト用スケジューラ
npm run test-scheduler
```

### Discord Bot

```bash
# Bot起動 (Slash Command登録 + Interaction処理)
npm run bot

# UIを指定チャンネルに送信
npm run show-ui
```

### Slash Command

| コマンド | 説明 |
|---|---|
| `/ticket arena show-ui` | 会場フィルタUIを表示 |
| `/ticket arena list` | 通知対象会場の一覧 |
| `/ticket arena reset` | 全会場通知にリセット |
| `/ticket arena help` | arenaヘルプ |
| `/ticket resale check` | ワンショットFetch・通知 |
| `/ticket resale reset` | リセット+Fetch+サマリ通知 |
| `/ticket resale reset-silent` | リセットのみ（Fetchなし） |
| `/ticket resale help` | resaleヘルプ |
| `/ticket help` | 全コマンドヘルプ |

### 開発・デバッグ

```bash
# 取得結果を確認 (DBに保存しない)
npm run fetch

# FetchしてDBに同期 (通知しない)
npm run sync

# ビルド
npm run build
```

## プロジェクト構成

```
src/
  index.ts              # メインエントリポイント（ワンショット）
  scheduler.ts          # 定期実行（node-cron）
  scheduler-test.ts     # テスト用スケジューラ（毎分発火）
  types/
    index.ts            # 型定義
  utils/
    fetch.ts            # Fetch・解析ロジック
    db.ts               # DB接続管理
    sync.ts             # DB同期・差分検出
    discord.ts          # Discord通知
    arenas.ts           # 会場フィルタ
  bot/
    index.ts            # Bot起動・Interaction処理
    commands.ts         # Slash Command定義
    ui.ts               # 会場フィルタUI
  cli/
    fetch.ts            # CLI: Fetch結果を確認
    sync.ts             # CLI: FetchしてDBに同期
    status.ts           # CLI: DBステータス
    reset.ts            # CLI: リセット+Fetch+通知
    reset-silent.ts     # CLI: リセットのみ
    force-reset.ts      # CLI: 全テーブルクリア
    notify.ts           # CLI: 通知テスト
    show-ui.ts          # CLI: UI送信
docs/
  db-schema.md          # DBスキーマ設計ドキュメント
  db-schema.sql         # SQLスキーマ
data/
  tixplus.db            # SQLite DB (自動生成)
```

## 技術構成

| 項目 | 技術 |
|---|---|
| 言語 | TypeScript |
| Runtime | Node.js 22 |
| HTTP取得 | 標準fetch |
| DB | SQLite (better-sqlite3) |
| スケジューラ | node-cron |
| Discord通知 | Discord Webhook + Bot (discord.js v14) |
| 実行環境 | Docker Compose / 直接実行 |

## 詳細

- 仕様書: [仕様書.md](仕様書.md)
- DBスキーマ: [docs/db-schema.md](docs/db-schema.md)
