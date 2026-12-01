#!/usr/bin/env tsx
import {
  Client,
  GatewayIntentBits,
  MessageFlags,
  EmbedBuilder,
  type Interaction,
  type ChatInputCommandInteraction,
} from 'discord.js';
import { closeDb } from '../utils/db.js';
import { setArenaFilters, getArenaFilters, getArenaOptions } from '../utils/arenas.js';
import { createArenaFilterUI, decodeValue } from './ui.js';
import { registerCommands } from './commands.js';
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

/**
 * /ticket arena show-ui の処理
 */
async function handleShowUi(interaction: ChatInputCommandInteraction): Promise<void> {
  const { embed, components } = createArenaFilterUI();
  await interaction.reply({ embeds: [embed], components });
}

/**
 * /ticket arena list の処理
 */
async function handleList(interaction: ChatInputCommandInteraction): Promise<void> {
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
  
  await interaction.reply({ embeds: [embed] });
}

/**
 * /ticket arena reset の処理
 */
async function handleReset(interaction: ChatInputCommandInteraction): Promise<void> {
  setArenaFilters([]);
  
  const { embed, components } = createArenaFilterUI();
  await interaction.reply({
    embeds: [embed],
    components,
    content: '✅ 全会場通知にリセットしました',
  });
}

/**
 * /ticket arena help の処理
 */
async function handleHelp(interaction: ChatInputCommandInteraction): Promise<void> {
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('📖 /ticket arena ヘルプ')
    .setDescription('通知対象会場の管理コマンド')
    .addFields(
      {
        name: '/ticket arena show-ui',
        value: '会場フィルタUI (Select Menu + Buttons) を表示',
        inline: false,
      },
      {
        name: '/ticket arena list',
        value: '現在の通知対象会場の一覧を表示',
        inline: false,
      },
      {
        name: '/ticket arena reset',
        value: '全会場通知にリセット',
        inline: false,
      },
      {
        name: 'UIの操作',
        value: 'Select Menuで会場を選択 → 「適用」ボタンで確定\n「リセット」で全会場\n「一覧表示」で現在の設定',
        inline: false,
      }
    );
  
  await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}

/**
 * /ticket help の処理
 */
async function handleTicketHelp(interaction: ChatInputCommandInteraction): Promise<void> {
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('📖 /ticket コマンドヘルプ')
    .setDescription('チケット監視アプリのコマンド一覧')
    .addFields(
      {
        name: '/ticket arena show-ui',
        value: '会場フィルタUI (Select Menu) を表示。Select Menuで会場を選択すると即座に適用されます。',
        inline: false,
      },
      {
        name: '/ticket arena list',
        value: '現在の通知対象会場の一覧を表示。',
        inline: false,
      },
      {
        name: '/ticket arena reset',
        value: '全会場通知にリセット。',
        inline: false,
      },
      {
        name: '/ticket arena help',
        value: 'arenaコマンドのヘルプを表示。',
        inline: false,
      },
      {
        name: '会場フィルタの仕組み',
        value: 'Select Menuで会場を選択 → 即座にDBへ保存 → UIが閉じる。\n空選択 = 全会場通知。\n通知は選択された会場のみ対象になります。',
        inline: false,
      }
    );

  await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}

/**
 * Slash Command の処理
 */
async function handleSlashCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  if (interaction.commandName !== 'ticket') return;

  const group = interaction.options.getSubcommandGroup(false);
  const subcommand = interaction.options.getSubcommand(true);

  if (group === 'arena') {
    switch (subcommand) {
      case 'show-ui':
        await handleShowUi(interaction);
        break;
      case 'list':
        await handleList(interaction);
        break;
      case 'reset':
        await handleReset(interaction);
        break;
      case 'help':
        await handleHelp(interaction);
        break;
    }
    return;
  }

  if (subcommand === 'help') {
    await handleTicketHelp(interaction);
    return;
  }
}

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

  client.once('clientReady', async () => {
    console.log(`[Bot] Logged in as ${client.user?.tag}`);
    
    // Slash Command を登録
    if (client.application?.id) {
      // ギルド固有で登録 (即時反映)
      const guilds = await client.guilds.fetch();
      for (const [guildId] of guilds) {
        await registerCommands(
          { applicationId: client.application.id },
          BOT_TOKEN,
          guildId
        );
      }
    }
    
    console.log('[Bot] Bot started');
    console.log('[Bot] Commands: /ticket arena show-ui | list | reset | help');
  });

  // Interaction の処理
  client.on('interactionCreate', async (interaction: Interaction) => {
    try {
      // Slash Command
      if (interaction.isChatInputCommand()) {
        await handleSlashCommand(interaction);
        return;
      }

      // Select Menu: 会場選択 → 即座にフィルタを適用 → UIを閉じる
      if (interaction.isStringSelectMenu() && interaction.customId === 'arena_select') {
        const selected = interaction.values.map(v => decodeValue(v));
        console.log(`[Bot] Arena selected: ${selected}`);

        setArenaFilters(selected);

        await interaction.update({
          embeds: [],
          components: [],
          content: selected.length > 0
            ? `✅ 対象会場を適用しました!\n\n適用された会場: ${selected.join(', ')}`
            : '✅ 全会場通知にリセットしました',
        });
        return;
      }

      // Button: 適用 (Select Menu と同じ処理)
      if (interaction.isButton() && interaction.customId === 'arena_apply') {
        const { embed, components } = createArenaFilterUI();
        await interaction.update({
          embeds: [embed],
          components,
          content: 'Select Menuで会場を選択すると自動適用されます。',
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
      if (interaction.isButton() || interaction.isStringSelectMenu() || interaction.isChatInputCommand()) {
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
