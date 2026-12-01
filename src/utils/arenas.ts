import { getDb } from './db.js';
import type { TradeCondition } from '../types/index.js';

/**
 * 会場マスタをupsertする
 */
export function upsertArenas(conditions: TradeCondition[]): void {
  const db = getDb();
  const seen = new Set<string>();

  for (const condition of conditions) {
    if (seen.has(condition.venue_name)) continue;
    seen.add(condition.venue_name);

    const existing = db.prepare(
      'SELECT id FROM arenas WHERE tour_id = ? AND arena_name = ?'
    ).get(15257, condition.venue_name);

    if (!existing) {
      db.prepare(
        'INSERT INTO arenas (tour_id, arena_name, place) VALUES (?, ?, ?)'
      ).run(15257, condition.venue_name, condition.place);
    }
  }
}

/**
 * 会場リストを取得する
 */
export function getArenaList(): string[] {
  const db = getDb();
  const rows = db.prepare(
    'SELECT arena_name FROM arenas WHERE tour_id = ? ORDER BY arena_name'
  ).all(15257) as Array<{ arena_name: string }>;
  return rows.map(r => r.arena_name);
}

/**
 * 通知対象会場フィルタを取得する
 * 空配列 = 全会場通知
 */
export function getArenaFilters(): string[] {
  const db = getDb();
  const rows = db.prepare(
    'SELECT arena_name FROM arena_filters WHERE tour_id = ? ORDER BY arena_name'
  ).all(15257) as Array<{ arena_name: string }>;
  return rows.map(r => r.arena_name);
}

/**
 * 通知対象会場フィルタを設定する (全置換)
 */
export function setArenaFilters(arenaNames: string[]): void {
  const db = getDb();
  const transaction = db.transaction(() => {
    db.prepare('DELETE FROM arena_filters WHERE tour_id = ?').run(15257);
    for (const name of arenaNames) {
      db.prepare(
        'INSERT OR IGNORE INTO arena_filters (tour_id, arena_name) VALUES (?, ?)'
      ).run(15257, name);
    }
  });
  transaction();
}

/**
 * 会場が通知対象かどうかを確認する
 */
export function isArenaEnabled(arenaName: string): boolean {
  const filters = getArenaFilters();
  if (filters.length === 0) return true; // 全会場通知
  return filters.includes(arenaName);
}

/**
 * 会場リストとフィルタ状態を返す (Select Menu用)
 */
export function getArenaOptions(): Array<{ name: string; enabled: boolean }> {
  const allArenas = getArenaList();
  const filters = getArenaFilters();
  const isAll = filters.length === 0;
  
  return allArenas.map(name => ({
    name,
    enabled: isAll ? true : filters.includes(name),
  }));
}
