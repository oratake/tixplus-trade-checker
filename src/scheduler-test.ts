#!/usr/bin/env tsx
import cron from 'node-cron';
import { runMonitoring } from './scheduler.js';
import { closeDb } from './utils/db.js';

/**
 * テスト用スケジューラ（毎分発火）
 * ロジックは scheduler.ts の runMonitoring() をそのまま使用。
 */
function startTestScheduler(): void {
  console.log('Starting TEST scheduler...');
  console.log('Schedule: every minute (Asia/Tokyo)');
  console.log('Logic: reusing runMonitoring() from scheduler.ts');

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

async function main() {
  console.log('TixPlus Trade Checker - TEST Scheduler Mode');
  console.log('============================================');
  console.log('  Fires every minute for testing.');
  console.log('  Reuses runMonitoring() from scheduler.ts.');
  console.log('============================================\n');

  await runMonitoring();
  startTestScheduler();
}

main().catch(err => {
  console.error('Fatal error:', err);
  closeDb();
  process.exit(1);
});
