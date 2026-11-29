import type { ApiPagination } from '@inixiative/api-client/http/pagination';
import { z } from 'zod';

export const pageQuerySchema = (pagination: ApiPagination) => {
  const keys: string[] =
    pagination.strategy === 'page'
      ? [pagination.keys.page, pagination.keys.pageSize]
      : [pagination.keys.cursor, pagination.keys.pageSize];
  return z
    .record(z.string(), z.union([z.string(), z.number()]))
    .refine((query) => Object.keys(query).every((key) => keys.includes(key)))
    .optional();
};
