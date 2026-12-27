import type { InferenceProtocol, SubscriptionRuntime } from '../../contracts';

/** Where a provider's own program sends its calls when it is signed in to a subscription. A runtime left out can't go through a proxy yet. */
export const subscriptionEndpoints: {
  readonly [Runtime in SubscriptionRuntime]?: {
    readonly protocol: InferenceProtocol;
    readonly url: string;
  };
} = {
  claude: { protocol: 'messages', url: 'https://api.anthropic.com/v1/messages?beta=true' },
  codex: { protocol: 'responses', url: 'https://chatgpt.com/backend-api/codex/responses' },
  gemini: {
    protocol: 'generateContent',
    url: 'https://daily-cloudcode-pa.googleapis.com/v1internal:streamGenerateContent?alt=sse',
  },
  grok: { protocol: 'responses', url: 'https://cli-chat-proxy.grok.com/v1/responses' },
};
