#!/usr/bin/env tsx
import { fetchWithResult } from './utils/fetch.js';
import { syncToDb } from './utils/sync.js';
import { closeDb } from './utils/db.js';
import { sendNewListingNotification, sendWithdrawalNotification, sendDailyReport } from './utils/discord.js';

/**
 * 現在の時刻が11:30かどうかを確認する (Asia/Tokyo)
 */
function is1130(): boolean {
  const now = new Date();
  const jst = new Date(now.getTime() + (32 * 60 * 60 * 1000)); // UTC+9
  const hour = jst.getUTCHours();
  const minute = jst.getUTCMinutes();
  return hour === 11 && minute === 30;
}

/**
 * 単発実行: FetchしてDBに同期し、必要に応じて通知する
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
  if (syncResult.is_first_fetch) {
    console.log('  First fetch - saving initial state (no notifications)');
  }
  console.log(`  New: ${syncResult.new_conditions}`);
  console.log(`  Updated: ${syncResult.updated_conditions}`);
  console.log(`  Unchanged: ${syncResult.unchanged_conditions}`);
  
  // 差分通知
  if (!syncResult.is_first_fetch) {
    for (const listing of syncResult.new_listings) {
      console.log(`  Sending new listing notification...`);
      await sendNewListingNotification(listing);
    }
    
    for (const withdrawal of syncResult.withdrawals) {
      console.log(`  Sending withdrawal notification...`);
      await sendWithdrawalNotification(withdrawal);
    }
  }
  
  // 11:30の特別処理
  if (is1130()) {
    console.log(`[${new Date().toISOString()}] 11:30 daily report triggered`);
    await sendDailyReport(result.conditions);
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
