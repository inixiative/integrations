import { makeApiOperation } from '@inixiative/api-client/operation';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { select } from '../../../../utils/select';
import { readSlackBody } from '../../readSlackBody';
import { slackChannel } from './slackChannel';

export const fetchSlackChannel = makeApiOperation({
  key: 'conversations.read',
  idempotent: true,
  response: 'json',
  meta: {
    name: 'Read channel details',
    resourceKind: slackChannel.kind,
    requiredScopes: ['channels:read or groups:read'],
  },
  input: providerOperationInputSchema(['slack'], slackChannel.kind),
  toRequest: ({ resource }) => ({
    path: 'conversations.info',
    headers: acceptJsonHeaders,
    query: { channel: resource.externalId },
  }),
  parse: ({ body }) =>
    select(readSlackBody(body).channel, [
      'id',
      'name',
      'is_private',
      'num_members',
      'topic',
      'purpose',
    ]),
});
