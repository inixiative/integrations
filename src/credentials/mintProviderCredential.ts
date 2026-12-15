import { ApiError } from '@inixiative/api-client';
import type { ApiOperationOptions } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { type CredentialSecret, credentialSecretSchema } from '../contracts';
import { createGithubInstallationToken } from '../providers/github/auth/createGithubInstallationToken';
import type { githubInstallationTokenSchema } from '../providers/github/auth/githubInstallationTokenSchema';
import { githubPermissionScopes } from '../providers/github/auth/githubPermissionScopes';
import { githubApiBaseUrl } from '../providers/github/githubApiBaseUrl';
import type { CredentialClient } from './credentialClient';
import { providerAppAuth } from './providerAppAuth';
import { providerExchangeTimeoutMs } from './providerExchangeTimeoutMs';
import { renewalError } from './renewalError';

type ClientCredentials = NonNullable<CredentialSecret['clientCredentials']>;
type InstallationTokenResponse = z.infer<typeof githubInstallationTokenSchema>;

const mintedSecret = (clientCredentials: ClientCredentials, data: InstallationTokenResponse) => {
  const expiresIn = z
    .number()
    .int()
    .positive()
    .max(31536000)
    .safeParse(Math.floor((Date.parse(data.expires_at) - Date.now()) / 1000));
  if (!expiresIn.success) throw new ApiError('renewal_answer_unreadable', 409);
  return {
    secret: credentialSecretSchema.parse({ token: data.token, clientCredentials }),
    expiresIn: expiresIn.data,
    scopes: githubPermissionScopes(data.permissions),
  };
};

export const mintProviderCredential = async (
  { app, send }: CredentialClient,
  { provider, clientCredentials }: { provider: string; clientCredentials: ClientCredentials },
  options?: ApiOperationOptions,
) => {
  const installationId = clientCredentials.subjectId;
  if (!installationId) throw new ApiError('renewal_unsupported', 409);
  const auth = providerAppAuth(provider, app);
  const data = await createGithubInstallationToken(
    { baseUrl: githubApiBaseUrl, auth, send },
    { installationId },
    { timeoutMs: providerExchangeTimeoutMs, ...options },
  ).catch((error: unknown) => {
    throw renewalError(error);
  });
  return mintedSecret(clientCredentials, data);
};
