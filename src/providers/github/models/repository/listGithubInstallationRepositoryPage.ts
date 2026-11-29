import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { pageQuerySchema } from '../../../../utils/pageQuerySchema';
import { githubPagination } from '../../githubPagination';
import { githubRequestHeaders } from '../../githubRequestHeaders';

export const listGithubInstallationRepositoryPage = makeApiOperation({
  key: 'installation.repositories.list',
  idempotent: true,
  response: 'json',
  input: z.object({ query: pageQuerySchema(githubPagination) }),
  toRequest: ({ query }) => ({
    path: 'installation/repositories',
    query: query,
    headers: githubRequestHeaders,
  }),
  parse: ({ body }) => body,
});
