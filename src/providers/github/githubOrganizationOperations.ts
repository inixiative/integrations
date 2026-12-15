import { defineApiOperations } from '@inixiative/api-client/operation';
import { createGithubFetchToken } from './models/repository/createGithubFetchToken';
import { githubRepositoryOperations } from './models/repository/githubRepositoryOperations';

export const githubOrganizationOperations = defineApiOperations({
  ...githubRepositoryOperations,
  'git.fetchToken.create': createGithubFetchToken,
});
