#!/usr/bin/env tsx
import {
  Client,
  GatewayIntentBits,
} from 'discord.js';
import { closeDb } from '../utils/db.js';
import { createArenaFilterUI } from '../bot/ui.js';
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

loadEnv();
const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN ?? '';
const CHANNEL_ID = process.env.DISCORD_CHANNEL_ID ?? '';

/**
 * CLI: 会場フィルタUIをチャンネルに送信する
 */
async function main() {
  if (!BOT_TOKEN) {
    console.error('DISCORD_BOT_TOKEN is not set');
    process.exit(1);
  }
  if (!CHANNEL_ID) {
    console.error('DISCORD_CHANNEL_ID is not set');
    process.exit(1);
  }

  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  client.once('clientReady', async () => {
    console.log(`[UI] Logged in as ${client.user?.tag}`);
    
    try {
      const channel = await client.channels.fetch(CHANNEL_ID);
      if (!channel || !('send' in channel)) {
        console.error('[UI] Channel not found');
        process.exit(1);
      }
      
      const { embed, components } = createArenaFilterUI();
      await channel.send({ embeds: [embed], components });
      console.log('[UI] UI sent to channel');
    } catch (error) {
      console.error('[UI] Failed to send UI:', error);
      process.exit(1);
    }
    
    client.destroy();
    closeDb();
    process.exit(0);
  });

  await client.login(BOT_TOKEN);
}

main().catch(err => {
  console.error('Error:', err);
  closeDb();
  process.exit(1);
});
