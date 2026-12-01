#!/usr/bin/env tsx
import { closeDb, resetDbState } from '../utils/db.js';

/**
 * CLI: DBの状態のみリセット（Fetchなし・通知なし）
 * 動作確認用。trade_conditions / fetch_logs / notifications をクリアする。
 */
function main() {
  console.log('Resetting state silently (trade_conditions, fetch_logs, notifications)...');
  resetDbState();

  console.log('Done. No fetch, no notification.');
  closeDb();
}

main();
