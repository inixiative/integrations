import type { ProviderDefinition } from '../../contracts';

export const grokProvider: ProviderDefinition = {
  key: 'grok',
  name: 'Grok Build subscription',
  documentationUrl: 'https://docs.grok.com/build/overview',
  authMethods: ['oauth2'],
  publicClientId: 'b1a00492-073a-47ea-816f-4c329264a828',
  subscription: true,
  operations: [
    {
      key: 'subscription.use',
      name: 'Run Grok Build on this login',
      resourceKind: 'subscription',
      requiredScopes: ['offline_access', 'grok-cli:access'],
    },
  ],
};
