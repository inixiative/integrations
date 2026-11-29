import type { ApiClient } from '@inixiative/api-client';
import { ApiError } from '@inixiative/api-client';
import { collectPages, iterateApiPages } from '@inixiative/api-client/http/pagination';
import type { ApiOperationOptions } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { providerResourceLimit } from '../../../contracts';
import { listGithubUserInstallationPage } from '../auth/listGithubUserInstallationPage';
import { githubPagination } from '../githubPagination';
import { githubRepositoryName } from '../models/repository/githubRepositoryName';
import { listGithubUserInstallationRepositoryPage } from '../models/repository/listGithubUserInstallationRepositoryPage';

const installationsSchema = z.array(z.object({ id: z.number().int().positive() }));
const repositoriesSchema = z.array(
  z.object({ id: z.number().int().positive(), full_name: z.string() }),
);

// why: a GitHub App user token reaches only repositories in the App's installations the user sees.
export const listUserRepositories = async (client: ApiClient, options?: ApiOperationOptions) => {
  const installations = installationsSchema.parse(
    await collectPages(
      (walk) =>
        iterateApiPages(githubPagination, {
          ...walk,
          keys: { data: 'installations' },
          fetchPage: (query) => listGithubUserInstallationPage(client, { query }, options),
        }),
      {},
    ),
  );
  const listed = new Map<string, string>();
  for (const installation of installations) {
    const repositories = repositoriesSchema.parse(
      await collectPages(
        (walk) =>
          iterateApiPages(githubPagination, {
            ...walk,
            keys: { data: 'repositories' },
            fetchPage: (query) =>
              listGithubUserInstallationRepositoryPage(
                client,
                { installationId: installation.id, query },
                options,
              ),
          }),
        {},
      ),
    );
    for (const repository of repositories)
      listed.set(String(repository.id), githubRepositoryName(repository.full_name));
    if (listed.size > providerResourceLimit) throw new ApiError('too_many_repositories', 409);
  }
  return [...listed].map(([id, fullName]) => ({ id, fullName }));
};
