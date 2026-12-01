#!/usr/bin/env tsx
import {
  Client,
  GatewayIntentBits,
  MessageFlags,
  EmbedBuilder,
  type Interaction,
  type ChatInputCommandInteraction,
} from 'discord.js';
import { closeDb, resetDbState } from '../utils/db.js';
import { setArenaFilters, getArenaFilters, getArenaOptions } from '../utils/arenas.js';
import { createArenaFilterUI, decodeValue } from './ui.js';
import { registerCommands } from './commands.js';
import { fetchWithResult } from '../utils/fetch.js';
import { syncToDb } from '../utils/sync.js';
import {
  sendNewListingNotification,
  sendSummaryReport,
} from '../utils/discord.js';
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
 * /ticket resale check の処理
 * ワンショットで Fetch → 差分検出 → 通知
 */
async function handleResaleCheck(interaction: ChatInputCommandInteraction): Promise<void> {
  await interaction.deferReply();

  const result = await fetchWithResult();

  if (!result.success) {
    await interaction.editReply(
      `❌ Fetch失敗: ${result.error_message ?? '不明なエラー'}`
    );
    return;
  }

  const syncResult = syncToDb(result);

  const lines: string[] = [
    '🔍 **リセールチェック完了**',
    '',
    `📅 公演: ${result.tour_info.title}`,
    `🎭 公演数: ${result.concert_count}`,
    `📋 条件数: ${result.condition_count}`,
    `🎫 1枚出品: ${result.one_ticket_count}件`,
    '',
  ];

  if (syncResult.is_first_fetch) {
    lines.push('🆕 初回Fetch - 状態を保存しました');
    if (result.one_ticket_count > 0) {
      await sendSummaryReport(result.conditions, '初期状態レポート（初回実行）');
      lines.push('📢 初期状態レポートを送信しました');
    }
  } else {
    lines.push(`新規: ${syncResult.new_listings.length}件 / 変化なし: ${syncResult.unchanged_conditions}件`);

    for (const listing of syncResult.new_listings) {
      await sendNewListingNotification(listing);
    }
    for (const listing of syncResult.post_deadline_listings) {
      await sendNewListingNotification(listing);
    }
    if (syncResult.new_listings.length > 0 || syncResult.post_deadline_listings.length > 0) {
      lines.push('📢 新規出品通知を送信しました');
    }
  }

  await interaction.editReply(lines.join('\n'));
}

/**
 * /ticket resale reset の処理
 * 出品状態をリセット → Fetch → サマリ通知
 */
async function handleResaleReset(interaction: ChatInputCommandInteraction): Promise<void> {
  await interaction.deferReply();

  resetDbState();

  const result = await fetchWithResult();

  if (!result.success) {
    await interaction.editReply(
      `❌ Fetch失敗: ${result.error_message ?? '不明なエラー'}`
    );
    return;
  }

  const syncResult = syncToDb(result);

  const lines: string[] = [
    '🔄 **リセール状態リセット完了**',
    '',
    `📋 条件数: ${syncResult.new_conditions}`,
    `🎫 1枚出品: ${result.one_ticket_count}件`,
    '',
  ];

  if (result.one_ticket_count > 0) {
    await sendSummaryReport(result.conditions, '初期状態レポート（reset実行）');
    lines.push('📢 サマリ通知を送信しました');
  } else {
    lines.push('1枚出品なし - 通知を送信しません');
  }

  await interaction.editReply(lines.join('\n'));
}

/**
 * /ticket resale reset-silent の処理
 * 出品状態をリセット → Fetch → DB同期（通知なし）
 */
async function handleResaleResetSilent(interaction: ChatInputCommandInteraction): Promise<void> {
  await interaction.deferReply();

  resetDbState();

  const result = await fetchWithResult();

  if (!result.success) {
    await interaction.editReply(
      `❌ Fetch失敗: ${result.error_message ?? '不明なエラー'}`
    );
    return;
  }

  const syncResult = syncToDb(result);

  const lines: string[] = [
    '🔄 **リセール状態リセット完了（通知なし）**',
    '',
    `📋 条件数: ${syncResult.new_conditions}`,
    `🎫 1枚出品: ${result.one_ticket_count}件`,
    '',
    '🔕 通知は送信していません',
  ];

  await interaction.editReply(lines.join('\n'));
}

/**
 * /ticket resale help の処理
 */
async function handleResaleHelp(interaction: ChatInputCommandInteraction): Promise<void> {
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('📖 /ticket resale ヘルプ')
    .setDescription('リセール監視コマンド')
    .addFields(
      {
        name: '/ticket resale check',
        value: 'ワンショットでFetch・差分検出・通知を実行。`npm run once` と同等。',
        inline: false,
      },
      {
        name: '/ticket resale reset',
        value: '出品状態をリセットしてFetchし、現在の出品をサマリ通知。`npm run reset` と同等。',
        inline: false,
      },
      {
        name: '/ticket resale reset-silent',
        value: '出品状態をリセットしてFetchする（通知なし）。`npm run reset-silent` と同等。',
        inline: false,
      },
      {
        name: '通知ルール',
        value: '新規出品（false→true）のみ通知。\n12:00以降に新規検出された1枚出品は再通知。\n取り下げ（true→false）は通知しない。',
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
        name: '/ticket arena <サブコマンド>',
        value: '通知対象会場の管理（show-ui / list / reset / help）\n詳細は `/ticket arena help` を参照。',
        inline: false,
      },
      {
        name: '/ticket resale <サブコマンド>',
        value: 'リセール監視の実行（check / reset / reset-silent / help）\n詳細は `/ticket resale help` を参照。',
        inline: false,
      },
      {
        name: '/ticket help',
        value: 'このヘルプを表示。',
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

  if (group === 'resale') {
    switch (subcommand) {
      case 'check':
        await handleResaleCheck(interaction);
        break;
      case 'reset':
        await handleResaleReset(interaction);
        break;
      case 'reset-silent':
        await handleResaleResetSilent(interaction);
        break;
      case 'help':
        await handleResaleHelp(interaction);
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
