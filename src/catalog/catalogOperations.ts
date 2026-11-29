import type { ProviderDefinition } from '../contracts';
import type { ProviderOperationSet } from '../operations/providerOperationSet';

export const catalogOperations = (
  operations: ProviderOperationSet,
): ProviderDefinition['operations'] =>
  Object.values(operations).map(({ definition: { key, meta } }) => {
    if (!meta) throw new Error(`catalog operation ${key} declares no meta`);
    return { key, ...meta };
  });
