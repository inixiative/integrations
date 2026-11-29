import { catalogOperations } from '../../catalog/catalogOperations';
import type { ProviderDefinition } from '../../contracts';
import { driveApiBaseUrl } from './driveApiBaseUrl';
import { driveOperations } from './driveOperations';

export const driveProvider: ProviderDefinition = {
  key: 'drive',
  name: 'Google Drive',
  documentationUrl: 'https://developers.google.com/workspace/drive/api/reference/rest/v3/files/get',
  authMethods: ['integrationFamily'],
  integrationFamily: 'google',
  oauthScopes: ['https://www.googleapis.com/auth/drive.metadata.readonly'],
  apiBaseUrl: driveApiBaseUrl,
  operations: catalogOperations(driveOperations),
};
