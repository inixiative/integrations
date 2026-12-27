import { describe, expect, it } from 'bun:test';
import { Operator } from '@inixiative/json-rules';
import {
  composeGrantLensChain,
  narrowEveryOperationBranch,
  operationsMapName,
} from '@inixiative/signet/contracts';
import { callRowDefinitionOf } from '../src/operations/callRowDefinitionOf';
import {
  subscriptionCallRowDefinitions,
  validateSubscriptionGrantLens,
} from '../src/providers/models/contracts';
import { createTestOperationsLens } from './createTestOperationsLens';

const stringField = {
  kind: 'scalar' as const,
  type: 'String' as const,
  isRequired: true,
  isList: false,
};
const subscriptionLens = createTestOperationsLens(
  ['subscription.use'],
  subscriptionCallRowDefinitions['subscription.use'].model,
  { model: stringField },
);

describe('subscription.use callRow and lens validation', () => {
  it('resolves SubscriptionCall callRow for every subscription provider and not non-subscription providers', () => {
    for (const provider of ['claude', 'codex', 'gemini', 'grok', 'muse']) {
      const def = callRowDefinitionOf(provider, 'subscription.use');
      expect(def?.model).toBe('SubscriptionCall');
      expect(def?.fields).toEqual(['model']);
      expect(def?.rows({ model: 'claude-haiku-5-5' })).toEqual([{ model: 'claude-haiku-5-5' }]);
      // Missing model fails closed as empty string so a pinned lens rejects it.
      expect(def?.rows({})).toEqual([{ model: '' }]);
    }
    expect(callRowDefinitionOf('anthropic', 'subscription.use')).toBeUndefined();
    expect(callRowDefinitionOf('claude', 'inference.create')).toBeUndefined();
  });

  it('accepts unlensed and model-filtered subscription grants and refuses unknown fields', () => {
    const base = composeGrantLensChain(subscriptionLens, []);
    expect(validateSubscriptionGrantLens({ full: true }, base)).toEqual({
      ok: true,
      errors: [],
    });

    const pinned = composeGrantLensChain(subscriptionLens, [
      {
        root: narrowEveryOperationBranch(['subscription.use']),
        mapDefaults: {
          [operationsMapName]: {
            models: {
              [subscriptionCallRowDefinitions['subscription.use'].model]: {
                where: { field: 'model', operator: Operator.equals, value: 'claude-haiku-5-5' },
              },
            },
          },
        },
      },
    ]);
    expect(
      validateSubscriptionGrantLens({ full: false, operations: ['subscription.use'] }, pinned),
    ).toEqual({ ok: true, errors: [] });

    const wideLens = createTestOperationsLens(
      ['subscription.use'],
      subscriptionCallRowDefinitions['subscription.use'].model,
      { model: stringField, other: stringField },
    );
    const invalid = composeGrantLensChain(wideLens, [
      {
        root: narrowEveryOperationBranch(['subscription.use']),
        mapDefaults: {
          [operationsMapName]: {
            models: {
              [subscriptionCallRowDefinitions['subscription.use'].model]: {
                where: { field: 'other', operator: Operator.equals, value: 'x' },
              },
            },
          },
        },
      },
    ]);
    const result = validateSubscriptionGrantLens(
      { full: false, operations: ['subscription.use'] },
      invalid,
    );
    expect(result.ok).toBe(false);
    expect(result.errors[0]?.message).toContain('model');
  });
});
