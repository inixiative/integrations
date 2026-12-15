import type { AnyApiOperation } from '@inixiative/api-client/operation';
import type { ProviderOperationMeta } from './providerOperationMeta';

export type ProviderOperationSet = Record<
  string,
  AnyApiOperation & { readonly definition: { meta?: ProviderOperationMeta } }
>;
