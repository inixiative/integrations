import { z } from 'zod';

export const modelIdSchema = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/);

export const modelPreferenceSchema = z.strictObject({
  runtime: z.enum(['claude', 'codex', 'gemini', 'grok']),
  authentication: z.enum(['subscription', 'api-key']),
  model: modelIdSchema,
  effort: z.enum(['low', 'medium', 'high', 'xhigh', 'max']),
  integrationIds: z.array(z.uuid()).min(1).max(20),
});

export const modelPreferencesSchema = z
  .array(modelPreferenceSchema)
  .min(1)
  .max(20)
  .refine((choices) => {
    const ids = choices.flatMap((choice) => choice.integrationIds);
    return ids.length <= 20 && new Set(ids).size === ids.length;
  });
