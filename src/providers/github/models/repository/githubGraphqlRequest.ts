import { githubRequestHeaders } from '../../githubRequestHeaders';
import { githubRepositoryCoords } from './githubRepositoryCoords';

export const githubGraphqlRequest = (
  fullName: string,
  query: string,
  variables: Record<string, unknown>,
) => ({
  path: 'graphql',
  headers: githubRequestHeaders,
  query,
  variables: { ...githubRepositoryCoords(fullName), ...variables },
});
