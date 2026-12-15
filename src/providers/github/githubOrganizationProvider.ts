import { githubOperationNames, repositoryResourceKind } from '@inixiative/signet/contracts';
import { catalogOperations } from '../../catalog/catalogOperations';
import { declaredOperations } from '../../catalog/declaredOperations';
import type { ProviderDefinition } from '../../contracts';
import { githubApiBaseUrl } from './githubApiBaseUrl';
import { githubRepository } from './models/repository/githubRepository';
import { githubRepositoryOperations } from './models/repository/githubRepositoryOperations';

export const githubOrganizationProvider: ProviderDefinition = {
  key: 'githubOrganization',
  name: 'GitHub organization',
  documentationUrl:
    'https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-as-a-github-app-installation',
  authMethods: ['clientCredentials'],
  integrationFamily: 'github',
  apiBaseUrl: githubApiBaseUrl,
  operations: [
    ...catalogOperations(githubRepositoryOperations),
    ...declaredOperations(
      { 'git.fetchToken.create': githubOperationNames['git.fetchToken.create'] },
      repositoryResourceKind,
      ['contents:read'],
    ),
    ...githubRepository.events,
  ],
  eventResourceExternalId: githubRepository.externalIdOfEvent,
};
