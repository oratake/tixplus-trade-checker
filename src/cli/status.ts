#!/usr/bin/env tsx
import { getDb, closeDb } from '../utils/db.js';

function main() {
  const db = getDb();

  console.log('=== Database Status ===\n');

  // Tours
  const tours = db.prepare('SELECT * FROM tours').all() as Array<{
    tour_id: number;
    title: string;
    start_date: string;
    end_date: string;
  }>;
  console.log(`Tours: ${tours.length}`);
  for (const tour of tours) {
    console.log(`  ${tour.tour_id}: ${tour.title} (${tour.start_date} ~ ${tour.end_date})`);
  }

  // Concerts
  const concertCount = db.prepare('SELECT COUNT(*) as count FROM concerts').get() as { count: number };
  console.log(`\nConcerts: ${concertCount.count}`);

  // Trade conditions
  const conditionCount = db.prepare('SELECT COUNT(*) as count FROM trade_conditions').get() as { count: number };
  const oneTicketCount = db.prepare('SELECT COUNT(*) as count FROM trade_conditions WHERE has_one_ticket = 1').get() as { count: number };
  console.log(`\nTrade Conditions: ${conditionCount.count}`);
  console.log(`  With 1-ticket: ${oneTicketCount.count}`);
  console.log(`  Without 1-ticket: ${conditionCount.count - oneTicketCount.count}`);

  // Fetch logs
  const fetchLogs = db.prepare('SELECT * FROM fetch_logs ORDER BY fetched_at DESC LIMIT 5').all() as Array<{
    fetched_at: string;
    status: string;
    concert_count: number;
    condition_count: number;
    one_ticket_count: number;
  }>;
  console.log(`\nRecent Fetch Logs: ${fetchLogs.length}`);
  for (const log of fetchLogs) {
    console.log(`  ${log.fetched_at}: ${log.status} (concerts: ${log.concert_count}, conditions: ${log.condition_count}, 1-ticket: ${log.one_ticket_count})`);
  }

  // Notifications
  const notificationCount = db.prepare('SELECT COUNT(*) as count FROM notifications').get() as { count: number };
  console.log(`\nNotifications: ${notificationCount.count}`);

  closeDb();
}

main();
