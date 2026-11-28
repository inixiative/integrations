import { ApiError } from '@inixiative/api-client';
import { requestGithub } from '../requestGithub';
import type { GithubAppClient } from './githubAppClient';
import { githubClientForApp } from './githubClientForApp';
import { githubInstallationSchema } from './githubInstallationSchema';

export const fetchGithubAppInstallation = async (
  appClient: GithubAppClient,
  { installationId }: { installationId: string },
) => {
  try {
    return githubInstallationSchema.parse(
      await requestGithub(await githubClientForApp(appClient), {
        path: `/app/installations/${encodeURIComponent(installationId)}`,
      }),
    );
  } catch (error) {
    if (error instanceof ApiError && error.code === 'provider_not_found') return null;
    throw error;
  }
};
