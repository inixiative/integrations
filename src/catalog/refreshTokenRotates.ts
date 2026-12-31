import type { IntegrationFamily, Provider } from '../contracts';
import { findProvider } from './findProvider';
import { oauthConfigOf } from './oauthConfigOf';

export const refreshTokenRotates = (
  owner: { provider: Provider } | { integrationFamily: IntegrationFamily },
) => {
  // why: an unknown refresh outcome may have spent a rotating token, so only a non-rotating one is safe to retry.
  const oauth = oauthConfigOf(owner);
  if (oauth) return oauth.refreshTokenRotates;
  return 'provider' in owner ? (findProvider(owner.provider)?.refreshTokenRotates ?? true) : true;
};
