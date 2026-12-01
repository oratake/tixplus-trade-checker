#!/usr/bin/env tsx
import {
  Client,
  GatewayIntentBits,
  ActionRowBuilder,
  SelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  type Interaction,
} from 'discord.js';
import { closeDb } from '../utils/db.js';
import { getArenaOptions, setArenaFilters, getArenaFilters } from '../utils/arenas.js';

const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN ?? '';
const CHANNEL_ID = process.env.DISCORD_CHANNEL_ID ?? '';

// 暫定的な選択状態 (メモリ保持)
let pendingSelection: string[] = [];

/**
 * 会場Select Menuを生成する
 */
function createArenaSelectMenu(): SelectMenuBuilder {
  const options = getArenaOptions();
  
  return new SelectMenuBuilder()
    .setCustomId('arena_select')
    .setPlaceholder('通知対象会場を選択してください (複数選択可)')
    .setMinValues(0)
    .setMaxValues(25)
    .addOptions(
      options.map(opt => ({
        label: opt.enabled ? `✅ ${opt.name}` : opt.name,
        value: opt.name,
        description: opt.enabled ? '通知対象' : '通知対象外',
        default: opt.enabled,
      }))
    );
}

/**
 * 会場フィルタ制御のUIを生成する
 */
function createArenaFilterUI(): { embed: EmbedBuilder; components: any[] } {
  const filters = getArenaFilters();
  const isAll = filters.length === 0;
  
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('🎚️ 通知対象会場の設定')
    .setDescription(
      isAll
        ? '現在の設定: **全会場通知**\n\nSelect Menuで会場を選択し「適用」ボタンを押すと、選択した会場のみ通知対象になります。'
        : `現在の設定: **${filters.length}会場のみ通知**\n\n${filters.map(f => `✅ ${f}`).join('\n')}\n\nSelect Menuで会場を選択し「適用」ボタンを押すと、選択した会場のみ通知対象になります。`
    );
  
  const selectMenu = createArenaSelectMenu();
  
  const applyButton = new ButtonBuilder()
    .setCustomId('arena_apply')
    .setLabel('適用')
    .setStyle(ButtonStyle.Primary)
    .setEmoji('✅');
  
  const resetButton = new ButtonBuilder()
    .setCustomId('arena_reset')
    .setLabel('リセット (全会場)')
    .setStyle(ButtonStyle.Secondary)
    .setEmoji('🔄');
  
  const listButton = new ButtonBuilder()
    .setCustomId('arena_list')
    .setLabel('一覧表示')
    .setStyle(ButtonStyle.Success)
    .setEmoji('📋');
  
  return {
    embed,
    components: [
      new ActionRowBuilder().addComponents(selectMenu),
      new ActionRowBuilder().addComponents(applyButton, resetButton, listButton),
    ],
  };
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

  client.once('ready', () => {
    console.log(`[Bot] Logged in as ${client.user?.tag}`);
    
    // 起動時にチャンネルへUIを送信
    if (CHANNEL_ID) {
      const channel = client.channels.cache.get(CHANNEL_ID);
      if (channel && 'send' in channel) {
        const { embed, components } = createArenaFilterUI();
        channel.send({ embeds: [embed], components }).then(() => {
          console.log(`[Bot] UI sent to channel ${CHANNEL_ID}`);
        }).catch(err => {
          console.error('[Bot] Failed to send UI:', err);
        });
      }
    }
  });

  // Interaction (Select Menu / Button) の処理
  client.on('interactionCreate', async (interaction: Interaction) => {
    try {
      // Select Menu: 会場選択
      if (interaction.isStringSelectMenu() && interaction.customId === 'arena_select') {
        const selected = interaction.values;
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
      // AutocompleteInteractionはreplyできないので、isButton/isStringSelectMenuのみ処理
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
