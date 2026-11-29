import { catalogOperations } from '../../catalog/catalogOperations';
import type { ProviderDefinition } from '../../contracts';
import { linearApiBaseUrl } from './linearApiBaseUrl';
import { linearOperations } from './linearOperations';
import { linearTeam } from './models/team/linearTeam';

export const linearProvider: ProviderDefinition = {
  key: 'linear',
  name: 'Linear',
  documentationUrl: 'https://linear.app/developers/graphql',
  authMethods: ['apiKey', 'bearer', 'oauth2'],
  apiBaseUrl: linearApiBaseUrl,
  operations: [...catalogOperations(linearOperations), ...linearTeam.events],
  syncedResourceKinds: [linearTeam.kind],
};
