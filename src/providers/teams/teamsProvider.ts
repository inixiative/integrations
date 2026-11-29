import { catalogOperations } from '../../catalog/catalogOperations';
import type { ProviderDefinition } from '../../contracts';
import { teamsOperations } from './teamsOperations';

export const teamsProvider: ProviderDefinition = {
  key: 'teams',
  name: 'Microsoft Teams',
  documentationUrl:
    'https://learn.microsoft.com/en-us/graph/api/channel-list-messages?view=graph-rest-1.0',
  authMethods: ['bearer', 'oauth2'],
  apiBaseUrl: 'https://graph.microsoft.com/v1.0/',
  operations: catalogOperations(teamsOperations),
};
