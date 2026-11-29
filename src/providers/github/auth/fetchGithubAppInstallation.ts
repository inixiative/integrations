import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { githubRequestHeaders } from '../githubRequestHeaders';
import { githubInstallationSchema } from './githubInstallationSchema';

export const fetchGithubAppInstallation = makeApiOperation({
  key: 'app.installations.read',
  idempotent: true,
  response: 'json',
  readableStatuses: [404],
  input: z.strictObject({ installationId: z.string().min(1) }),
  toRequest: ({ installationId }) => ({
    path: 'app/installations/:installationId',
    params: { installationId },
    headers: githubRequestHeaders,
  }),
  parse: ({ status, body }) => (status === 404 ? null : githubInstallationSchema.parse(body)),
});
