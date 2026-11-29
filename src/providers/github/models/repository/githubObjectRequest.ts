import type { ApiRequestInput } from '@inixiative/api-client/http';
import { githubRequestHeaders } from '../../githubRequestHeaders';

export const githubObjectRequest = (
  objectKind: 'commits' | 'trees' | 'blobs',
  fullName: string,
  objectId: string,
): ApiRequestInput => {
  const [owner = '', repository = ''] = fullName.split('/');
  return {
    path: `repos/:owner/:repository/git/${objectKind}/:objectId`,
    params: { owner, repository, objectId },
    headers: githubRequestHeaders,
  };
};
