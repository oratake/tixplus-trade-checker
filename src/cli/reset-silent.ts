#!/usr/bin/env tsx
import { fetchWithResult } from '../utils/fetch.js';
import { syncToDb } from '../utils/sync.js';
import { closeDb, resetDbState } from '../utils/db.js';

/**
 * CLI: 通知なしで出品状態をリセット (reset-silent)
 * 1. 出品状態をリセット (会場マスタ・フィルタは保持)
 * 2. Fetch
 * 3. DBに同期（通知なし）
 */
async function main() {
  console.log('Resetting state silently (trade_conditions, fetch_logs, notifications)...');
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

  console.log('\n=== Reset (Silent) Result ===');
  console.log(`Conditions: ${syncResult.new_conditions}`);
  console.log(`1-ticket available: ${result.one_ticket_count}`);
  console.log('No notification sent.');

  closeDb();
  console.log('\nDone.');
}

main().catch(err => {
  console.error('Error:', err);
  closeDb();
  process.exit(1);
});
