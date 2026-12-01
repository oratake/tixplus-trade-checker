import {
  ApplicationCommandOptionType,
  REST,
  Routes,
  type ApplicationCommandData,
} from 'discord.js';

/**
 * Slash Command の定義
 * /ticket arena <show-ui | list | reset | help>
 *
 * オプション型の数値:
 *   Subcommand      = 1
 *   SubcommandGroup = 2
 *   String          = 3
 *   Integer         = 4
 */
export const ticketCommand: ApplicationCommandData = {
  name: 'ticket',
  description: 'チケット監視アプリのコマンド',
  options: [
    {
      type: ApplicationCommandOptionType.SubcommandGroup,
      name: 'arena',
      description: '通知対象会場の管理',
      options: [
        {
          type: ApplicationCommandOptionType.Subcommand,
          name: 'show-ui',
          description: '会場フィルタUIを表示する',
        },
        {
          type: ApplicationCommandOptionType.Subcommand,
          name: 'list',
          description: '通知対象会場の一覧を表示する',
        },
        {
          type: ApplicationCommandOptionType.Subcommand,
          name: 'reset',
          description: '全会場通知にリセットする',
        },
        {
          type: ApplicationCommandOptionType.Subcommand,
          name: 'help',
          description: 'arenaコマンドのヘルプを表示する',
        },
      ],
    },
    {
      type: ApplicationCommandOptionType.SubcommandGroup,
      name: 'resale',
      description: 'リセール監視の実行',
      options: [
        {
          type: ApplicationCommandOptionType.Subcommand,
          name: 'check',
          description: 'ワンショットでFetch・差分検出・通知を実行する',
        },
        {
          type: ApplicationCommandOptionType.Subcommand,
          name: 'reset',
          description: '出品状態をリセットしてFetchし、現在の出品をサマリ通知する',
        },
        {
          type: ApplicationCommandOptionType.Subcommand,
          name: 'reset-silent',
          description: '出品状態をリセットしてFetchする（通知なし）',
        },
        {
          type: ApplicationCommandOptionType.Subcommand,
          name: 'help',
          description: 'resaleコマンドのヘルプを表示する',
        },
      ],
    },
    {
      type: ApplicationCommandOptionType.Subcommand,
      name: 'help',
      description: 'チケット監視アプリの全コマンドヘルプを表示する',
    },
  ],
};

/**
 * Bot起動時にSlash Commandを登録する
 */
export async function registerCommands(
  client: { applicationId: string },
  token: string,
  guildId?: string
): Promise<void> {
  const rest = new REST().setToken(token);

  try {
    if (guildId) {
      // ギルド固有で登録 (即時反映)
      await rest.put(
        Routes.applicationGuildCommands(client.applicationId, guildId),
        { body: [ticketCommand] }
      );
      console.log(`[Bot] Slash commands registered for guild ${guildId}`);
    } else {
      // グローバルで登録 (最大1時間かかります)
      await rest.put(
        Routes.applicationCommands(client.applicationId),
        { body: [ticketCommand] }
      );
      console.log('[Bot] Slash commands registered globally (may take up to 1 hour)');
    }
  } catch (error) {
    console.error('[Bot] Failed to register commands:', error);
  }
}
