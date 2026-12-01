# DBスキーマ設計 (Phase 2)

## 設計方針

Phase 1の調査結果に基づいて設計する。実際のデータ構造:

- `concertList` は `{ "15257_1": {...}, "15257_2": {...} }` の形式
- 各公演エントリには `concert` (公演情報) と `member_precedes` (出品情報) が含まれる
- `member_precedes` は dict または list
- 1枚の判定は `trade_info.serial` のキーに `"1"` が存在するかで判定

## テーブル構成

### 1. tours (公演情報)

| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 内部ID |
| tour_id | INTEGER | UNIQUE NOT NULL | サイトのtour_id (15257) |
| title | TEXT | NOT NULL | 公演タイトル |
| start_date | TEXT | | 公演開始日 (YYYY-MM-DD) |
| end_date | TEXT | | 公演終了日 (YYYY-MM-DD) |
| created_at | TEXT | NOT NULL DEFAULT (datetime('now')) | 作成日時 |
| updated_at | TEXT | NOT NULL DEFAULT (datetime('now')) | 更新日時 |

**役割:** 監視対象の公演情報を1行で保持。

---

### 2. arenas (会場マスタ)

| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 内部ID |
| tour_id | INTEGER | NOT NULL | 親tours.tour_id |
| arena_name | TEXT | NOT NULL | 会場名 |
| place | TEXT | NOT NULL | 会場都道府県 |
| created_at | TEXT | NOT NULL DEFAULT (datetime('now')) | 作成日時 |
| updated_at | TEXT | NOT NULL DEFAULT (datetime('now')) | 更新日時 |
| UNIQUE(tour_id, arena_name) | | | 同一公演内の会場名は一意 |

**役割:** 会場名をマスタ情報として管理。Discord BotのSelect Menuで使用する。

**リセット動作:**
- `reset`: 保持 (マスタ情報)
- `force-reset`: 削除

---

### 3. concerts (公演日・会場情報)

| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 内部ID |
| tour_id | INTEGER | NOT NULL | 親tours.tour_id |
| cid | INTEGER | NOT NULL | サイトのconcert_id (cid) |
| concert_date | TEXT | NOT NULL | 公演日 (YYYY-MM-DD) |
| op_time | TEXT | NOT NULL | 開演時間 (HH:MM:SS) |
| week | TEXT | NOT NULL | 曜日 (月/火/水/木/金/土/日) |
| place | TEXT | NOT NULL | 会場都道府県 |
| arena_name | TEXT | NOT NULL | 会場名 |
| seat_type | TEXT | NOT NULL | 席種 |
| created_at | TEXT | NOT NULL DEFAULT (datetime('now')) | 作成日時 |
| updated_at | TEXT | NOT NULL DEFAULT (datetime('now')) | 更新日時 |
| UNIQUE(tour_id, concert_date, op_time, place, seat_type) | | | 同一公演内の公演日・時間・会場・席種は一意 |

**役割:** 各公演日・会場の情報を保持。

---

### 4. trade_conditions (監視条件・状態)

| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 内部ID |
| concert_id | INTEGER | NOT NULL, FOREIGN KEY → concerts.id | 親concerts.id |
| ticket_type | INTEGER | NOT NULL | チケット種別 (0=紙, 1=電子) |
| has_one_ticket | BOOLEAN | NOT NULL DEFAULT 0 | 1枚の選択肢が存在するか |
| last_updated_at | TEXT | NOT NULL | 最後に状態が更新された日時 |
| created_at | TEXT | NOT NULL DEFAULT (datetime('now')) | 作成日時 |
| updated_at | TEXT | NOT NULL DEFAULT (datetime('now')) | 更新日時 |
| UNIQUE(concert_id, ticket_type) | | | 同一公演・席種内のチケット種別は一意 |

**役割:** 各監視条件の状態を保持。差分検出の核心。

**リセット動作:**
- `reset`: 削除 (状態情報)
- `force-reset`: 削除

