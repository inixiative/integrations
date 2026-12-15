import { ApiError } from '@inixiative/api-client';
import type { GraphqlError } from '@inixiative/api-client/graphql';
import type { ApiRequestInput } from '@inixiative/api-client/http';
import { gitObjectIdSchema } from '@inixiative/signet/contracts';
import { z } from 'zod';
import { githubRequestHeaders } from '../../githubRequestHeaders';

export const githubCommitSchema = z.object({
  sha: gitObjectIdSchema,
  tree: z.object({ sha: gitObjectIdSchema }),
});

export const githubRepositoryCoords = (fullName: string) => {
  const slash = fullName.indexOf('/');
  return { owner: fullName.slice(0, slash), repository: fullName.slice(slash + 1) };
};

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

export const githubGraphqlErrorCode = ({ message, extensions }: GraphqlError) => {
  const kind = `${extensions?.type ?? ''} ${extensions?.code ?? ''}`.toLowerCase();
  if (kind.includes('not_found') || /could not resolve to/i.test(message ?? ''))
    return 'provider_not_found';
  if (kind.includes('rate_limit') || /rate limit/i.test(message ?? ''))
    return 'provider_rate_limited';
  if (kind.includes('forbidden')) return 'provider_access_denied';
  if (kind.includes('unauthorized') || kind.includes('authentication'))
    return 'provider_authentication_expired';
  return 'provider_failed';
};

export const readGithubRepositoryItem = <T extends { repository: { nameWithOwner: string } }>(
  item: T | null | undefined,
  fullName: string,
): T => {
  if (!item || item.repository.nameWithOwner.toLowerCase() !== fullName)
    throw new ApiError('provider_not_found', 404);
  return item;
};
