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

const key = githubOperationSchema.enum['pulls.reviewThreads.read'];

const commentSchema = z.object({
  databaseId: z.number().int().nullable(),
  body: z.string(),
  path: z.string(),
  line: z.number().int().nullable(),
  originalLine: z.number().int().nullable(),
  createdAt: z.string(),
  author: z.object({ login: z.string() }).nullable(),
  commit: z.object({ oid: gitObjectIdSchema }).nullable(),
  originalCommit: z.object({ oid: gitObjectIdSchema }).nullable(),
});

const pageSchema = z.object({
  pageInfo: graphqlPageInfoSchema,
  nodes: z.array(
    z.object({
      isResolved: z.boolean(),
      isOutdated: z.boolean(),
      path: z.string(),
      line: z.number().int().nullable(),
      originalLine: z.number().int().nullable(),
      comments: z.object({ nodes: z.array(commentSchema) }),
    }),
  ),
});

export const fetchGithubPullReviewThreads = makeApiOperation({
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
      'query RepositoryPullReviewThreads($owner: String!, $repository: String!, $number: Int!, $first: Int!, $after: String) { repository(owner: $owner, name: $repository) { pullRequest(number: $number) { reviewThreads(first: $first, after: $after) { pageInfo { hasNextPage endCursor } nodes { isResolved isOutdated path line originalLine comments(first: 50) { nodes { databaseId body path line originalLine createdAt author { login } commit { oid } originalCommit { oid } } } } } } } }',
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
          .object({ pullRequest: z.object({ reviewThreads: pageSchema }).nullable() })
          .nullable(),
      })
      .parse(body).repository?.pullRequest?.reviewThreads;
    if (!page) throw new ApiError('provider_not_found', 404);
    return {
      threads: page.nodes.map((thread) => ({
        isResolved: thread.isResolved,
        isOutdated: thread.isOutdated,
        path: thread.path,
        line: thread.line,
        originalLine: thread.originalLine,
        comments: thread.comments.nodes.map((comment) => ({
          id: comment.databaseId,
          body: comment.body,
          path: comment.path,
          line: comment.line,
          originalLine: comment.originalLine,
          createdAt: comment.createdAt,
          author: comment.author?.login ?? null,
          commitSha: comment.commit?.oid ?? null,
          originalCommitSha: comment.originalCommit?.oid ?? null,
        })),
      })),
      ...cursorPage(page.pageInfo.hasNextPage, page.pageInfo.endCursor),
    };
  },
});
