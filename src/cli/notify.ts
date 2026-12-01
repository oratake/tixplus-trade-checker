#!/usr/bin/env tsx
import { sendDiscordMessage } from '../utils/discord.js';

/**
 * CLI: Discord通知のテスト
 */
async function main() {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  
  if (!webhookUrl) {
    console.error('DISCORD_WEBHOOK_URL environment variable is not set');
    console.error('Please set it in .env file or as environment variable');
    process.exit(1);
  }

  console.log('Sending test message to Discord...');
  
  const now = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });
  const success = await sendDiscordMessage(
    `🔔 **テスト通知**\n\nこれはTixPlus Trade Checkerからのテスト通知です。\n🕐 ${now}`
  );
  
  if (success) {
    console.log('Test message sent successfully');
  } else {
    console.error('Failed to send test message');
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
