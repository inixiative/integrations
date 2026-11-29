import { ApiError } from '@inixiative/api-client';
import type { AnyApiOperation, ApiOperation } from '@inixiative/api-client/operation';
import type { CatalogOperationMeta } from '../catalog/catalogOperationMeta';
import type { Provider } from '../contracts';
import type { ProviderOperationInput } from './providerOperationInput';
import { providerOperations } from './providerOperations';

type CallableProviderOperation = ApiOperation<
  ProviderOperationInput | ProviderOperationInput[],
  unknown,
  AnyApiOperation['definition'] & { meta?: CatalogOperationMeta; batch?: { maxItems: number } },
  Record<never, never>
>;

export const providerOperationOrThrow = (
  provider: Provider,
  key: string,
): CallableProviderOperation => {
  const operations = providerOperations[provider];
  if (!Object.hasOwn(operations, key)) throw new ApiError('unsupported_operation', 400);
  // why: an operation's call type is its parsed input, and it parses whatever it is handed.
  return operations[key] as unknown as CallableProviderOperation;
};
