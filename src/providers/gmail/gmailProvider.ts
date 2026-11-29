import { catalogOperations } from '../../catalog/catalogOperations';
import type { ProviderDefinition } from '../../contracts';
import { gmailApiBaseUrl } from './gmailApiBaseUrl';
import { gmailOperations } from './gmailOperations';

export const gmailProvider: ProviderDefinition = {
  key: 'gmail',
  name: 'Gmail',
  documentationUrl:
    'https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages',
  authMethods: ['integrationFamily'],
  integrationFamily: 'google',
  oauthScopes: ['https://www.googleapis.com/auth/gmail.readonly'],
  apiBaseUrl: gmailApiBaseUrl,
  operations: catalogOperations(gmailOperations),
};
