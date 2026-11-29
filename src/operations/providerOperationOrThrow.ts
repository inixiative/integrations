import { ApiError } from '@inixiative/api-client';
import type { Provider, ProviderOperation } from '../contracts';
import { providerOperations } from './providerOperations';

export const providerOperationOrThrow = (provider: Provider, key: string): ProviderOperation => {
  const operations = providerOperations[provider];
  if (!Object.hasOwn(operations, key)) throw new ApiError('unsupported_operation', 400);
  // why: each operation parses its input with its own schema, so a looser call type is safe here.
  return operations[key] as unknown as ProviderOperation;
};
