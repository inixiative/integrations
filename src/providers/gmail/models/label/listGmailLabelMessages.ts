import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';

const kind = 'label';
const listSchema = z.object({
  messages: z
    .array(z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/), threadId: z.string() }))
    .default([]),
  nextPageToken: z.string().optional(),
});

export const listGmailLabelMessages = makeApiOperation({
  key: 'messages.list',
  idempotent: true,
  response: 'json',
  meta: {
    name: 'List the newest messages in a label',
    resourceKind: kind,
    requiredScopes: ['https://www.googleapis.com/auth/gmail.readonly'],
  },
  input: providerOperationInputSchema(
    ['gmail'],
    kind,
    z.object({ pageToken: z.string().min(1).max(512).optional() }),
  ),
  toRequest: ({ resource, limit, input }) => ({
    path: 'gmail/v1/users/me/messages',
    headers: acceptJsonHeaders,
    query: {
      labelIds: resource.externalId,
      maxResults: limit,
      ...(input.pageToken ? { pageToken: input.pageToken } : {}),
    },
  }),
  parse: ({ body }) => {
    const list = listSchema.parse(body);
    return {
      messages: list.messages.map(({ id, threadId }) => ({ id, threadId })),
      hasMore: Boolean(list.nextPageToken),
      nextPageToken: list.nextPageToken ?? null,
    };
  },
});
