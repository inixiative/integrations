import type { AnyApiOperation } from '@inixiative/api-client/operation';
import type { CatalogOperationMeta } from '../catalog/catalogOperationMeta';

export type ProviderOperationSet = Record<
  string,
  AnyApiOperation & { readonly definition: { meta?: CatalogOperationMeta } }
>;
