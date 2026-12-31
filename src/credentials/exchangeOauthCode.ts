import { ApiError, type ApiSend } from '@inixiative/api-client';
import type { ApiOperationOptions } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { oauthConfigOf } from '../catalog/oauthConfigOf';
import type { OAuthClient } from '../contracts';
import { providerExchangeTimeoutMs } from './providerExchangeTimeoutMs';
import type { RenewalOwner } from './renewalOwner';
import { requestOauthToken } from './requestOauthToken';

const tokenResponseSchema = z.object({
  access_token: z.string().min(1).max(16000),
  expires_in: z.number().int().positive().max(31536000).optional(),
  refresh_token: z.string().min(1).max(16000).optional(),
  scope: z.string().default(''),
  id_token: z.string().min(1).optional(),
});

const exchangeError = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === 'provider_unreachable' || error.code === 'provider_timeout')
    ? new ApiError(error.code, 502)
    : new ApiError('code_exchange_failed', 502);

export const exchangeOauthCode = async (
  { app, send }: { app: OAuthClient; send?: ApiSend },
  input: RenewalOwner & {
    code: string;
    codeVerifier?: string;
    redirectUri?: string;
  },
  options?: ApiOperationOptions,
) => {
  const owner: RenewalOwner =
    'integrationFamily' in input
      ? { integrationFamily: input.integrationFamily }
      : { provider: input.provider };
  const tokenUrl = z.url().parse(oauthConfigOf(owner)?.tokenUrl);
  const answer = await requestOauthToken(
    { baseUrl: tokenUrl, send },
    {
      encoding: 'form',
      fields: {
        grant_type: 'authorization_code',
        code: input.code,
        client_id: app.clientId,
        client_secret: app.clientSecret,
        ...(input.redirectUri ? { redirect_uri: input.redirectUri } : {}),
        ...(input.codeVerifier ? { code_verifier: input.codeVerifier } : {}),
      },
    },
    { timeoutMs: providerExchangeTimeoutMs, ...options },
  ).catch((error: unknown) => {
    throw exchangeError(error);
  });
  if ('provider' in owner && owner.provider === 'slack' && answer.ok !== true) {
    throw new ApiError('code_exchange_failed', 502);
  }
  const parsed = tokenResponseSchema.safeParse(answer);
  if (!parsed.success) throw new ApiError('code_exchange_failed', 502);
  return {
    accessToken: parsed.data.access_token,
    refreshToken: parsed.data.refresh_token ?? null,
    expiresIn: parsed.data.expires_in ?? null,
    scopes: parsed.data.scope.split(/[ ,]/).filter(Boolean),
    idToken: parsed.data.id_token ?? null,
  };
};
