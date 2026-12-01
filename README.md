# チケプラTrade リセール監視・Discord通知アプリ

チケプラTradeの特定公演ページを定期的に監視し、条件に合致するリセールチケットの出品状況を確認して、変化があった場合にDiscordへ通知するアプリ。

## 監視対象

- https://trade.tixplus.jp/artists/tour/15257
- ミュージカル『刀剣乱舞』 〜真剣乱舞祭2026〜

## 機能

- 1時間ごとにページをFetch (06:00〜24:00, Asia/Tokyo)
- 「1枚」の選択肢が存在するかどうかを監視
- 新規出品・出品取り下げを検出
- 11:30に当日の状況報告をDiscordへ送信

## セットアップ

```bash
# 依存関係をインストール
npm install

# 環境変数を設定
export DISCORD_WEBHOOK_URL="https://discord.com/api/webhooks/..."
```

## 使い方

### 本番運用

```bash
# ワンショット実行 (Fetch → 差分通知)
npm run once

# クリーンワンショット実行 (状態を消去 → Fetch → 全出品をサマリ通知)
npm run reset

# 通知テスト (Discordにテストメッセージを送信)
npm run test-notify

# ステータス確認 (DBの状態を表示)
npm run status

# 常駐実行 (node-cronで定期監視)
npm run scheduler
```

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
  index.ts          # メインエントリポイント
  types/
    index.ts        # 型定義
  utils/
    fetch.ts        # Fetch・解析ロジック
    db.ts           # DB接続管理
    sync.ts         # DB同期・差分検出
  cli/
    fetch.ts        # CLI: Fetch結果を確認
    sync.ts         # CLI: FetchしてDBに同期
    status.ts       # CLI: DBステータスを確認
docs/
  db-schema.md      # DBスキーマ設計ドキュメント
  db-schema.sql     # SQLスキーマ
data/
  tixplus.db        # SQLite DB (自動生成)
```

## DBスキーマ

- **tours**: 公演情報
- **concerts**: 公演日・会場情報
- **trade_conditions**: 監視条件・状態 (has_one_ticket)
- **fetch_logs**: Fetch履歴
- **notifications**: 通知履歴

詳細は [docs/db-schema.md](docs/db-schema.md) を参照。

## 技術構成

| 項目 | 技術 |
|---|---|
| 言語 | TypeScript |
| Runtime | Node.js |
| HTTP取得 | 標準fetch |
| DB | SQLite (better-sqlite3) |
| スケジューラ | node-cron (Phase 6) |
| Discord通知 | Discord Webhook (Phase 5) |

## 開発Phase

- [x] Phase 1: Webページ調査
- [x] Phase 2: DBスキーマ設計
- [x] Phase 3: 取得・解析処理実装
- [ ] Phase 4: 差分検出・DB保存 (実装済み、テスト中)
- [ ] Phase 5: Discord通知
- [ ] Phase 6: 定期実行・Docker化
