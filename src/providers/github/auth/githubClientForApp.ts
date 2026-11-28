import type { ApiClient } from '@inixiative/api-client';
import type { GithubAppClient } from './githubAppClient';
import { githubAppJwt } from './githubAppJwt';

export const githubClientForApp = async ({ app, send }: GithubAppClient): Promise<ApiClient> => ({
  token: await githubAppJwt(app),
  send,
});
