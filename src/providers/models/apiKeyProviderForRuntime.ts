import type { Provider, SubscriptionRuntime } from '../../contracts';

const apiKeyProviders: Partial<Record<SubscriptionRuntime, Provider>> = {
  claude: 'anthropic',
  codex: 'openai',
  gemini: 'geminiApi',
  grok: 'xai',
};

export const apiKeyProviderForRuntime = (runtime: SubscriptionRuntime): Provider | undefined =>
  apiKeyProviders[runtime];
