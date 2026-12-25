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

const key = githubOperationSchema.enum['pulls.reviews.read'];

const pageSchema = z.object({
  pageInfo: graphqlPageInfoSchema,
  nodes: z.array(
    z.object({
      databaseId: z.number().int().nullable(),
      state: z.string(),
      body: z.string(),
      submittedAt: z.string().nullable(),
      author: z.object({ login: z.string() }).nullable(),
      authorCanPushToRepository: z.boolean(),
      commit: z.object({ oid: gitObjectIdSchema }).nullable(),
    }),
  ),
});

export const fetchGithubPullReviews = makeApiOperation({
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
      'query RepositoryPullReviews($owner: String!, $repository: String!, $number: Int!, $first: Int!, $after: String) { repository(owner: $owner, name: $repository) { pullRequest(number: $number) { reviews(first: $first, after: $after) { pageInfo { hasNextPage endCursor } nodes { databaseId state body submittedAt author { login } authorCanPushToRepository commit { oid } } } } } }',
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
          .object({ pullRequest: z.object({ reviews: pageSchema }).nullable() })
          .nullable(),
      })
      .parse(body).repository?.pullRequest?.reviews;
    if (!page) throw new ApiError('provider_not_found', 404);
    return {
      reviews: page.nodes.map((review) => ({
        id: review.databaseId,
        state: review.state,
        body: review.body,
        submittedAt: review.submittedAt,
        author: review.author?.login ?? null,
        authorCanPush: review.authorCanPushToRepository,
        commitSha: review.commit?.oid ?? null,
      })),
      ...cursorPage(page.pageInfo.hasNextPage, page.pageInfo.endCursor),
    };
  },
});
