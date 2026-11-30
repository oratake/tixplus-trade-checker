#!/usr/bin/env tsx
import { fetchWithResult } from './utils/fetch.js';
import { syncToDb } from './utils/sync.js';
import { closeDb } from './utils/db.js';

/**
 * 単発実行: FetchしてDBに同期する
 */
async function runOnce(): Promise<void> {
  console.log(`[${new Date().toISOString()}] Starting fetch...`);
  
  const result = await fetchWithResult();
  
  if (!result.success) {
    console.error(`[${new Date().toISOString()}] Fetch failed: ${result.error_message}`);
    return;
  }

  console.log(`[${new Date().toISOString()}] Fetch successful`);
  console.log(`  Concerts: ${result.concert_count}`);
  console.log(`  Conditions: ${result.condition_count}`);
  console.log(`  1-ticket available: ${result.one_ticket_count}`);

  const syncResult = syncToDb(result);
  
  console.log(`[${new Date().toISOString()}] Sync complete`);
  console.log(`  New: ${syncResult.new_conditions}`);
  console.log(`  Updated: ${syncResult.updated_conditions}`);
  console.log(`  Unchanged: ${syncResult.unchanged_conditions}`);
  
  if (syncResult.new_listings.length > 0) {
    console.log(`  New listings: ${syncResult.new_listings.length}`);
  }
  if (syncResult.withdrawals.length > 0) {
    console.log(`  Withdrawals: ${syncResult.withdrawals.length}`);
  }
}

async function main() {
  console.log('TixPlus Trade Checker');
  console.log('======================');
  
  await runOnce();
  
  closeDb();
  console.log('\nDone.');
}

main().catch(err => {
  console.error('Fatal error:', err);
  closeDb();
  process.exit(1);
});
