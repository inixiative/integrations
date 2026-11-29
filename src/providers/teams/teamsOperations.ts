import { defineApiOperations } from '@inixiative/api-client/operation';
import { fetchTeamsChannelMessages } from './models/channel/fetchTeamsChannelMessages';

export const teamsOperations = defineApiOperations({
  'messages.read': fetchTeamsChannelMessages,
});
