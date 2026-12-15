import { ApiError } from '@inixiative/api-client';
import { makeApiOperation } from '@inixiative/api-client/operation';
import { providerExchangeTimeoutMs } from '../../../../credentials/providerExchangeTimeoutMs';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { githubInstallationTokenSchema } from '../../auth/githubInstallationTokenSchema';
import {
  githubInputSchemas,
  githubOperationNames,
  githubOperationSchema,
  repositoryResourceKind,
} from '../../contracts';
import { githubRequestHeaders } from '../../githubRequestHeaders';

const key = githubOperationSchema.enum['git.fetchToken.create'];
const ALLOWED_FETCH_TOKEN_PERMISSIONS = new Set(['contents', 'metadata']);

export const createGithubFetchToken = makeApiOperation({
  key,
  idempotent: false,
  response: 'json',
  responseLimitBytes: 128 * 1024,
  timeoutMs: providerExchangeTimeoutMs,
  meta: {
    name: githubOperationNames[key],
    resourceKind: repositoryResourceKind,
    requiredScopes: ['contents:read'],
    executionAuth: 'app' as const,
  },
  input: providerOperationInputSchema(
    ['githubOrganization'],
    repositoryResourceKind,
    githubInputSchemas[key],
  ),
  toRequest: ({ resource, subjectId }) => {
    if (!subjectId) throw new ApiError('renewal_unsupported', 409);
    return {
      path: 'app/installations/:installationId/access_tokens',
      method: 'POST',
      params: { installationId: subjectId },
      headers: githubRequestHeaders,
      body: {
        repository_ids: [Number(resource.externalId)],
        permissions: { contents: 'read' },
      },
    };
  },
  parse: ({ body }, { resource }) => {
    const data = githubInstallationTokenSchema.parse(body);
    const repositoryId = Number(resource.externalId);
    const entries = Object.entries(data.permissions);
    const validScope =
      data.repository_selection === 'selected' &&
      data.repositories?.length === 1 &&
      data.repositories[0]?.id === repositoryId &&
      data.permissions.contents === 'read' &&
      entries.every(
        ([permission, level]) =>
          ALLOWED_FETCH_TOKEN_PERMISSIONS.has(permission) && level === 'read',
      );
    if (!validScope) throw new ApiError('provider_invalid_response', 502);
    return {
      token: data.token,
      expiresAt: data.expires_at,
      cloneUrl: `https://github.com/${resource.metadata.fullName}.git`,
      permissions: { contents: 'read' as const },
    };
  },
});
