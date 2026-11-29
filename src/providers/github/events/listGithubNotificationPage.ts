import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { pageQuerySchema } from '../../../utils/pageQuerySchema';
import { githubPagination } from '../githubPagination';
import { githubRequestHeaders } from '../githubRequestHeaders';

export const listGithubNotificationPage = makeApiOperation({
  key: 'notifications.list',
  idempotent: true,
  response: 'json',
  input: z.object({ since: z.iso.datetime(), query: pageQuerySchema(githubPagination) }),
  toRequest: ({ since, query }) => ({
    path: 'notifications',
    query: { all: 'true', participating: 'true', since, ...query },
    headers: githubRequestHeaders,
  }),
  parse: ({ body }) => body,
});
