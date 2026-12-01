import type { TradeCondition } from '../types/index.js';
import { getDb } from './db.js';
import { isArenaEnabled } from './arenas.js';
import type { Client, Channel } from 'discord.js';

interface SendableChannel {
  send(content: string): Promise<unknown>;
}

let botClient: Client | null = null;
let cachedChannel: (Channel & SendableChannel) | null = null;
let channelFetchAttempted = false;

/**
 * Botクライアントを登録する (scheduler.ts が Bot 起動後に呼ぶ)
 */
export function setBotClient(client: Client): void {
  botClient = client;
  cachedChannel = null;
  channelFetchAttempted = false;
}

/**
 * 通知用チャンネルを取得する
 */
async function getChannel(): Promise<(Channel & SendableChannel) | null> {
  if (cachedChannel) return cachedChannel;
  if (!botClient) return null;

  const channelId = process.env.DISCORD_CHANNEL_ID;
  if (!channelId) {
    console.warn('[Discord] DISCORD_CHANNEL_ID not set, skipping notification');
    return null;
  }

  if (!channelFetchAttempted) {
    channelFetchAttempted = true;
    try {
      const channel = await botClient.channels.fetch(channelId);
      if (channel && 'send' in channel) {
        cachedChannel = channel as Channel & SendableChannel;
        return cachedChannel;
      }
      console.error(`[Discord] Channel ${channelId} not found or not text-based`);
    } catch (error) {
      console.error('[Discord] Failed to fetch channel:', error);
    }
  }
  return null;
}

/**
 * Bot経由でメッセージを送信する
 */
export async function sendDiscordMessage(content: string): Promise<boolean> {
  const channel = await getChannel();
  if (!channel) {
    console.warn('[Discord] No channel available, skipping notification');
    return false;
  }

  try {
    await channel.send(content);
    console.log('[Discord] Message sent successfully');
    return true;
  } catch (error) {
    console.error('[Discord] Send error:', error);
    return false;
  }
}

/**
 * 新規出品通知を送信する
 */
export async function sendNewListingNotification(condition: TradeCondition): Promise<boolean> {
  if (!isArenaEnabled(condition.venue_name)) {
    console.log(`[Discord] Skipping notification for disabled arena: ${condition.venue_name}`);
    return false;
  }

  const now = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });

  const message = [
    '🎫 **新規出品を検出**',
    '',
    `📅 ${condition.concert_date} ${condition.week} ${condition.op_time.slice(0, 5)}`,
    `📍 ${condition.place} ${condition.venue_name}`,
    `💺 ${condition.seat_type}`,
    `🎟️ ${condition.ticket_type_label}`,
    '',
    '✅ 1枚の選択肢が確認できました',
    `🕐 検出: ${now}`,
    '🔗 https://trade.tixplus.jp/artists/tour/15257',
  ].join('\n');

  const success = await sendDiscordMessage(message);
  logNotification(condition, 'new_listing', success);
  return success;
}

/**
 * 出品取り下げ通知を送信する
 */
export async function sendWithdrawalNotification(condition: TradeCondition): Promise<boolean> {
  const now = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });

  const message = [
    '⚠️ **出品が確認できなくなりました**',
    '',
    `📅 ${condition.concert_date} ${condition.week} ${condition.op_time.slice(0, 5)}`,
    `📍 ${condition.place} ${condition.venue_name}`,
    `💺 ${condition.seat_type}`,
    `🎟️ ${condition.ticket_type_label}`,
    '',
    '❌ 1枚の選択肢が確認できません',
    `🕐 検出: ${now}`,
    '🔗 https://trade.tixplus.jp/artists/tour/15257',
  ].join('\n');

  const success = await sendDiscordMessage(message);
  logNotification(condition, 'withdrawal', success);
  return success;
}

/**
 * 11:30の当日状況報告を送信する
 */
export async function sendDailyReport(conditions: TradeCondition[]): Promise<boolean> {
  return sendSummaryReport(conditions, '本日のリセール状況（11:30）');
}

/**
 * サマリ報告を送信する (初回実行・11:30報告で共用)
 */
export async function sendSummaryReport(conditions: TradeCondition[], title: string): Promise<boolean> {
  const now = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });
  const oneTicketConditions = conditions.filter(c => c.has_one_ticket && isArenaEnabled(c.venue_name));

  let message: string;

  if (oneTicketConditions.length === 0) {
    message = [
      `**${title}**`,
      '',
      '1枚出品は確認できませんでした。',
      '',
      `確認できた条件数：0件`,
      `🕐 ${now}`,
      '🔗 https://trade.tixplus.jp/artists/tour/15257',
    ].join('\n');
  } else {
    const lines = oneTicketConditions.map(c =>
      `- ${c.concert_date.slice(5).replace('-', '/')} ${c.venue_name} ${c.seat_type} / ${c.ticket_type_label === '電子チケット出品' ? '電子' : '紙'}`
    );

    message = [
      `**${title}**`,
      '',
      '1枚出品を確認できた条件：',
      ...lines,
      '',
      `確認できた条件数：${oneTicketConditions.length}件`,
      `🕐 ${now}`,
      '🔗 https://trade.tixplus.jp/artists/tour/15257',
    ].join('\n');
  }

  const success = await sendDiscordMessage(message);
  logDailyReport(success);
  return success;
}

/**
 * 通知をDBに記録する
 */
function logNotification(condition: TradeCondition, type: string, success: boolean): void {
  try {
    const db = getDb();
    const now = new Date().toISOString().replace('T', ' ').slice(0, 19);

    const concert = db.prepare(
      `SELECT id FROM concerts WHERE concert_date = ? AND op_time = ? AND place = ? AND seat_type = ?`
    ).get(condition.concert_date, condition.op_time, condition.place, condition.seat_type) as { id: number } | undefined;

    if (!concert) return;

    const tradeCondition = db.prepare(
      'SELECT id FROM trade_conditions WHERE concert_id = ? AND ticket_type = ?'
    ).get(concert.id, condition.ticket_type) as { id: number } | undefined;

    if (!tradeCondition) return;

    db.prepare(
      'INSERT INTO notifications (condition_id, notification_type, notified_at, success) VALUES (?, ?, ?, ?)'
    ).run(tradeCondition.id, type, now, success ? 1 : 0);
  } catch (error) {
    console.error('[Discord] Failed to log notification:', error);
  }
}

/**
 * 11:30報告をDBに記録する
 */
function logDailyReport(success: boolean): void {
  try {
    const db = getDb();
    const now = new Date().toISOString().replace('T', ' ').slice(0, 19);

    const firstCondition = db.prepare('SELECT id FROM trade_conditions LIMIT 1').get() as { id: number } | undefined;
    if (!firstCondition) return;

    db.prepare(
      'INSERT INTO notifications (condition_id, notification_type, notified_at, success) VALUES (?, ?, ?, ?)'
    ).run(firstCondition.id, 'daily_report', now, success ? 1 : 0);
  } catch (error) {
    console.error('[Discord] Failed to log daily report:', error);
  }
}
