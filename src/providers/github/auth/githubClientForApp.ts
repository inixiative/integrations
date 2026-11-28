import type { ApiClient } from '@inixiative/api-client';
import type { GithubAppClient } from './githubAppClient';
import { githubAppJwt } from './githubAppJwt';

export const githubClientForApp = async ({
  app,
  ...client
}: GithubAppClient): Promise<ApiClient> => ({ ...client, token: await githubAppJwt(app) });
