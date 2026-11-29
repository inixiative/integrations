import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { select } from '../../../../utils/select';
import { readSlackBody } from '../../readSlackBody';
import { slackChannel } from './slackChannel';

export const fetchSlackChannelMessages = makeApiOperation({
  key: 'messages.read',
  idempotent: true,
  response: 'json',
  meta: {
    name: 'Read channel messages',
    resourceKind: slackChannel.kind,
    requiredScopes: ['channels:history or groups:history'],
  },
  input: providerOperationInputSchema(['slack'], slackChannel.kind),
  toRequest: ({ resource, limit }) => ({
    path: 'conversations.history',
    headers: acceptJsonHeaders,
    query: { channel: resource.externalId, limit: Math.min(limit, 15) },
  }),
  parse: ({ body }) => {
    const data = readSlackBody(body);
    return {
      messages: z
        .array(z.unknown())
        .parse(data.messages)
        .map((item) => select(item, ['ts', 'text', 'user', 'type'])),
      hasMore: data.has_more === true,
    };
  },
});
