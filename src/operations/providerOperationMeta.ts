import type { CatalogOperationMeta } from '../catalog/catalogOperationMeta';

export type ProviderOperationMeta = CatalogOperationMeta & {
  callRow?: {
    readonly model: string;
    readonly fields: readonly string[];
    readonly rows: (input: Record<string, unknown>) => Record<string, unknown>[];
  };
  executionAuth?: 'app';
};
