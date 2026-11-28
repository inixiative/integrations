import type { ApiPagination } from '@inixiative/api-client/http/pagination';

export const slackPagination = {
  strategy: 'cursor',
  keys: {
    cursor: 'cursor',
    pageSize: 'limit',
    data: '',
    nextCursor: 'response_metadata.next_cursor',
  },
  pageSize: 200,
} satisfies ApiPagination;
