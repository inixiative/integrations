import { ApiError } from '@inixiative/api-client';
import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { cursorPage } from '../../../../operations/cursorPage';
import { graphqlErrorCode } from '../../../../operations/graphqlErrorCode';
import { graphqlPageInfoSchema } from '../../../../operations/graphqlPageInfoSchema';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import {
  githubInputSchemas,
  githubOperationNames,
  githubOperationSchema,
  gitObjectIdSchema,
  repositoryResourceKind,
} from '../../contracts';
import { githubGraphqlRequest } from './githubGraphqlRequest';

const key = githubOperationSchema.enum['pulls.commits.read'];

const pageSchema = z.object({
  pageInfo: graphqlPageInfoSchema,
  nodes: z.array(
    z.object({
      commit: z.object({
        oid: gitObjectIdSchema,
        message: z.string(),
        authoredDate: z.string().nullable(),
        committedDate: z.string().nullable(),
        author: z.object({ user: z.object({ login: z.string() }).nullable() }).nullable(),
        parents: z.object({ nodes: z.array(z.object({ oid: gitObjectIdSchema })) }),
      }),
    }),
  ),
});

export const fetchGithubPullCommits = makeApiOperation({
  key,
  idempotent: true,
  response: 'graphql',
  errorCode: graphqlErrorCode,
  meta: {
    name: githubOperationNames[key],
    resourceKind: repositoryResourceKind,
    requiredScopes: ['pull_requests:read'],
  },
  input: providerOperationInputSchema(
    ['githubOrganization', 'githubUser'],
    repositoryResourceKind,
    githubInputSchemas[key],
  ),
  toRequest: ({ resource, input, limit }) =>
    githubGraphqlRequest(
      resource.metadata.fullName,
      'query RepositoryPullCommits($owner: String!, $repository: String!, $number: Int!, $first: Int!, $after: String) { repository(owner: $owner, name: $repository) { pullRequest(number: $number) { commits(first: $first, after: $after) { pageInfo { hasNextPage endCursor } nodes { commit { oid message authoredDate committedDate author { user { login } } parents(first: 4) { nodes { oid } } } } } } } }',
      {
        number: input.pullNumber,
        first: limit,
        ...(input.cursor ? { after: input.cursor } : {}),
      },
    ),
  parse: ({ body }) => {
    const page = z
      .object({
        repository: z
          .object({ pullRequest: z.object({ commits: pageSchema }).nullable() })
          .nullable(),
      })
      .parse(body).repository?.pullRequest?.commits;
    if (!page) throw new ApiError('provider_not_found', 404);
    return {
      commits: page.nodes.map(({ commit }) => ({
        sha: commit.oid,
        parents: commit.parents.nodes.map((parent) => parent.oid),
        message: commit.message,
        author: commit.author?.user?.login ?? null,
        authoredAt: commit.authoredDate,
        committedAt: commit.committedDate,
      })),
      ...cursorPage(page.pageInfo.hasNextPage, page.pageInfo.endCursor),
    };
  },
});
