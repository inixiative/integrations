import type { OAuthClient } from '../../../contracts';
import { buildOauthAuthorizeUrl } from '../../../credentials/buildOauthAuthorizeUrl';

export const githubUserAuthorizeUrl = (app: Pick<OAuthClient, 'clientId'>, state: string) =>
  buildOauthAuthorizeUrl({
    integrationFamily: 'github',
    clientId: app.clientId,
    state,
    omitResponseType: true,
  });
