#!/usr/bin/env tsx
import cron from 'node-cron';
import { fetchWithResult } from './utils/fetch.js';
import { syncToDb } from './utils/sync.js';
import { closeDb } from './utils/db.js';
import { sendNewListingNotification, sendDailyReport, sendSummaryReport } from './utils/discord.js';
import { startBot } from './bot/index.js';
import { setBotClient } from './utils/discord.js';

/**
 * 現在の時刻が11:30かどうかを確認する (Asia/Tokyo)
 */
function is1130(): boolean {
  const now = new Date();
  // Asia/Tokyo (UTC+9) の時刻を取得
  const jst = new Date(now.getTime() + (9 * 60 * 60 * 1000));
  const hour = jst.getUTCHours();
  const minute = jst.getUTCMinutes();
  return hour === 11 && minute === 30;
}

/**
 * 監視実行
 */
export async function runMonitoring(): Promise<void> {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] Starting monitoring run...`);
  
  try {
    const result = await fetchWithResult();
    
    if (!result.success) {
      console.error(`[${timestamp}] Fetch failed: ${result.error_message}`);
      console.error('Will retry at next scheduled time.');
      return;
    }

    console.log(`[${timestamp}] Fetch successful`);
    console.log(`  Concerts: ${result.concert_count}`);
    console.log(`  Conditions: ${result.condition_count}`);
    console.log(`  1-ticket available: ${result.one_ticket_count}`);

    const syncResult = syncToDb(result);
    
    console.log(`[${timestamp}] Sync complete`);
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

      // 12:00以降に新規検出された1枚出品は再通知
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
    
    console.log(`[${timestamp}] Monitoring run complete`);
  } catch (error) {
    console.error(`[${timestamp}] Error during monitoring:`, error);
    console.error('Will retry at next scheduled time.');
  }
}

/**
 * スケジューラを起動する
 */
function startScheduler(): void {
  console.log('Starting scheduler...');
  console.log('Schedule: 06:00-23:00 hourly + 11:30 (Asia/Tokyo)');
  
  // タイムゾーンをAsia/Tokyoに設定
  const timezone = 'Asia/Tokyo';
  
  // 06:00, 07:00, 08:00, ..., 23:00 (毎時0分)
  const hourlyTask = cron.schedule('0 6-23 * * *', () => {
    runMonitoring();
  }, {
    timezone,
  });
  
  // 11:30 (特別処理)
  const halfHourTask = cron.schedule('30 11 * * *', () => {
    runMonitoring();
  }, {
    timezone,
  });
  
  console.log('Scheduler started');
  console.log('  Hourly task: 0 6-23 * * * (Asia/Tokyo)');
  console.log('  11:30 task: 30 11 * * * (Asia/Tokyo)');
  
  // 正常終了時にスケジューラを停止
  const shutdown = () => {
    console.log('\nShutting down...');
    hourlyTask.stop();
    halfHourTask.stop();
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
  console.log('TixPlus Trade Checker - Scheduler Mode');
  console.log('======================================');

  // Bot を起動 (DISCORD_BOT_TOKEN が設定されている場合)
  if (process.env.DISCORD_BOT_TOKEN) {
    try {
      const client = await startBot();
      setBotClient(client);
      console.log('[Scheduler] Bot started');
    } catch (err) {
      console.error('[Scheduler] Failed to start bot:', err);
    }
  } else {
    console.log('[Scheduler] DISCORD_BOT_TOKEN not set - bot disabled');
  }

  // 起動時に1回実行
  await runMonitoring();

  // スケジューラを起動
  startScheduler();
}

main().catch(err => {
  console.error('Fatal error:', err);
  closeDb();
  process.exit(1);
});
