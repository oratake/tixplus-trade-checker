import { getDb } from './db.js';
import { upsertArenas } from './arenas.js';
import type { FetchResult, TradeCondition } from '../types/index.js';

export interface SyncResult {
  new_conditions: number;
  updated_conditions: number;
  unchanged_conditions: number;
  new_listings: TradeCondition[];
  withdrawals: TradeCondition[];
  /** 12:00境界をまたいだ際にリセットされた1枚出品（再通知用） */
  post_deadline_listings: TradeCondition[];
  is_first_fetch: boolean;
}

/**
 * JST 日付文字列 (YYYY-MM-DD) を返す
 */
function jstDate(d: Date): string {
  return new Date(d.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * JST 時刻が 12:00 以降か確認する
 */
function isAfter12Jst(d: Date): boolean {
  const jst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return jst.getUTCHours() >= 12;
}

/**
 * 前回 Fetch と今回 Fetch で 12:00 境界をまたいだか確認する
 * 条件: 同日 かつ 前回 < 12:00 かつ 今回 >= 12:00
 */
function crossedDeadline(prevFetchedAt: string | null): boolean {
  if (!prevFetchedAt) return false;
  const prev = new Date(prevFetchedAt.replace(' ', 'T') + 'Z');
  const now = new Date();
  return jstDate(prev) === jstDate(now) && !isAfter12Jst(prev) && isAfter12Jst(now);
}

/**
 * Fetch結果をDBに同期する
 * 初回実行時は状態保存のみ、2回目以降は差分検出を行う
 */
export function syncToDb(result: FetchResult): SyncResult {
  const db = getDb();
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // 初回Fetchかどうかを確認 (fetch_logsが空か)
  const fetchLogCount = db.prepare('SELECT COUNT(*) as count FROM fetch_logs').get() as { count: number };
  const isFirstFetch = fetchLogCount.count === 0;

  // 前回Fetch日時を取得
  const lastFetch = db.prepare(
    'SELECT fetched_at FROM fetch_logs ORDER BY fetched_at DESC LIMIT 1'
  ).get() as { fetched_at: string } | undefined;

  // 12:00境界をまたいだか確認（同日 かつ 前回<12:00 かつ 今回>=12:00）
  const deadlineCrossed = !isFirstFetch && crossedDeadline(lastFetch?.fetched_at ?? null);

  const syncResult: SyncResult = {
    new_conditions: 0,
    updated_conditions: 0,
    unchanged_conditions: 0,
    new_listings: [],
    withdrawals: [],
    post_deadline_listings: [],
    is_first_fetch: isFirstFetch,
  };

  // トランザクション開始
  const transaction = db.transaction(() => {
    // toursテーブルを更新
    upsertTour(db, result.tour_info);

    // arenasテーブルを更新 (会場マスタ)
    upsertArenas(result.conditions);

    // concertsテーブルを更新
    const concertIdMap = upsertConcerts(db, result);

    // 12:00境界をまたいだ場合: has_one_ticket を全件 0 にリセット
    if (deadlineCrossed) {
      db.prepare('UPDATE trade_conditions SET has_one_ticket = 0, last_updated_at = ?').run(now);
      console.log('[Sync] Deadline crossed (12:00) - reset all has_one_ticket to 0');
    }

    // trade_conditionsテーブルを更新
    for (const condition of result.conditions) {
      const concertId = concertIdMap.get(getConcertKey(condition));
      if (!concertId) continue;

      const existing = db.prepare(
        'SELECT id, has_one_ticket FROM trade_conditions WHERE concert_id = ? AND ticket_type = ?'
      ).get(concertId, condition.ticket_type) as { id: number; has_one_ticket: number } | undefined;

      if (!existing) {
        // 新規条件
        db.prepare(
          'INSERT INTO trade_conditions (concert_id, ticket_type, has_one_ticket, last_updated_at) VALUES (?, ?, ?, ?)'
        ).run(concertId, condition.ticket_type, condition.has_one_ticket ? 1 : 0, now);
        syncResult.new_conditions++;

        // 12:00境界をまたいだ場合、新規条件の1枚出品は再通知対象
        if (deadlineCrossed && condition.has_one_ticket) {
          syncResult.post_deadline_listings.push(condition);
        }
      } else {
        // 既存条件
        const prevHasOne = existing.has_one_ticket === 1;
        if (prevHasOne !== condition.has_one_ticket) {
          // 状態変化
          db.prepare(
            'UPDATE trade_conditions SET has_one_ticket = ?, last_updated_at = ?, updated_at = ? WHERE id = ?'
          ).run(condition.has_one_ticket ? 1 : 0, now, now, existing.id);
          syncResult.updated_conditions++;

          // 初回Fetch時は通知しない
          if (!isFirstFetch) {
            if (!prevHasOne && condition.has_one_ticket) {
              syncResult.new_listings.push(condition);
            } else if (prevHasOne && !condition.has_one_ticket) {
              syncResult.withdrawals.push(condition);
            }
          }
        } else {
          syncResult.unchanged_conditions++;
        }
      }
    }

    // fetch_logsに記録
    db.prepare(
      `INSERT INTO fetch_logs (tour_id, fetched_at, status, http_status, concert_count, condition_count, one_ticket_count, error_message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      result.tour_info.tour_id,
      now,
      result.success ? 'success' : 'failed',
      result.http_status,
      result.concert_count,
      result.condition_count,
      result.one_ticket_count,
      result.error_message ?? null
    );
  });

  transaction();

  return syncResult;
}

/**
 * toursテーブルをupsertする
 */
function upsertTour(db: ReturnType<typeof getDb>, tourInfo: FetchResult['tour_info']): void {
  const existing = db.prepare('SELECT id FROM tours WHERE tour_id = ?').get(tourInfo.tour_id);
  if (existing) {
    db.prepare(
      'UPDATE tours SET title = ?, start_date = ?, end_date = ?, updated_at = datetime(\'now\') WHERE tour_id = ?'
    ).run(tourInfo.title, tourInfo.start_date, tourInfo.end_date, tourInfo.tour_id);
  } else {
    db.prepare(
      'INSERT INTO tours (tour_id, title, start_date, end_date) VALUES (?, ?, ?, ?)'
    ).run(tourInfo.tour_id, tourInfo.title, tourInfo.start_date, tourInfo.end_date);
  }
}

/**
 * concertsテーブルをupsertし、concert_idのマップを返す
 */
function upsertConcerts(db: ReturnType<typeof getDb>, result: FetchResult): Map<string, number> {
  const concertIdMap = new Map<string, number>();

  // 重複しないようにユニークなconcert情報を収集
  const uniqueConcerts = new Map<string, TradeCondition>();
  for (const condition of result.conditions) {
    const key = getConcertKey(condition);
    if (!uniqueConcerts.has(key)) {
      uniqueConcerts.set(key, condition);
    }
  }

  for (const [key, condition] of uniqueConcerts) {
    const existing = db.prepare(
      `SELECT id FROM concerts WHERE tour_id = ? AND concert_date = ? AND op_time = ? AND place = ? AND seat_type = ?`
    ).get(
      15257,
      condition.concert_date,
      condition.op_time,
      condition.place,
      condition.seat_type
    ) as { id: number } | undefined;

    if (existing) {
      concertIdMap.set(key, existing.id);
    } else {
      const newConcert = db.prepare(
        `INSERT INTO concerts (tour_id, cid, concert_date, op_time, week, place, arena_name, seat_type)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        15257,
        0, // cidは不明なので0
        condition.concert_date,
        condition.op_time,
        condition.week,
        condition.place,
        condition.venue_name,
        condition.seat_type
      );
      concertIdMap.set(key, newConcert.lastInsertRowid as number);
    }
  }

  return concertIdMap;
}

/**
 * 公演のユニークキーを生成する
 */
function getConcertKey(condition: TradeCondition): string {
  return `${condition.concert_date}_${condition.op_time}_${condition.place}_${condition.seat_type}`;
}
