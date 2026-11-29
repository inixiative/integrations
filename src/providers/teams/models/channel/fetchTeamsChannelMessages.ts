import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { objectSchema } from '../../../../utils/objectSchema';
import { select } from '../../../../utils/select';

const kind = 'channel';

export const fetchTeamsChannelMessages = makeApiOperation({
  key: 'messages.read',
  idempotent: true,
  response: 'json',
  meta: {
    name: 'Read channel messages',
    resourceKind: kind,
    requiredScopes: ['ChannelMessage.Read.All or ChannelMessage.Read.Group'],
  },
  input: providerOperationInputSchema(['teams'], kind),
  toRequest: ({ resource, limit }) => ({
    path: 'teams/:teamId/channels/:channelId/messages',
    headers: acceptJsonHeaders,
    params: { teamId: resource.metadata.teamId, channelId: resource.externalId },
    query: { $top: limit },
  }),
  parse: ({ body }) => {
    const data = objectSchema.parse(body);
    return {
      messages: z
        .array(z.unknown())
        .parse(data.value)
        .map((item) => select(item, ['id', 'subject', 'body', 'createdDateTime'])),
      hasMore: typeof data['@odata.nextLink'] === 'string',
    };
  },
});
