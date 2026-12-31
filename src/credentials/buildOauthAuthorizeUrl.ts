import { z } from 'zod';
import { findProvider } from '../catalog/findProvider';
import { oauthConfigOf } from '../catalog/oauthConfigOf';
import type { IntegrationFamily, Provider } from '../contracts';

export type OAuthAuthorizeInput = (
  | { integrationFamily: IntegrationFamily; products?: readonly Provider[] }
  | { provider: Provider }
) & {
  clientId: string;
  redirectUri?: string;
  state: string;
  codeChallenge?: string;
  scopes?: readonly string[];
  extraParams?: Record<string, string | undefined>;
  omitResponseType?: boolean;
};

export const buildOauthAuthorizeUrl = (input: OAuthAuthorizeInput): string => {
  const oauth = oauthConfigOf(
    'integrationFamily' in input
      ? { integrationFamily: input.integrationFamily }
      : { provider: input.provider },
  );
  const url = new URL(z.url().parse(oauth?.authorizeUrl));
  const defaultScopes =
    'integrationFamily' in input
      ? (input.products ?? []).flatMap((product) => findProvider(product)?.oauthScopes ?? [])
      : (findProvider(input.provider)?.oauthScopes ?? []);
  const scopes = [...new Set(input.scopes ?? defaultScopes)].filter(Boolean);

  url.searchParams.set('client_id', input.clientId);
  if (input.redirectUri) url.searchParams.set('redirect_uri', input.redirectUri);
  if (!input.omitResponseType) url.searchParams.set('response_type', 'code');
  if (scopes.length > 0) {
    url.searchParams.set('scope', scopes.join(oauth?.scopeSeparator ?? ' '));
  }
  url.searchParams.set('state', input.state);
  if (input.codeChallenge) {
    url.searchParams.set('code_challenge', input.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
  }
  for (const [key, value] of Object.entries(input.extraParams ?? {})) {
    if (value !== undefined) url.searchParams.set(key, value);
  }
  return url.toString();
};
