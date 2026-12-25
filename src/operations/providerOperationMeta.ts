import type { CatalogOperationMeta } from '../catalog/catalogOperationMeta';
import type { ProviderOperationChanges } from './providerOperationChanges';

export type ProviderOperationMeta = CatalogOperationMeta & {
  callRow?: {
    readonly model: string;
    readonly fields: readonly string[];
    readonly rows: (input: Record<string, unknown>) => Record<string, unknown>[];
  };
  changes?: ProviderOperationChanges;
  executionAuth?: 'app';
};
