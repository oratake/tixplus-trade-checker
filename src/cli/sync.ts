#!/usr/bin/env tsx
import { fetchWithResult } from '../utils/fetch.js';
import { syncToDb } from '../utils/sync.js';
import { closeDb } from '../utils/db.js';

async function main() {
  console.log('Fetching target page...');
  const result = await fetchWithResult();

  if (!result.success) {
    console.error('Fetch failed:', result.error_message);
    closeDb();
    process.exit(1);
  }

  console.log('Syncing to database...');
  const syncResult = syncToDb(result);

  console.log('\n=== Sync Result ===');
  if (syncResult.is_first_fetch) {
    console.log('First fetch - saving initial state (no notifications)');
  }
  console.log(`New conditions: ${syncResult.new_conditions}`);
  console.log(`Updated conditions: ${syncResult.updated_conditions}`);
  console.log(`Unchanged conditions: ${syncResult.unchanged_conditions}`);

  if (syncResult.new_listings.length > 0) {
    console.log('\n=== New Listings ===');
    for (const cond of syncResult.new_listings) {
      console.log(
        `${cond.concert_date} ${cond.op_time.slice(0, 5)} | ${cond.place} ${cond.venue_name} | ${cond.seat_type} | ${cond.ticket_type_label}`
      );
    }
  }

  if (syncResult.withdrawals.length > 0) {
    console.log('\n=== Withdrawals ===');
    for (const cond of syncResult.withdrawals) {
      console.log(
        `${cond.concert_date} ${cond.op_time.slice(0, 5)} | ${cond.place} ${cond.venue_name} | ${cond.seat_type} | ${cond.ticket_type_label}`
      );
    }
  }

  closeDb();
  console.log('\nSync complete.');
}

main().catch(err => {
  console.error('Error:', err);
  closeDb();
  process.exit(1);
});
