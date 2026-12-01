import {
  REST,
  Routes,
  type ApplicationCommandData,
} from 'discord.js';

/**
 * Slash Command の定義
 * /ticket arena <show-ui | list | reset | help>
 */
export const ticketCommand: ApplicationCommandData = {
  name: 'ticket',
  description: 'チケット監視アプリのコマンド',
  options: [
    {
      type: 1, // SUBCOMMAND_GROUP
      name: 'arena',
      description: '通知対象会場の管理',
      options: [
        {
          type: 4, // SUBCOMMAND
          name: 'show-ui',
          description: '会場フィルタUIを表示する',
        },
        {
          type: 4, // SUBCOMMAND
          name: 'list',
          description: '通知対象会場の一覧を表示する',
        },
        {
          type: 4, // SUBCOMMAND
          name: 'reset',
          description: '全会場通知にリセットする',
        },
        {
          type: 4, // SUBCOMMAND
          name: 'help',
          description: 'arenaコマンドのヘルプを表示する',
        },
      ],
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
