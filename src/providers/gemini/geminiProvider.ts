import type { ProviderDefinition } from '../../contracts';

export const geminiProvider: ProviderDefinition = {
  key: 'gemini',
  name: 'Antigravity subscription',
  documentationUrl: 'https://antigravity.google/docs/faq/',
  authMethods: ['bearer'],
  subscription: true,
  operations: [
    {
      key: 'subscription.use',
      name: 'Run Antigravity on this login',
      resourceKind: 'subscription',
      requiredScopes: [],
    },
  ],
};
