#!/usr/bin/env tsx
import { fetchWithResult } from '../utils/fetch.js';
import { syncToDb } from '../utils/sync.js';
import { closeDb, resetDbState } from '../utils/db.js';
import { sendSummaryReport } from '../utils/discord.js';

/**
 * CLI: クリーンワンショット実行 (reset)
 * 1. 出品状態をリセット (会場マスタ・フィルタは保持)
 * 2. Fetch
 * 3. 現在の出品を全てサマリ通知
 */
async function main() {
  console.log('Resetting state (trade_conditions, fetch_logs, notifications)...');
  resetDbState();

  console.log('Fetching target page...');
  const result = await fetchWithResult();

  if (!result.success) {
    console.error('Fetch failed:', result.error_message);
    closeDb();
    process.exit(1);
  }

  console.log('Syncing to database...');
  const syncResult = syncToDb(result);

  console.log('\n=== Reset Result ===');
  console.log(`Conditions: ${syncResult.new_conditions}`);
  console.log(`1-ticket available: ${result.one_ticket_count}`);

  if (result.one_ticket_count > 0) {
    console.log('Sending summary notification...');
    await sendSummaryReport(result.conditions, '初期状態レポート（reset実行）');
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
