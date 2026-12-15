import type { AnyApiOperation } from '@inixiative/api-client/operation';
import { type Provider, providerSchema } from '../contracts';
import type { ProviderOperationMeta } from './providerOperationMeta';
import { providerOperations } from './providerOperations';

type CatalogOperation = AnyApiOperation & { definition: { meta?: ProviderOperationMeta } };

export const findProviderOperation = (
  provider: string | null | undefined,
  key: string,
): CatalogOperation | undefined => {
  const parsed = providerSchema.safeParse(provider);
  if (!parsed.success) return undefined;
  const operations = providerOperations[parsed.data as Provider];
  if (!Object.hasOwn(operations, key)) return undefined;
  return operations[key] as CatalogOperation | undefined;
};
