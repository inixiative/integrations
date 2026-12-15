import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { githubRequestHeaders } from '../githubRequestHeaders';

export const createGithubInstallationToken = makeApiOperation({
  key: 'app.installations.accessTokens.create',
  idempotent: false,
  response: 'json',
  responseLimitBytes: 128 * 1024,
  input: z.strictObject({
    installationId: z.string().min(1),
    repositoryIds: z.array(z.number().int().positive()).min(1).optional(),
    permissions: z.record(z.string(), z.enum(['read', 'write'])).optional(),
  }),
  toRequest: ({ installationId, repositoryIds, permissions }) => ({
    path: 'app/installations/:installationId/access_tokens',
    method: 'POST',
    params: { installationId },
    headers: githubRequestHeaders,
    body: {
      ...(repositoryIds ? { repository_ids: repositoryIds } : {}),
      ...(permissions ? { permissions } : {}),
    },
  }),
  parse: ({ body }) => z.record(z.string(), z.unknown()).parse(body),
});
