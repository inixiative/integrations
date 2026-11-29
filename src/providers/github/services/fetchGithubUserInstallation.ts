import type { ApiClient } from '@inixiative/api-client';
import { iterateApiPages } from '@inixiative/api-client/http/pagination';
import type { ApiOperationOptions } from '@inixiative/api-client/operation';
import { githubInstallationSchema } from '../auth/githubInstallationSchema';
import { listGithubUserInstallationPage } from '../auth/listGithubUserInstallationPage';
import { githubPagination } from '../githubPagination';

export const fetchGithubUserInstallation = async (
  client: ApiClient,
  { installationId }: { installationId: string },
  options?: ApiOperationOptions,
) => {
  const pages = iterateApiPages(githubPagination, {
    keys: { data: 'installations' },
    maxPages: 10,
    fetchPage: (query) => listGithubUserInstallationPage(client, { query }, options),
  });
  for await (const { items } of pages)
    for (const candidate of items) {
      const installation = githubInstallationSchema.safeParse(candidate);
      if (installation.success && String(installation.data.id) === installationId)
        return installation.data;
    }
  return null;
};
