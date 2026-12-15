import { defineApiOperations } from '@inixiative/api-client/operation';
import { fetchSlackChannel } from './models/channel/fetchSlackChannel';
import { fetchSlackChannelMessageReplies } from './models/channel/fetchSlackChannelMessageReplies';
import { fetchSlackChannelMessages } from './models/channel/fetchSlackChannelMessages';

export const slackOperations = defineApiOperations({
  'conversations.read': fetchSlackChannel,
  'messages.read': fetchSlackChannelMessages,
  'messages.replies.read': fetchSlackChannelMessageReplies,
});
