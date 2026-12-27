import type { InferenceProtocol, Provider, SubscriptionRuntime } from '../../contracts';

const providerRuntime: Partial<Record<Provider, SubscriptionRuntime>> = {
  anthropic: 'claude',
  claude: 'claude',
  openai: 'codex',
  codex: 'codex',
  geminiApi: 'gemini',
  gemini: 'gemini',
  xai: 'grok',
  grok: 'grok',
  muse: 'muse',
};

const protocolRuntime: Record<InferenceProtocol, SubscriptionRuntime> = {
  messages: 'claude',
  responses: 'codex',
  generateContent: 'gemini',
};

export const runtimeForProvider = (
  provider: Provider,
  protocol?: InferenceProtocol,
): SubscriptionRuntime | undefined =>
  providerRuntime[provider] ??
  (provider === 'litellm' && protocol ? protocolRuntime[protocol] : undefined);
