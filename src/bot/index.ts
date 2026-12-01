#!/usr/bin/env tsx
import {
  Client,
  GatewayIntentBits,
  MessageFlags,
  type Interaction,
} from 'discord.js';
import { closeDb } from '../utils/db.js';
import { setArenaFilters, getArenaFilters, getArenaOptions } from '../utils/arenas.js';
import { createArenaFilterUI, decodeValue } from './ui.js';
import { EmbedBuilder } from 'discord.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * .envファイルを読み込む
 */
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
    console.log('[Bot] Loaded .env file');
  }
}

loadEnv();
const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN ?? '';
const CHANNEL_ID = process.env.DISCORD_CHANNEL_ID ?? '';

// 暫定的な選択状態 (メモリ保持)
let pendingSelection: string[] = [];

/**
 * Botクライアントを初期化して起動する
 */
export async function startBot(): Promise<Client> {
  if (!BOT_TOKEN) {
    console.error('[Bot] DISCORD_BOT_TOKEN is not set');
    console.error('[Bot] Please set it in .env file');
    process.exit(1);
  }

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
  });

  client.once('clientReady', () => {
    console.log(`[Bot] Logged in as ${client.user?.tag}`);
    console.log(`[Bot] CHANNEL_ID: ${CHANNEL_ID || '(not set)'}`);
    
    // 起動時にチャンネルへUIを送信
    if (CHANNEL_ID) {
      console.log('[Bot] Fetching channel...');
      client.channels.fetch(CHANNEL_ID).then(channel => {
        if (channel && 'send' in channel) {
          const { embed, components } = createArenaFilterUI();
          channel.send({ embeds: [embed], components }).then(() => {
            console.log(`[Bot] UI sent to channel ${CHANNEL_ID}`);
          }).catch(err => {
            console.error('[Bot] Failed to send UI:', err);
          });
        } else {
          console.error('[Bot] Channel not found or cannot send');
        }
      }).catch(err => {
        console.error('[Bot] Failed to fetch channel:', err);
      });
    } else {
      console.warn('[Bot] CHANNEL_ID not set, skipping UI send');
    }
  });

  // Interaction (Select Menu / Button) の処理
  client.on('interactionCreate', async (interaction: Interaction) => {
    try {
      // Select Menu: 会場選択
      if (interaction.isStringSelectMenu() && interaction.customId === 'arena_select') {
        const selected = interaction.values.map(v => decodeValue(v));
        pendingSelection = selected;
        console.log(`[Bot] Arena selected: ${selected}`);
        
        await interaction.update({
          content: `選択された会場: ${selected.length > 0 ? selected.join(', ') : '(なし)'}\n\n「適用」ボタンで確定してください。`,
          embeds: [],
          components: [],
        });
        return;
      }

      // Button: 適用
      if (interaction.isButton() && interaction.customId === 'arena_apply') {
        setArenaFilters(pendingSelection);
        pendingSelection = [];
        
        const { embed, components } = createArenaFilterUI();
        await interaction.update({
          embeds: [embed],
          components,
          content: '✅ 設定を適用しました',
        });
        return;
      }

      // Button: リセット (全会場)
      if (interaction.isButton() && interaction.customId === 'arena_reset') {
        setArenaFilters([]);
        
        const { embed, components } = createArenaFilterUI();
        await interaction.update({
          embeds: [embed],
          components,
          content: '✅ 全会場通知にリセットしました',
        });
        return;
      }

      // Button: 一覧表示
      if (interaction.isButton() && interaction.customId === 'arena_list') {
        const filters = getArenaFilters();
        const allArenas = getArenaOptions();
        
        const listMessage = filters.length === 0
          ? '全会場通知'
          : filters.map(f => `✅ ${f}`).join('\n');
        
        const embed = new EmbedBuilder()
          .setColor(0x57f287)
          .setTitle('📋 通知対象会場の一覧')
          .setDescription(
            `**現在の設定:** ${filters.length === 0 ? '全会場' : `${filters.length}会場`}\n\n${listMessage}\n\n**全会場 (${allArenas.length}件):**\n${allArenas.map(a => a.enabled ? `✅ ${a.name}` : `   ${a.name}`).join('\n')}`
          );
        
        await interaction.update({ embeds: [embed], components: [] });
        return;
      }
    } catch (error) {
      console.error('[Bot] Interaction error:', error);
      if (interaction.isButton() || interaction.isStringSelectMenu()) {
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp({ content: '⚠️ エラーが発生しました', flags: MessageFlags.Ephemeral }).catch(() => {});
        } else {
          await interaction.reply({ content: '⚠️ エラーが発生しました', flags: MessageFlags.Ephemeral }).catch(() => {});
        }
      }
    }
  });

  await client.login(BOT_TOKEN);
  return client;
}

// 直接実行時
if (process.argv[1] && process.argv[1].includes('bot/index')) {
  startBot().catch(err => {
    console.error('[Bot] Fatal error:', err);
    closeDb();
    process.exit(1);
  });
}
