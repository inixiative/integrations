import { ApiError } from '@inixiative/api-client';
import type { AnyApiOperation, ApiOperation } from '@inixiative/api-client/operation';
import type { Provider } from '../contracts';
import type { ProviderOperationChanges } from './providerOperationChanges';
import type { ProviderOperationInput } from './providerOperationInput';
import type { ProviderOperationMeta } from './providerOperationMeta';
import { providerOperations } from './providerOperations';

type CallableProviderOperation = ApiOperation<
  ProviderOperationInput | ProviderOperationInput[],
  unknown,
  AnyApiOperation['definition'] & {
    meta?: Omit<ProviderOperationMeta, 'changes'> & {
      changes?: ProviderOperationChanges<ProviderOperationInput>;
    };
    batch?: { maxItems: number };
  },
  Record<never, never>
>;

export const providerOperation = (provider: Provider, key: string): CallableProviderOperation => {
  const operations = providerOperations[provider];
  if (!Object.hasOwn(operations, key)) throw new ApiError('unsupported_operation', 400);
  // why: an operation's call type is its parsed input, and it parses whatever it is handed.
  return operations[key] as unknown as CallableProviderOperation;
};
