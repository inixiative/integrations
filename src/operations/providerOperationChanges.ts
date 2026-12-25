import type { AnyApiOperation, ApiOperation } from '@inixiative/api-client/operation';

/**
 * What a call would change, for a call whose input cannot say. `fetch` reads it from the provider:
 * hold every row to the grant's lens as if it were a call of `operation`, then send the call with
 * the input `fetch` returned, which names exactly what was read.
 */
export type ProviderOperationChanges<Input = never> = {
  readonly operation: string;
  readonly fetch: ApiOperation<
    Input,
    { rows: Record<string, unknown>[]; input: Record<string, unknown> },
    AnyApiOperation['definition'],
    Record<never, never>
  >;
};
