import { makeApiOperation } from '@inixiative/api-client/operation';
import { cursorSchema } from '@inixiative/signet/contracts';
import { z } from 'zod';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { readSlackMessages, SLACK_MESSAGE_LIMIT } from '../../readSlackMessages';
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
  input: providerOperationInputSchema(
    ['slack'],
    slackChannel.kind,
    z.strictObject({ cursor: cursorSchema.optional() }),
  ),
  toRequest: ({ resource, limit, input }) => ({
    path: 'conversations.history',
    headers: acceptJsonHeaders,
    query: {
      channel: resource.externalId,
      limit: Math.min(limit, SLACK_MESSAGE_LIMIT),
      ...(input.cursor ? { cursor: input.cursor } : {}),
    },
  }),
  parse: ({ body }) => readSlackMessages(body),
});
