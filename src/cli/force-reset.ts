#!/usr/bin/env tsx
import { fetchWithResult } from '../utils/fetch.js';
import { syncToDb } from '../utils/sync.js';
import { closeDb, forceResetDbState } from '../utils/db.js';
import { sendSummaryReport } from '../utils/discord.js';

/**
 * CLI: フォースリセット実行 (force-reset)
 * 1. 全レコードを削除 (会場マスタ・フィルタ含む)
 * 2. Fetch
 * 3. 現在の出品を全てサマリ通知
 */
async function main() {
  console.log('Force resetting all state (all tables)...');
  forceResetDbState();

  console.log('Fetching target page...');
  const result = await fetchWithResult();

  if (!result.success) {
    console.error('Fetch failed:', result.error_message);
    closeDb();
    process.exit(1);
  }

  console.log('Syncing to database...');
  const syncResult = syncToDb(result);

  console.log('\n=== Force Reset Result ===');
  console.log(`Conditions: ${syncResult.new_conditions}`);
  console.log(`1-ticket available: ${result.one_ticket_count}`);

  if (result.one_ticket_count > 0) {
    console.log('Sending summary notification...');
    await sendSummaryReport(result.conditions, '初期状態レポート（force-reset実行）');
  } else {
    console.log('No 1-ticket listings found. No notification sent.');
  }

  closeDb();
  console.log('\nDone.');
}

main().catch(err => {
  console.error('Error:', err);
  closeDb();
  process.exit(1);
});
