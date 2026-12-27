import { ApiError } from '@inixiative/api-client';
import {
  type ApiAuth,
  type ApiTokenSource,
  bearerAuth,
  headerAuth,
} from '@inixiative/api-client/operation';
import { acceptedCredentialMethods } from '../catalog/acceptedCredentialMethods';
import { type CredentialMethod, credentialSecretSchema, type Provider } from '../contracts';

const apiKeyHeaders: Partial<Record<Provider, { name: string; prefix?: string }>> = {
  discord: { name: 'Authorization', prefix: 'Bot ' },
  anthropic: { name: 'x-api-key' },
  geminiApi: { name: 'x-goog-api-key' },
  openai: { name: 'Authorization', prefix: 'Bearer ' },
  xai: { name: 'Authorization', prefix: 'Bearer ' },
  litellm: { name: 'Authorization', prefix: 'Bearer ' },
};

export const credentialAuth = ({
  provider,
  method,
  token,
}: {
  provider: Provider;
  method: CredentialMethod;
  token: ApiTokenSource;
}): ApiAuth => {
  if (!acceptedCredentialMethods(provider).includes(method))
    throw new ApiError('unsupported_authentication', 400);
  // why: the token becomes a header value, so a line break in it would add a header of its own.
  const checked = async () => {
    const parsed = credentialSecretSchema.shape.token.safeParse(await token());
    if (!parsed.success) throw new ApiError('unsupported_authentication', 400);
    return parsed.data;
  };
  if (method !== 'apiKey') return bearerAuth(checked);
  const header = apiKeyHeaders[provider] ?? { name: 'Authorization' };
  return headerAuth(header.name, checked, { prefix: header.prefix });
};
