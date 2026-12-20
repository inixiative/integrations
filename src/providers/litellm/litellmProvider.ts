import type { ProviderDefinition } from '../../contracts';

export const litellmProvider: ProviderDefinition = {
  key: 'litellm',
  name: 'LiteLLM',
  documentationUrl: 'https://docs.litellm.ai/docs/simple_proxy',
  authMethods: ['apiKey'],
  inferenceProtocols: ['messages', 'responses', 'generateContent'],
  operations: [
    {
      key: 'inference.create',
      name: 'Run inference',
      resourceKind: 'model',
      requiredScopes: ['inference'],
    },
  ],
};
