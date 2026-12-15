import type { ApiRequestInput } from '@inixiative/api-client/http';
import { githubRequestHeaders } from '../../githubRequestHeaders';
import { githubRepositoryCoords } from './githubRepositoryCoords';

export const githubRestPostRequest = (
  fullName: string,
  suffix: string,
  body: Record<string, unknown>,
): ApiRequestInput => ({
  path: `repos/:owner/:repository/${suffix}`,
  method: 'POST',
  params: githubRepositoryCoords(fullName),
  headers: githubRequestHeaders,
  body,
});
