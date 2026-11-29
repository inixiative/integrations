import { catalogOperations } from '../../catalog/catalogOperations';
import type { ProviderDefinition } from '../../contracts';
import { jiraOperations } from './jiraOperations';

export const jiraProvider: ProviderDefinition = {
  key: 'jira',
  name: 'Jira',
  documentationUrl: 'https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/',
  authMethods: ['bearer', 'oauth2'],
  integrationFamily: 'atlassian',
  apiBaseUrl: 'https://api.atlassian.com/ex/jira/',
  operations: catalogOperations(jiraOperations),
};
