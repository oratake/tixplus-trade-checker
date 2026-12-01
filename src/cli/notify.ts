#!/usr/bin/env tsx
import { sendDiscordMessage, setBotClient } from '../utils/discord.js';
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
 * CLI: Discord通知のテスト (Bot経由)
 */
async function main() {
  loadEnv();

  if (!process.env.DISCORD_BOT_TOKEN) {
    console.error('DISCORD_BOT_TOKEN is not set');
    console.error('Please set it in .env file or as environment variable');
    process.exit(1);
  }

  const client = await startBot();
  setBotClient(client);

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

  client.destroy();
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
