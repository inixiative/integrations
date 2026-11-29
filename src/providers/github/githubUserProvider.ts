import { catalogOperations } from '../../catalog/catalogOperations';
import type { ProviderDefinition } from '../../contracts';
import { githubApiBaseUrl } from './githubApiBaseUrl';
import { githubAccount } from './models/account/githubAccount';
import { githubRepositoryOperations } from './models/repository/githubRepositoryOperations';

export const githubUserProvider: ProviderDefinition = {
  key: 'githubUser',
  name: 'GitHub user',
  documentationUrl:
    'https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-with-a-github-app-on-behalf-of-a-user',
  authMethods: ['integrationFamily', 'bearer'],
  integrationFamily: 'github',
  apiBaseUrl: githubApiBaseUrl,
  operations: [...catalogOperations(githubRepositoryOperations), ...githubAccount.events],
};
