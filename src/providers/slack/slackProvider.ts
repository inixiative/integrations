import { catalogOperations } from '../../catalog/catalogOperations';
import type { ProviderDefinition } from '../../contracts';
import { slackAccount } from './models/account/slackAccount';
import { slackChannel } from './models/channel/slackChannel';
import { slackApiBaseUrl } from './slackApiBaseUrl';
import { slackOperations } from './slackOperations';

export const slackProvider: ProviderDefinition = {
  key: 'slack',
  name: 'Slack',
  documentationUrl: 'https://docs.slack.dev/reference/methods/conversations.history/',
  authMethods: ['bearer', 'oauth2'],
  oauth: {
    authorizeUrl: 'https://slack.com/oauth/v2/authorize',
    tokenUrl: 'https://slack.com/api/oauth.v2.access',
    refreshTokenRotates: true,
    scopeSeparator: ',',
  },
  oauthScopes: ['channels:read', 'groups:read', 'channels:history', 'groups:history'],
  apiBaseUrl: slackApiBaseUrl,
  operations: [
    ...catalogOperations(slackOperations),
    ...slackChannel.events,
    ...slackAccount.events,
  ],
  syncedResourceKinds: [slackChannel.kind],
};
