import type { ProviderDefinition } from '../../contracts';

export const geminiProvider: ProviderDefinition = {
  key: 'gemini',
  name: 'Antigravity subscription',
  documentationUrl: 'https://antigravity.google/docs/faq/',
  authMethods: ['oauth2'],
  refreshTokenRotates: false,
  renewedByOwnProgram: true,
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
