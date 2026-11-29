import { catalogOperations } from '../../catalog/catalogOperations';
import type { ProviderDefinition } from '../../contracts';
import { confluenceApiBaseUrl } from './confluenceApiBaseUrl';
import { confluenceOperations } from './confluenceOperations';

export const confluenceProvider: ProviderDefinition = {
  key: 'confluence',
  name: 'Confluence',
  documentationUrl: 'https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/',
  authMethods: ['bearer', 'oauth2'],
  integrationFamily: 'atlassian',
  apiBaseUrl: confluenceApiBaseUrl,
  operations: catalogOperations(confluenceOperations),
};
