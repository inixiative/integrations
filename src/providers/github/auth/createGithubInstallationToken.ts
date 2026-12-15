import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { githubRequestHeaders } from '../githubRequestHeaders';
import { githubInstallationTokenSchema } from './githubInstallationTokenSchema';

export const createGithubInstallationToken = makeApiOperation({
  key: 'app.installations.accessTokens.create',
  idempotent: false,
  response: 'json',
  responseLimitBytes: 128 * 1024,
  input: z.strictObject({
    installationId: z.string().min(1),
  }),
  toRequest: ({ installationId }) => ({
    path: 'app/installations/:installationId/access_tokens',
    method: 'POST',
    params: { installationId },
    headers: githubRequestHeaders,
    body: {},
  }),
  parse: ({ body }) => githubInstallationTokenSchema.parse(body),
});
