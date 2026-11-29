import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { pageQuerySchema } from '../../../../utils/pageQuerySchema';
import { readSlackBody } from '../../readSlackBody';
import { slackPagination } from '../../slackPagination';

export const listSlackUserConversations = makeApiOperation({
  key: 'users.conversations',
  idempotent: true,
  response: 'json',
  input: z.object({ query: pageQuerySchema(slackPagination) }),
  toRequest: ({ query }) => ({
    path: 'users.conversations',
    headers: acceptJsonHeaders,
    query: { types: 'public_channel,private_channel', exclude_archived: 'true', ...query },
  }),
  parse: ({ body }) => readSlackBody(body),
});
