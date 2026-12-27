import { lensVisit, listFields, type ValidationResult } from '@inixiative/json-rules';
import {
  describeWhetherLensFiltersOperationRows,
  type GrantLens,
  type OperationScope,
  validateOperationsInScope,
} from '@inixiative/signet/contracts';
import { z } from 'zod';

export const subscriptionResourceKind = 'subscription';
export const subscriptionOperationSchema = z.enum(['subscription.use']);
export type SubscriptionOperation = z.infer<typeof subscriptionOperationSchema>;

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

/** Call-row pin for subscription runs so a delegated Signet lens can narrow `subscription.use` to explicit model IDs. */
export const subscriptionCallRowDefinitions = {
  'subscription.use': {
    model: 'SubscriptionCall',
    fields: ['model'] as readonly string[],
    rows: (input: Record<string, unknown>) => [
      { model: typeof input.model === 'string' ? input.model : '' },
    ],
  },
} as const;

export const validateSubscriptionOperationLens = (
  operation: SubscriptionOperation,
  grant: GrantLens,
): ValidationResult => {
  if (!describeWhetherLensFiltersOperationRows(grant.lens, operation)) {
    return { ok: true, errors: [] };
  }
  const allowed = subscriptionCallRowDefinitions[operation].fields;
  const visit = lensVisit(grant.lens, operation);
  const valid = Boolean(
    visit &&
      visit.whereClauses.length > 0 &&
      visit.whereClauses.flatMap(listFields).every((field) => allowed.includes(field)),
  );
  if (valid) return { ok: true, errors: [] };
  return {
    ok: false,
    errors: [
      {
        path: operation,
        message: `Filtering ${operation} may only reference ${allowed.join(', ')}`,
        code: 'invalid_lens',
      },
    ],
  };
};

export const validateSubscriptionGrantLens = (scope: OperationScope, grant: GrantLens) =>
  validateOperationsInScope(scope, subscriptionOperationSchema.options, (operation) =>
    validateSubscriptionOperationLens(operation, grant),
  );
