import { Buffer } from 'node:buffer';
import { ApiError } from '@inixiative/api-client';
import {
  type ApiAuth,
  type ApiOperationOptions,
  headerAuth,
} from '@inixiative/api-client/operation';
import { z } from 'zod';
import { findProvider } from '../catalog/findProvider';
import { integrationFamilyDefinition } from '../catalog/integrationFamilyDefinition';
import { oauthConfigOf } from '../catalog/oauthConfigOf';
import {
  type CredentialSecret,
  credentialSecretSchema,
  type IntegrationFamily,
  type OAuthClient,
  type Provider,
  providerSchema,
} from '../contracts';
import { notionVersion } from '../providers/notion/notionVersion';
import { jwtClaims } from '../utils/jwtClaims';
import { CODEX_TOKEN_URL } from './codexTokenUrl';
import type { CredentialClient } from './credentialClient';
import { mintProviderCredential } from './mintProviderCredential';
import { providerExchangeTimeoutMs } from './providerExchangeTimeoutMs';
import { renewalError } from './renewalError';
import type { RenewalOwner } from './renewalOwner';
import { requestOauthToken } from './requestOauthToken';

const secondsUntilJwtExpiry = (token: string) => {
  const exp = z.number().int().positive().safeParse(jwtClaims(token)?.exp);
  if (!exp.success) throw new ApiError('renewal_answer_unreadable', 409);
  return z
    .number()
    .int()
    .positive()
    .max(31536000)
    .parse(exp.data - Math.floor(Date.now() / 1000));
};

const renewalEndpointKey = (owner: RenewalOwner): Provider | IntegrationFamily => {
  if ('integrationFamily' in owner) return owner.integrationFamily;
  const definition = findProvider(owner.provider);
  if (!definition?.integrationFamily || !definition.authMethods.includes('oauth2'))
    return owner.provider;
  return integrationFamilyDefinition(definition.integrationFamily)?.oauth
    ? definition.integrationFamily
    : owner.provider;
};

const ownerTokenUrl = (owner: Provider | IntegrationFamily) => {
  const parsedProvider = providerSchema.safeParse(owner);
  return z
    .url()
    .parse(
      oauthConfigOf(
        parsedProvider.success
          ? { provider: parsedProvider.data }
          : { integrationFamily: owner as IntegrationFamily },
      )?.tokenUrl,
    );
};

type RefreshRequest = {
  tokenUrl: string;
  encoding: 'form' | 'json';
  fields: Record<string, string>;
  headers?: Record<string, string>;
  auth?: ApiAuth;
};

const refreshRequest = (
  provider: Provider | IntegrationFamily,
  secret: CredentialSecret,
  client?: OAuthClient,
): RefreshRequest => {
  if (!secret.oauth) throw new ApiError('renewal_unsupported', 409);
  const { refreshToken, tenantId } = secret.oauth;
  const clientId = client?.clientId ?? secret.oauth.clientId;
  const clientSecret = client?.clientSecret ?? secret.oauth.clientSecret;
  const publicClient = findProvider(providerSchema.safeParse(provider).data)?.publicClientId;
  if (!clientId || (!clientSecret && !publicClient)) throw new ApiError('renewal_unsupported', 409);
  const fields = {
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret ?? '',
  };
  switch (provider) {
    case 'slack':
    case 'github':
    case 'google':
    case 'linear':
      return { tokenUrl: ownerTokenUrl(provider), encoding: 'form', fields };
    case 'teams':
      return {
        tokenUrl: `https://login.microsoftonline.com/${z.uuid().parse(tenantId)}/oauth2/v2.0/token`,
        encoding: 'form',
        fields,
      };
    case 'atlassian':
      return { tokenUrl: ownerTokenUrl(provider), encoding: 'json', fields };
    case 'notion':
      return {
        tokenUrl: 'https://api.notion.com/v1/oauth/token',
        encoding: 'json',
        fields: { grant_type: 'refresh_token', refresh_token: refreshToken },
        headers: { 'Notion-Version': notionVersion },
        auth: headerAuth(
          'Authorization',
          async () => Buffer.from(`${clientId}:${clientSecret}`).toString('base64'),
          { prefix: 'Basic ' },
        ),
      };
    case 'codex':
      return {
        tokenUrl: CODEX_TOKEN_URL,
        encoding: 'json',
        fields: {
          client_id: clientId,
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          scope: 'openid profile email',
        },
      };
    case 'grok':
      return {
        tokenUrl: 'https://auth.x.ai/oauth2/token',
        encoding: 'form',
        fields: {
          client_id: clientId,
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
        },
      };
    default:
      throw new ApiError('renewal_unsupported', 409);
  }
};

const refreshedSecret = (
  provider: Provider | IntegrationFamily,
  secret: CredentialSecret,
  data: Record<string, unknown>,
) => {
  if (data.error || (provider === 'slack' && data.ok !== true))
    throw new ApiError(
      data.error === 'ratelimited' ? 'renewal_temporarily_unavailable' : 'renewal_rejected',
      data.error === 'ratelimited' ? 503 : 409,
    );
  const refreshToken = secret.oauth?.refreshToken;
  const refreshed = credentialSecretSchema.safeParse({
    token: data.access_token,
    oauth: {
      ...secret.oauth,
      refreshToken: data.refresh_token ?? refreshToken,
      ...(typeof data.id_token === 'string' ? { idToken: data.id_token } : {}),
    },
  });
  if (!refreshed.success) throw new ApiError('renewal_answer_unreadable', 409);
  if (
    [
      'slack',
      'linear',
      'atlassian',
      'jira',
      'confluence',
      'notion',
      'codex',
      'grok',
      'github',
    ].includes(provider) &&
    !data.refresh_token
  )
    throw new ApiError('renewal_answer_unreadable', 409);
  const expiresIn =
    provider === 'notion' && data.expires_in === undefined
      ? null
      : provider === 'codex' && data.expires_in === undefined
        ? secondsUntilJwtExpiry(refreshed.data.token)
        : z.number().int().positive().max(31536000).safeParse(data.expires_in).data;
  if (expiresIn === undefined) throw new ApiError('renewal_answer_unreadable', 409);
  return { secret: refreshed.data, expiresIn };
};

export const refreshProviderCredential = async (
  client: CredentialClient,
  { secret: value, ...owner }: RenewalOwner & { secret: unknown },
  options?: ApiOperationOptions,
) => {
  const secret = credentialSecretSchema.parse(value);
  const provider = renewalEndpointKey(owner);
  if (secret.clientCredentials)
    return await mintProviderCredential(
      client,
      { provider, clientCredentials: secret.clientCredentials },
      options,
    );
  if ('provider' in owner && findProvider(owner.provider)?.renewedByOwnProgram) {
    if (!client.refreshWithOwnProgram) throw new ApiError('renewal_unsupported', 409);
    return await client.refreshWithOwnProgram({ provider: owner.provider, secret });
  }
  const { tokenUrl, auth, ...request } = refreshRequest(provider, secret, client.app);
  const data = await requestOauthToken({ baseUrl: tokenUrl, auth, send: client.send }, request, {
    timeoutMs: providerExchangeTimeoutMs,
    ...options,
  }).catch((error: unknown) => {
    throw renewalError(error);
  });
  try {
    return refreshedSecret(provider, secret, data);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('renewal_answer_unreadable', 409);
  }
};
