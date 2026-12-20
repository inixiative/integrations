import { expect, test } from 'bun:test';
import { modelPreferencesSchema } from '../src/contracts';

test('preferences distinguish six capacity choices and reject duplicate accounts', () => {
  const choices = ['claude', 'codex', 'gemini'].flatMap((runtime) =>
    ['subscription', 'api-key'].map((authentication) => ({
      runtime,
      authentication,
      model: 'test',
      effort: 'medium',
      integrationIds: [Bun.randomUUIDv7()],
    })),
  );
  expect(modelPreferencesSchema.parse(choices)).toHaveLength(6);
  expect(modelPreferencesSchema.safeParse([...choices, choices[0]]).success).toBe(false);
});
