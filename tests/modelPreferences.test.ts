import { expect, test } from 'bun:test';
import { modelPreferencesSchema, providers } from '../src';
import { apiKeyProviderForRuntime } from '../src/providers/models/apiKeyProviderForRuntime';
import { runtimeForProvider } from '../src/providers/models/runtimeForProvider';

test('preferences distinguish eight capacity choices and reject duplicate accounts', () => {
  const choices = ['claude', 'codex', 'gemini', 'grok'].flatMap((runtime) =>
    ['subscription', 'api-key'].map((authentication) => ({
      runtime,
      authentication,
      model: 'test',
      effort: 'medium',
      integrationIds: [Bun.randomUUIDv7()],
    })),
  );
  expect(modelPreferencesSchema.parse(choices)).toHaveLength(8);
  expect(modelPreferencesSchema.safeParse([...choices, choices[0]]).success).toBe(false);
});

test('maps every model provider and runtime consistently without conflating shared protocols', () => {
  expect(runtimeForProvider('openai', 'responses')).toBe('codex');
  expect(runtimeForProvider('xai', 'responses')).toBe('grok');
  expect(runtimeForProvider('grok')).toBe('grok');
  expect(runtimeForProvider('litellm', 'responses')).toBe('codex');
  expect(runtimeForProvider('litellm', 'messages')).toBe('claude');
  expect(runtimeForProvider('litellm', 'generateContent')).toBe('gemini');
  expect(runtimeForProvider('litellm')).toBeUndefined();
  expect(runtimeForProvider('slack', 'responses')).toBeUndefined();
  for (const definition of providers) {
    if (definition.subscription) {
      expect<string | undefined>(runtimeForProvider(definition.key)).toBe(definition.key);
    } else if (definition.inferenceProtocols?.length === 1) {
      const runtime = runtimeForProvider(definition.key, definition.inferenceProtocols[0]);
      expect(runtime).toBeDefined();
      if (runtime) expect(apiKeyProviderForRuntime(runtime)).toBe(definition.key);
    }
  }
  expect(apiKeyProviderForRuntime('muse')).toBeUndefined();
});
