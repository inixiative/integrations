import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { pageQuerySchema } from '../../../../utils/pageQuerySchema';
import { githubPagination } from '../../githubPagination';
import { githubRequestHeaders } from '../../githubRequestHeaders';

export const listGithubUserInstallationRepositoryPage = makeApiOperation({
  key: 'user.installations.repositories.list',
  idempotent: true,
  response: 'json',
  input: z.object({
    installationId: z.number().int().positive(),
    query: pageQuerySchema(githubPagination),
  }),
  toRequest: ({ installationId, query }) => ({
    path: 'user/installations/:installationId/repositories',
    params: { installationId: String(installationId) },
    query: query,
    headers: githubRequestHeaders,
  }),
  parse: ({ body }) => body,
});
