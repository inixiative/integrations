import { makeApiOperation } from '@inixiative/api-client/operation';
import { cursorSchema } from '@inixiative/signet/contracts';
import { z } from 'zod';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { readSlackMessages, SLACK_MESSAGE_LIMIT } from '../../readSlackMessages';
import { slackChannel } from './slackChannel';

export const fetchSlackChannelMessageReplies = makeApiOperation({
  key: 'messages.replies.read',
  idempotent: true,
  response: 'json',
  meta: {
    name: "Read a thread's replies",
    resourceKind: slackChannel.kind,
    requiredScopes: ['channels:history or groups:history'],
  },
  input: providerOperationInputSchema(
    ['slack'],
    slackChannel.kind,
    z.strictObject({
      ts: z.string().regex(/^\d{1,12}\.\d{1,9}$/),
      cursor: cursorSchema.optional(),
    }),
  ),
  toRequest: ({ resource, limit, input }) => ({
    path: 'conversations.replies',
    headers: acceptJsonHeaders,
    query: {
      channel: resource.externalId,
      ts: input.ts,
      limit: Math.min(limit, SLACK_MESSAGE_LIMIT),
      ...(input.cursor ? { cursor: input.cursor } : {}),
    },
  }),
  parse: ({ body }) => readSlackMessages(body),
});
