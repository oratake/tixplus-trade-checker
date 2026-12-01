#!/usr/bin/env tsx
import cron from 'node-cron';
import { fetchWithResult } from './utils/fetch.js';
import { syncToDb } from './utils/sync.js';
import { closeDb } from './utils/db.js';
import { sendNewListingNotification, sendDailyReport, sendSummaryReport } from './utils/discord.js';

/**
 * 現在の時刻が11:30かどうかを確認する (Asia/Tokyo)
 */
function is1130(): boolean {
  const now = new Date();
  const jst = new Date(now.getTime() + (9 * 60 * 60 * 1000));
  const hour = jst.getUTCHours();
  const minute = jst.getUTCMinutes();
  return hour === 11 && minute === 30;
}

/**
 * 監視実行（scheduler.ts と同一ロジック）
 */
async function runMonitoring(): Promise<void> {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] [TEST] Starting monitoring run...`);

  try {
    const result = await fetchWithResult();

    if (!result.success) {
      console.error(`[${timestamp}] [TEST] Fetch failed: ${result.error_message}`);
      console.error('Will retry at next scheduled time.');
      return;
    }

    console.log(`[${timestamp}] [TEST] Fetch successful`);
    console.log(`  Concerts: ${result.concert_count}`);
    console.log(`  Conditions: ${result.condition_count}`);
    console.log(`  1-ticket available: ${result.one_ticket_count}`);

    const syncResult = syncToDb(result);

    console.log(`[${timestamp}] [TEST] Sync complete`);
    if (syncResult.is_first_fetch) {
      console.log('  First fetch - saving initial state');
    }
    console.log(`  New: ${syncResult.new_conditions}`);
    console.log(`  Updated: ${syncResult.updated_conditions}`);
    console.log(`  Unchanged: ${syncResult.unchanged_conditions}`);

    // 初回実行: 1枚出品があればサマリ通知
    if (syncResult.is_first_fetch && result.one_ticket_count > 0) {
      console.log(`  First fetch with ${result.one_ticket_count} listings - sending summary`);
      await sendSummaryReport(result.conditions, '初期状態レポート（初回実行）');
      return;
    }

    // 差分通知（新規出品のみ）
    if (!syncResult.is_first_fetch) {
      for (const listing of syncResult.new_listings) {
        console.log(`  Sending new listing notification...`);
        await sendNewListingNotification(listing);
      }

      for (const listing of syncResult.post_deadline_listings) {
        console.log(`  Sending post-deadline notification...`);
        await sendNewListingNotification(listing);
      }
    }

    // 11:30の特別処理
    if (is1130()) {
      console.log(`[${timestamp}] 11:30 daily report triggered`);
      await sendDailyReport(result.conditions);
    }

    console.log(`[${timestamp}] [TEST] Monitoring run complete`);
  } catch (error) {
    console.error(`[${timestamp}] [TEST] Error during monitoring:`, error);
    console.error('Will retry at next scheduled time.');
  }
}

/**
 * テスト用スケジューラを起動する（毎分発火）
 */
function startTestScheduler(): void {
  console.log('Starting TEST scheduler...');
  console.log('Schedule: every minute (Asia/Tokyo)');

  const timezone = 'Asia/Tokyo';

  const task = cron.schedule('* * * * *', () => {
    runMonitoring();
  }, {
    timezone,
  });

  console.log('Test scheduler started');
  console.log('  Task: * * * * * (every minute, Asia/Tokyo)');
  console.log('  Press Ctrl+C to stop.');

  const shutdown = () => {
    console.log('\nShutting down...');
    task.stop();
    closeDb();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

/**
 * メイン
 */
async function main() {
  console.log('TixPlus Trade Checker - TEST Scheduler Mode');
  console.log('============================================');
  console.log('  Fires every minute for testing.');
  console.log('  Logic is identical to production scheduler.');
  console.log('============================================\n');

  // 起動時に1回実行
  await runMonitoring();

  // テスト用スケジューラを起動
  startTestScheduler();
}

main().catch(err => {
  console.error('Fatal error:', err);
  closeDb();
  process.exit(1);
});
