import { findProvider } from '../../../catalog/findProvider';
import type { Provider } from '../../../contracts';
import { buildOauthAuthorizeUrl } from '../../../credentials/buildOauthAuthorizeUrl';

export const buildGoogleAuthorizationUrl = (input: {
  clientId: string;
  redirectUri: string;
  products: Provider[];
  state: string;
  codeChallenge: string;
  loginHint?: string;
}) =>
  buildOauthAuthorizeUrl({
    integrationFamily: 'google',
    clientId: input.clientId,
    redirectUri: input.redirectUri,
    state: input.state,
    codeChallenge: input.codeChallenge,
    scopes: [
      ...input.products.flatMap((product) => findProvider(product)?.oauthScopes ?? []),
      'openid',
      'email',
    ],
    extraParams: {
      access_type: 'offline',
      include_granted_scopes: 'true',
      prompt: 'consent',
      login_hint: input.loginHint,
    },
  });
