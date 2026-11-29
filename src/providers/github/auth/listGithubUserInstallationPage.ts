import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { pageQuerySchema } from '../../../utils/pageQuerySchema';
import { githubPagination } from '../githubPagination';
import { githubRequestHeaders } from '../githubRequestHeaders';

export const listGithubUserInstallationPage = makeApiOperation({
  key: 'user.installations.list',
  idempotent: true,
  response: 'json',
  input: z.object({ query: pageQuerySchema(githubPagination) }),
  toRequest: ({ query }) => ({
    path: 'user/installations',
    query: query,
    headers: githubRequestHeaders,
  }),
  parse: ({ body }) => body,
});
