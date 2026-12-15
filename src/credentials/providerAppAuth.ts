import { ApiError } from '@inixiative/api-client';
import type { ApiAuth } from '@inixiative/api-client/operation';
import type { OAuthClient, SigningClient } from '../contracts';
import { githubAppAuth } from '../providers/github/auth/githubAppAuth';

export const providerAppAuth = (provider: string, app?: OAuthClient | SigningClient): ApiAuth => {
  if (provider === 'githubOrganization' && app && 'privateKey' in app) return githubAppAuth(app);
  throw new ApiError('renewal_unsupported', 409);
};
