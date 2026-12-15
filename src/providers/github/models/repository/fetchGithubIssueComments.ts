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
  repositoryResourceKind,
} from '../../contracts';
import { githubGraphqlRequest } from './githubGraphqlRequest';
import { readGithubRepositoryItem } from './readGithubRepositoryItem';

const key = githubOperationSchema.enum['issues.comments.read'];

const pageSchema = z.object({
  pageInfo: graphqlPageInfoSchema,
  nodes: z.array(
    z.object({
      databaseId: z.number().int().nullable(),
      body: z.string(),
      createdAt: z.string(),
      author: z.object({ login: z.string() }).nullable(),
    }),
  ),
});

export const fetchGithubIssueComments = makeApiOperation({
  key,
  idempotent: true,
  response: 'graphql',
  errorCode: graphqlErrorCode,
  meta: {
    name: githubOperationNames[key],
    resourceKind: repositoryResourceKind,
    requiredScopes: ['issues:read'],
  },
  input: providerOperationInputSchema(
    ['githubOrganization', 'githubUser'],
    repositoryResourceKind,
    githubInputSchemas[key],
  ),
  toRequest: ({ resource, input, limit }) =>
    githubGraphqlRequest(
      resource.metadata.fullName,
      'query RepositoryIssueComments($owner: String!, $repository: String!, $number: Int!, $first: Int!, $after: String) { repository(owner: $owner, name: $repository) { issueOrPullRequest(number: $number) { ... on Issue { repository { nameWithOwner } comments(first: $first, after: $after) { pageInfo { hasNextPage endCursor } nodes { databaseId body createdAt author { login } } } } ... on PullRequest { repository { nameWithOwner } comments(first: $first, after: $after) { pageInfo { hasNextPage endCursor } nodes { databaseId body createdAt author { login } } } } } } }',
      {
        number: input.issueNumber,
        first: limit,
        ...(input.cursor ? { after: input.cursor } : {}),
      },
    ),
  parse: ({ body }, { resource }) => {
    const target = readGithubRepositoryItem(
      z
        .object({
          repository: z
            .object({
              issueOrPullRequest: z
                .object({
                  repository: z.object({ nameWithOwner: z.string() }),
                  comments: pageSchema,
                })
                .nullable(),
            })
            .nullable(),
        })
        .parse(body).repository?.issueOrPullRequest,
      resource.metadata.fullName,
    );
    const page = target.comments;
    return {
      comments: page.nodes.map((comment) => ({
        id: comment.databaseId,
        body: comment.body,
        createdAt: comment.createdAt,
        author: comment.author?.login ?? null,
      })),
      ...cursorPage(page.pageInfo.hasNextPage, page.pageInfo.endCursor),
    };
  },
});
