import { ApiError } from '@inixiative/api-client';
import {
  type ApiOperationOptions,
  bearerAuth,
  makeApiOperation,
} from '@inixiative/api-client/operation';
import { z } from 'zod';
import type { CredentialSecret } from '../contracts';
import { createGithubInstallationToken } from '../providers/github/auth/createGithubInstallationToken';
import { githubAppAuth } from '../providers/github/auth/githubAppAuth';
import { githubApiBaseUrl } from '../providers/github/githubApiBaseUrl';
import { githubRequestHeaders } from '../providers/github/githubRequestHeaders';
import { githubRepositoryIdSchema } from '../providers/github/models/repository/githubRepositoryIdSchema';
import { githubRepositoryMetadataSchema } from '../providers/github/models/repository/githubRepositoryMetadataSchema';
import type { CredentialClient } from './credentialClient';
import { providerExchangeTimeoutMs } from './providerExchangeTimeoutMs';
import { renewalError } from './renewalError';

const ALLOWED_FETCH_TOKEN_PERMISSIONS = new Set(['contents', 'metadata']);

const revokeGithubInstallationToken = makeApiOperation({
  key: 'installation.token.delete',
  idempotent: true,
  response: 'empty',
  input: z.strictObject({}),
  toRequest: () => ({
    path: 'installation/token',
    method: 'DELETE',
    headers: githubRequestHeaders,
  }),
  parse: () => undefined,
});

export const mintGithubRepositoryFetchToken = async (
  { app, send }: CredentialClient,
  {
    provider,
    clientCredentials,
    resource,
  }: {
    provider: string;
    clientCredentials?: CredentialSecret['clientCredentials'];
    resource: { externalId: string; metadata: unknown };
  },
  options?: ApiOperationOptions,
) => {
  const installationId = clientCredentials?.subjectId;
  if (provider !== 'githubOrganization' || !installationId || !app || !('privateKey' in app))
    throw new ApiError('renewal_unsupported', 409);

  const parsedId = githubRepositoryIdSchema.safeParse(resource.externalId);
  if (!parsedId.success) throw new ApiError('provider_invalid_resource', 400);
  const repositoryId = Number(parsedId.data);

  const parsedMetadata = githubRepositoryMetadataSchema.safeParse(resource.metadata);
  if (!parsedMetadata.success) throw new ApiError('provider_invalid_resource', 400);

  const data = await createGithubInstallationToken(
    { baseUrl: githubApiBaseUrl, auth: githubAppAuth(app), send },
    {
      installationId,
      repositoryIds: [repositoryId],
      permissions: { contents: 'read' },
    },
    { timeoutMs: providerExchangeTimeoutMs, ...options },
  ).catch((error: unknown) => {
    throw renewalError(error);
  });

  const entries = Object.entries(data.permissions);
  const validScope =
    data.repository_selection === 'selected' &&
    data.repositories?.length === 1 &&
    data.repositories[0]?.id === repositoryId &&
    data.permissions.contents === 'read' &&
    entries.every(([key, level]) => ALLOWED_FETCH_TOKEN_PERMISSIONS.has(key) && level === 'read');

  if (!validScope) {
    await revokeGithubInstallationToken(
      { baseUrl: githubApiBaseUrl, auth: bearerAuth(async () => data.token), send },
      {},
      { timeoutMs: providerExchangeTimeoutMs },
    ).catch(() => undefined);
    throw new ApiError('provider_invalid_response', 502);
  }

  return {
    token: data.token,
    expiresAt: data.expires_at,
    cloneUrl: `https://github.com/${parsedMetadata.data.fullName}.git`,
    permissions: { contents: 'read' as const },
  };
};
