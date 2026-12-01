import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.join(__dirname, '../../data/tixplus.db');

let db: Database.Database | null = null;

/**
 * DB接続を取得する
 */
export function getDb(): Database.Database {
  if (!db) {
    // dataディレクトリを作成
    const dataDir = path.dirname(DB_PATH);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initializeSchema(db);
  }
  return db;
}

/**
 * スキーマを初期化する
 */
function initializeSchema(database: Database.Database): void {
  const schemaPath = path.join(__dirname, '../../docs/db-schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf-8');
  database.exec(schema);
}

/**
 * DBをクローズする
 */
export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}

/**
 * DBの状態をリセットする (trade_conditions と notifications をクリア)
 * クリーンワンショット実行用
 */
export function resetDbState(): void {
  const database = getDb();
  database.exec('DELETE FROM notifications');
  database.exec('DELETE FROM trade_conditions');
  database.exec('DELETE FROM fetch_logs');
  console.log('[DB] State reset (trade_conditions, fetch_logs, notifications cleared)');
}
