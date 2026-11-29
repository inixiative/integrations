import type { z } from 'zod';
import type { catalogOperationSchema } from '../contracts';

export type CatalogOperationMeta = Omit<z.infer<typeof catalogOperationSchema>, 'key'>;
