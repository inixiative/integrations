import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { select } from '../../../../utils/select';
import { discordChannelKind } from './discordChannelKind';

export const fetchDiscordChannelMessages = makeApiOperation({
  key: 'messages.read',
  idempotent: true,
  response: 'json',
  meta: {
    name: 'Read channel messages',
    resourceKind: discordChannelKind,
    requiredScopes: ['VIEW_CHANNEL and READ_MESSAGE_HISTORY'],
  },
  input: providerOperationInputSchema(['discord'], discordChannelKind),
  toRequest: ({ resource, limit }) => ({
    path: 'channels/:channelId/messages',
    headers: acceptJsonHeaders,
    params: { channelId: resource.externalId },
    query: { limit },
  }),
  parse: ({ body }, { limit }) => {
    const messages = z.array(z.unknown()).parse(body);
    return {
      messages: messages.map((item) => {
        const message = select(item, ['id', 'content', 'timestamp', 'type', 'author']);
        return {
          ...message,
          author: select(message.author ?? {}, ['id', 'username', 'global_name']),
        };
      }),
      hasMore: messages.length >= limit,
    };
  },
});
