import type { ProviderDefinition, ProviderOperations } from '../contracts';

export const catalogOperations = (
  operations: ProviderOperations,
): ProviderDefinition['operations'] =>
  Object.values(operations).map(({ definition: { key, meta } }) => {
    if (!meta) throw new Error(`catalog operation ${key} declares no meta`);
    return { key, ...meta };
  });
