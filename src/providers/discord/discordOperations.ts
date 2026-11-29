import { defineApiOperations } from '@inixiative/api-client/operation';
import { fetchDiscordChannel } from './models/channel/fetchDiscordChannel';
import { fetchDiscordChannelMessages } from './models/channel/fetchDiscordChannelMessages';

export const discordOperations = defineApiOperations({
  'channels.read': fetchDiscordChannel,
  'messages.read': fetchDiscordChannelMessages,
});
