import { catalogOperations } from '../../catalog/catalogOperations';
import type { ProviderDefinition } from '../../contracts';
import { driveOperations } from './driveOperations';

export const driveProvider: ProviderDefinition = {
  key: 'drive',
  name: 'Google Drive',
  documentationUrl: 'https://developers.google.com/workspace/drive/api/reference/rest/v3/files/get',
  authMethods: ['integrationFamily'],
  integrationFamily: 'google',
  oauthScopes: ['https://www.googleapis.com/auth/drive.metadata.readonly'],
  apiBaseUrl: 'https://www.googleapis.com/drive/v3/',
  operations: catalogOperations(driveOperations),
};
