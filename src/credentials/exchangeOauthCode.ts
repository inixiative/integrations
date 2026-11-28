import type { ApiSend } from '@inixiative/api-client';
import { ApiError } from '@inixiative/api-client';
import { readApiJson } from '@inixiative/api-client/http';
import { z } from 'zod';
import { integrationFamilyDefinition } from '../catalog/integrationFamilyDefinition';
import type { IntegrationFamily, OAuthClient } from '../contracts';

const tokenResponseSchema = z.object({
  access_token: z.string().min(1).max(16000),
  expires_in: z.number().int().positive().max(31536000).optional(),
  refresh_token: z.string().min(1).max(16000).optional(),
  scope: z.string().default(''),
  id_token: z.string().min(1).optional(),
});

export const exchangeOauthCode = async (
  { app, send = fetch }: { app: OAuthClient; send?: ApiSend },
  input: {
    integrationFamily: IntegrationFamily;
    code: string;
    codeVerifier?: string;
    redirectUri?: string;
  },
) => {
  const tokenUrl = z
    .url()
    .parse(integrationFamilyDefinition(input.integrationFamily)?.oauth?.tokenUrl);
  let response: Response;
  try {
    response = await send(
      new Request(tokenUrl, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code: input.code,
          client_id: app.clientId,
          client_secret: app.clientSecret,
          ...(input.redirectUri ? { redirect_uri: input.redirectUri } : {}),
          ...(input.codeVerifier ? { code_verifier: input.codeVerifier } : {}),
        }).toString(),
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      }),
    );
  } catch {
    throw new ApiError('provider_unreachable', 502);
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new ApiError('code_exchange_failed', 502);
  }
  const parsed = tokenResponseSchema.safeParse(
    await readApiJson(response, { remainingBytes: 128 * 1024 }).catch(() => null),
  );
  if (!parsed.success) throw new ApiError('code_exchange_failed', 502);
  return {
    accessToken: parsed.data.access_token,
    refreshToken: parsed.data.refresh_token ?? null,
    expiresIn: parsed.data.expires_in ?? null,
    scopes: parsed.data.scope.split(/[ ,]/).filter(Boolean),
    idToken: parsed.data.id_token ?? null,
  };
};
