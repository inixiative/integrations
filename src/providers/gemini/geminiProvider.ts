import type { ProviderDefinition } from '../../contracts';

export const geminiProvider: ProviderDefinition = {
  key: 'gemini',
  name: 'Antigravity subscription',
  documentationUrl: 'https://antigravity.google/docs/faq/',
  // why: only the official Antigravity CLI can hold this login.
  authMethods: [],
  subscription: true,
  delivery: 'installationSocket',
  operations: [
    {
      key: 'subscription.use',
      name: 'Delegate a project task to Antigravity',
      resourceKind: 'subscription',
      requiredScopes: [],
    },
  ],
};