---

### 5. arena_filters (通知対象会場フィルタ)

| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 内部ID |
| tour_id | INTEGER | NOT NULL | 親tours.tour_id |
| arena_name | TEXT | NOT NULL | 通知対象の会場名 |
| created_at | TEXT | NOT NULL DEFAULT (datetime('now')) | 作成日時 |
| UNIQUE(tour_id, arena_name) | | | 同一公演内の会場名は一意 |

**役割:** Discord BotのSelect Menuで選択された通知対象会장을管理。

**動作:**
- テーブルが空の場合: 全会場通知
- 行が存在する場合: 指定した会場のみ通知

**リセット動作:**
- `reset`: 保持 (ユーザー設定)
- `force-reset`: 削除

---

### 6. fetch_logs (Fetch履歴)

| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 内部ID |
| tour_id | INTEGER | NOT NULL | 監視対象tour_id |
| fetched_at | TEXT | NOT NULL | Fetch実行日時 (Asia/Tokyo) |
| status | TEXT | NOT NULL | success / failed |
| http_status | INTEGER | | HTTPステータスコード |
| concert_count | INTEGER | | 取得した公演数 |
| condition_count | INTEGER | | 取得した監視条件数 |
| one_ticket_count | INTEGER | | 1枚が選択可能な条件数 |
| error_message | TEXT | | エラーメッセージ (失敗時) |
| created_at | TEXT | NOT NULL DEFAULT (datetime('now')) | 作成日時 |

**役割:** Fetch履歴を記録。障害調査・デバッグ用。

---

### 7. notifications (通知履歴)

| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 内部ID |
| condition_id | INTEGER | NOT NULL, FOREIGN KEY → trade_conditions.id | 対象監視条件 |
| notification_type | TEXT | NOT NULL | new_listing / withdrawal / daily_report / summary |
| notified_at | TEXT | NOT NULL | 通知送信日時 (Asia/Tokyo) |
| success | BOOLEAN | NOT NULL | 送信成功か |
| error_message | TEXT | | エラーメッセージ (失敗時) |
| created_at | TEXT | NOT NULL DEFAULT (datetime('now')) | 作成日時 |

**役割:** Discord通知の履歴を記録。

## リセット動作

| コマンド | arenas | concerts | trade_conditions | arena_filters | fetch_logs | notifications |
|---|---|---|---|---|---|---|
| `reset` | 保持 | 保持 | **削除** | 保持 | **削除** | **削除** |
| `force-reset` | **削除** | **削除** | **削除** | **削除** | **削除** | **削除** |

## 状態比較の方法

1. Fetch実行時、全監視条件の `has_one_ticket` を取得
2. `trade_conditions` テーブルの既存レコードと比較
3. 差分を検出:
   - 新規条件: INSERT
   - 状態変化: UPDATE + 通知
   - 状態不変: 更新しない
4. `fetch_logs` にFetch結果を記録
5. 通知時に `arena_filters` をチェックし、対象外の会場は通知しない

## Fetch履歴の保存方法

- 各Fetch実行時に `fetch_logs` に1行INSERT
- 失敗時も記録 (status='failed')
- 11:30の特別処理時は `notifications` に daily_report として記録

## 初期データ

Phase 1の調査結果から:
- tours: 1行 (tour_id=15257)
- arenas: 10行 (会場名マスタ)
- concerts: 22行
- trade_conditions: 32行 (各公演・席種・チケット種別の組み合わせ)
- arena_filters: 0行 (全会場通知)
- fetch_logs: 0行 (初期状態)
- notifications: 0行 (初期状態)

## 備考

- 時刻はすべて Asia/Tokyo で保存
- `has_one_ticket` の初期値は 0 (false)
- 初回Fetch時は状態保存のみ、通知しない
- 公演終了後の条件は削除しない (履歴管理のため)
- `arena_filters` が空の場合、全会場を通知対象とする
