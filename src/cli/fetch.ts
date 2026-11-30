#!/usr/bin/env tsx
import { fetchWithResult } from '../utils/fetch.js';

async function main() {
  console.log('Fetching target page...');
  const result = await fetchWithResult();

  if (!result.success) {
    console.error('Fetch failed:', result.error_message);
    process.exit(1);
  }

  console.log('\n=== Fetch Result ===');
  console.log(`Tour: ${result.tour_info.title}`);
  console.log(`Period: ${result.tour_info.start_date} ~ ${result.tour_info.end_date}`);
  console.log(`Concerts: ${result.concert_count}`);
  console.log(`Conditions: ${result.condition_count}`);
  console.log(`1-ticket available: ${result.one_ticket_count}`);

  console.log('\n=== Conditions with 1-ticket ===');
  const oneTicketConditions = result.conditions.filter(c => c.has_one_ticket);
  for (const cond of oneTicketConditions) {
    console.log(
      `${cond.concert_date} ${cond.op_time.slice(0, 5)} ${cond.week} | ${cond.place} ${cond.venue_name} | ${cond.seat_type} | ${cond.ticket_type_label}`
    );
  }

  console.log('\n=== Conditions without 1-ticket ===');
  const noOneTicketConditions = result.conditions.filter(c => !c.has_one_ticket);
  for (const cond of noOneTicketConditions) {
    console.log(
      `${cond.concert_date} ${cond.op_time.slice(0, 5)} ${cond.week} | ${cond.place} ${cond.venue_name} | ${cond.seat_type} | ${cond.ticket_type_label}`
    );
  }
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
