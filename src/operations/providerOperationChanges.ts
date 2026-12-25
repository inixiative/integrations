import type { AnyApiOperation, ApiOperation } from '@inixiative/api-client/operation';

/**
 * What a call would change, for a call whose input cannot say. `fetch` reads it from the provider:
 * hold every row to the grant's lens as if it were a call of `operation`, and only then send the
 * call. The call must itself be refused if what was read no longer stands.
 */
export type ProviderOperationChanges<Input = never> = {
  readonly operation: string;
  readonly fetch: ApiOperation<
    Input,
    Record<string, unknown>[],
    AnyApiOperation['definition'],
    Record<never, never>
  >;
};
