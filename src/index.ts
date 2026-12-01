#!/usr/bin/env tsx
import { fetchWithResult } from './utils/fetch.js';
import { syncToDb } from './utils/sync.js';
import { closeDb } from './utils/db.js';
import { sendNewListingNotification, sendDailyReport, sendSummaryReport, setBotClient } from './utils/discord.js';
import { startBot } from './bot/index.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadEnv(): void {
  const envPath = path.resolve(__dirname, '../.env');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf-8');
    for (const line of content.split('\n')) {
      if (line.startsWith('#') || !line.includes('=')) continue;
      const [key, ...valueParts] = line.split('=');
      const value = valueParts.join('=').trim();
      if (!process.env[key.trim()]) {
        process.env[key.trim()] = value;
      }
    }
  }
}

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
    console.log(`[${new Date().toISOString()}] 11:30 daily report triggered`);
    await sendDailyReport(result.conditions);
  }
}

async function main() {
  console.log('TixPlus Trade Checker');
  console.log('======================');

  loadEnv();

  // Bot を起動して通知用クライアントを登録
  if (process.env.DISCORD_BOT_TOKEN) {
    try {
      const client = await startBot();
      setBotClient(client);
      console.log('[Once] Bot started for notifications');
    } catch (err) {
      console.error('[Once] Failed to start bot:', err);
    }
  }

  await runOnce();

  closeDb();
  console.log('\nDone.');
}

main().catch(err => {
  console.error('Fatal error:', err);
  closeDb();
  process.exit(1);
});
