import { makeApiOperation } from '@inixiative/api-client/operation';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { objectSchema } from '../../../../utils/objectSchema';
import { select } from '../../../../utils/select';
import { discordChannelKind } from './discordChannelKind';

export const fetchDiscordChannel = makeApiOperation({
  key: 'channels.read',
  idempotent: true,
  response: 'json',
  meta: {
    name: 'Read channel details',
    resourceKind: discordChannelKind,
    requiredScopes: ['VIEW_CHANNEL'],
  },
  input: providerOperationInputSchema(['discord'], discordChannelKind),
  toRequest: ({ resource }) => ({
    path: 'channels/:channelId',
    headers: acceptJsonHeaders,
    params: { channelId: resource.externalId },
  }),
  parse: ({ body }) =>
    select(objectSchema.parse(body), ['id', 'name', 'type', 'guild_id', 'topic']),
});
