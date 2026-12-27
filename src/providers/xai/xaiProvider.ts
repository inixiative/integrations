import type { ProviderDefinition } from '../../contracts';

export const xaiProvider: ProviderDefinition = {
  key: 'xai',
  name: 'xAI',
  documentationUrl: 'https://docs.grok.com/developers/rest-api-reference/inference',
  authMethods: ['apiKey', 'bearer'],
  inferenceProtocols: ['responses'],
  operations: [
    {
      key: 'inference.create',
      name: 'Run inference',
      resourceKind: 'model',
      requiredScopes: ['inference'],
    },
  ],
};
