import { catalogOperations } from '../../catalog/catalogOperations';
import type { ProviderDefinition } from '../../contracts';
import { githubApiBaseUrl } from './githubApiBaseUrl';
import { githubOrganizationOperations } from './githubOrganizationOperations';
import { githubRepository } from './models/repository/githubRepository';

export const githubOrganizationProvider: ProviderDefinition = {
  key: 'githubOrganization',
  name: 'GitHub organization',
  documentationUrl:
    'https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-as-a-github-app-installation',
  authMethods: ['clientCredentials'],
  integrationFamily: 'github',
  apiBaseUrl: githubApiBaseUrl,
  operations: [...catalogOperations(githubOrganizationOperations), ...githubRepository.events],
  eventResourceExternalId: githubRepository.externalIdOfEvent,
};
