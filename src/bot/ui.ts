import {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from 'discord.js';
import { getArenaOptions, getArenaFilters } from '../utils/arenas.js';

/**
 * 会場名をASCII文字列にエンコードする (25〜100文字)
 */
export function encodeValue(name: string): string {
  const hex = Buffer.from(name, 'utf-8').toString('hex');
  const encoded = `arena_${hex}`;
  if (encoded.length >= 25) return encoded.slice(0, 100);
  return encoded.padEnd(25, '_');
}

/**
 * エンコードされたvalueから会場名を復元する
 */
export function decodeValue(value: string): string {
  const prefix = 'arena_';
  if (!value.startsWith(prefix)) return value;
  const hex = value.slice(prefix.length).replace(/_+$/, '');
  return Buffer.from(hex, 'hex').toString('utf-8');
}

/**
 * 会場Select Menuを生成する
 */
export function createArenaSelectMenu(): StringSelectMenuBuilder {
  const options = getArenaOptions();
  const maxValues = Math.min(options.length, 25);
  
  return new StringSelectMenuBuilder()
    .setCustomId('arena_select')
    .setPlaceholder('通知対象会場を選択してください (複数選択可)')
    .setMinValues(0)
    .setMaxValues(maxValues)
    .addOptions(
      options.map(opt => ({
        label: opt.enabled ? `✅ ${opt.name}` : opt.name,
        value: encodeValue(opt.name),
        description: opt.enabled ? '通知対象' : '通知対象外',
      }))
    );
}

/**
 * 会場フィルタ制御のUIを生成する
 */
export function createArenaFilterUI(): { embed: EmbedBuilder; components: any[] } {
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
