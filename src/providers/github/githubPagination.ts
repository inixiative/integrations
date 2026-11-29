import type { ApiPagination } from '@inixiative/api-client/http/pagination';

export const githubPagination = {
  strategy: 'page',
  keys: { page: 'page', pageSize: 'per_page', data: '', total: 'total_count' },
  pageSize: 100,
} satisfies ApiPagination;
