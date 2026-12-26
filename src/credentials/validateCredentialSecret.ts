import { ApiError } from '@inixiative/api-client';
import { credentialSecretSchema } from '../contracts';

export const validateCredentialSecret = (method: string, secret: unknown, provider: string) => {
  const parsed = credentialSecretSchema.parse(secret);
  if ((method === 'oauth2') !== Boolean(parsed.oauth))
    throw new ApiError('Credential method and OAuth bundle must match', 400);
  if ((method === 'clientCredentials') !== Boolean(parsed.clientCredentials))
    throw new ApiError('Credential method and client credentials must match', 400);
  // why: Antigravity's own program renews its login, with a client it does not hand out.
  if (
    method === 'oauth2' &&
    provider !== 'gemini' &&
    (!parsed.oauth?.clientId || (!parsed.oauth.clientSecret && provider !== 'codex'))
  )
    throw new ApiError('OAuth requires the application client ID and secret', 400);
  if (method === 'oauth2' && provider === 'teams' && !parsed.oauth?.tenantId)
    throw new ApiError('Microsoft OAuth requires a tenant UUID', 400);
  return parsed;
};
