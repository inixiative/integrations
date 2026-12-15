import type { ApiRequestInput } from '@inixiative/api-client/http';
import { githubRequestHeaders } from '../../githubRequestHeaders';
import { githubRepositoryCoords } from './githubRepositoryRequest';

export const githubObjectRequest = (
  objectKind: 'commits' | 'trees' | 'blobs',
  fullName: string,
  objectId: string,
): ApiRequestInput => ({
  path: `repos/:owner/:repository/git/${objectKind}/:objectId`,
  params: { ...githubRepositoryCoords(fullName), objectId },
  headers: githubRequestHeaders,
});
