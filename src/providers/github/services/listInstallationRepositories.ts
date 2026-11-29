import type { ApiClient } from '@inixiative/api-client';
import { ApiError } from '@inixiative/api-client';
import { collectPages, iterateApiPages } from '@inixiative/api-client/http/pagination';
import type { ApiOperationOptions } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { providerResourceLimit } from '../../../contracts';
import { githubPagination } from '../githubPagination';
import { githubRepositoryName } from '../models/repository/githubRepositoryName';
import { listGithubInstallationRepositoryPage } from '../models/repository/listGithubInstallationRepositoryPage';

const totalSchema = z.object({ total_count: z.number().int().min(0) });
const repositoriesSchema = z.array(
  z.object({ id: z.number().int().positive(), full_name: z.string() }),
);

export const listInstallationRepositories = async (
  client: ApiClient,
  options?: ApiOperationOptions,
) => {
  const repositories = repositoriesSchema.parse(
    await collectPages(
      (walk) =>
        iterateApiPages(githubPagination, {
          ...walk,
          keys: { data: 'repositories' },
          fetchPage: (query) => listGithubInstallationRepositoryPage(client, { query }, options),
          onResponse: (response) => {
            if (totalSchema.parse(response).total_count > providerResourceLimit)
              throw new ApiError('too_many_repositories', 409);
          },
        }),
      {},
    ),
  );
  const listed = new Map(
    repositories.map(({ id, full_name }) => [String(id), githubRepositoryName(full_name)]),
  );
  return [...listed].map(([id, fullName]) => ({ id, fullName }));
};
