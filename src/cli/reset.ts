#!/usr/bin/env tsx
import { fetchWithResult } from '../utils/fetch.js';
import { syncToDb } from '../utils/sync.js';
import { closeDb, resetDbState } from '../utils/db.js';
import { sendSummaryReport, setBotClient } from '../utils/discord.js';
import { startBot } from '../bot/index.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadEnv(): void {
  const envPath = path.resolve(__dirname, '../../.env');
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
 * CLI: クリーンワンショット実行 (reset)
 * 1. 出品状態をリセット (会場マスタ・フィルタは保持)
 * 2. Fetch
 * 3. 現在の出品を全てサマリ通知
 */
async function main() {
  loadEnv();

  if (process.env.DISCORD_BOT_TOKEN) {
    try {
      const client = await startBot();
      setBotClient(client);
    } catch (err) {
      console.error('Failed to start bot:', err);
    }
  }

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
