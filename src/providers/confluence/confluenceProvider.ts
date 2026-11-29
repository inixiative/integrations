import { catalogOperations } from '../../catalog/catalogOperations';
import type { ProviderDefinition } from '../../contracts';
import { confluenceOperations } from './confluenceOperations';

export const confluenceProvider: ProviderDefinition = {
  key: 'confluence',
  name: 'Confluence',
  documentationUrl: 'https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/',
  authMethods: ['bearer', 'oauth2'],
  integrationFamily: 'atlassian',
  apiBaseUrl: 'https://api.atlassian.com/ex/confluence/',
  operations: catalogOperations(confluenceOperations),
};
