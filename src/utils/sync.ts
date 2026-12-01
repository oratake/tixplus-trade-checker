import { getDb } from './db.js';
import { upsertArenas } from './arenas.js';
import type { FetchResult, TradeCondition } from '../types/index.js';

export interface SyncResult {
  new_conditions: number;
  updated_conditions: number;
  unchanged_conditions: number;
  new_listings: TradeCondition[];
  withdrawals: TradeCondition[];
  /** 12:00以降に検出された1枚出品（再通知用） */
  post_deadline_listings: TradeCondition[];
  is_first_fetch: boolean;
}

/**
 * 現在のJST時刻が12:00以降かどうかを確認する
 */
function isPostDeadline(): boolean {
  const now = new Date();
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return jst.getUTCHours() >= 12;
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

        // 12:00以降に新規検出された1枚出品は再通知対象
        if (!isFirstFetch && condition.has_one_ticket && isPostDeadline()) {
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
