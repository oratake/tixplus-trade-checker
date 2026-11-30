-- SQLite DBスキーマ
-- Phase 2: データ構造とDB設計

PRAGMA foreign_keys = ON;

-- 1. tours (公演情報)
CREATE TABLE IF NOT EXISTS tours (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tour_id INTEGER UNIQUE NOT NULL,
    title TEXT NOT NULL,
    start_date TEXT,
    end_date TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. concerts (公演日・会場情報)
CREATE TABLE IF NOT EXISTS concerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tour_id INTEGER NOT NULL,
    cid INTEGER NOT NULL,
    concert_date TEXT NOT NULL,
    op_time TEXT NOT NULL,
    week TEXT NOT NULL,
    place TEXT NOT NULL,
    venue_name TEXT NOT NULL,
    seat_type TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(tour_id, concert_date, op_time, place, seat_type),
    FOREIGN KEY (tour_id) REFERENCES tours(tour_id)
);

-- 3. trade_conditions (監視条件・状態)
CREATE TABLE IF NOT EXISTS trade_conditions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    concert_id INTEGER NOT NULL,
    ticket_type INTEGER NOT NULL,
    has_one_ticket BOOLEAN NOT NULL DEFAULT 0,
    last_updated_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(concert_id, ticket_type),
    FOREIGN KEY (concert_id) REFERENCES concerts(id)
);

-- 4. fetch_logs (Fetch履歴)
CREATE TABLE IF NOT EXISTS fetch_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tour_id INTEGER NOT NULL,
    fetched_at TEXT NOT NULL,
    status TEXT NOT NULL,
    http_status INTEGER,
    concert_count INTEGER,
    condition_count INTEGER,
    one_ticket_count INTEGER,
    error_message TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 5. notifications (通知履歴)
CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    condition_id INTEGER NOT NULL,
    notification_type TEXT NOT NULL,
    notified_at TEXT NOT NULL,
    success BOOLEAN NOT NULL,
    error_message TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (condition_id) REFERENCES trade_conditions(id)
);

-- インデックス
CREATE INDEX IF NOT EXISTS idx_concerts_tour_date ON concerts(tour_id, concert_date);
CREATE INDEX IF NOT EXISTS idx_conditions_concert ON trade_conditions(concert_id);
CREATE INDEX IF NOT EXISTS idx_fetch_logs_tour_time ON fetch_logs(tour_id, fetched_at);
CREATE INDEX IF NOT EXISTS idx_notifications_condition ON notifications(condition_id);
