import { ApiError } from '@inixiative/api-client';
import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { graphqlErrorCode } from '../../../../operations/graphqlErrorCode';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import {
  githubInputSchemas,
  githubOperationNames,
  githubOperationSchema,
  gitObjectIdSchema,
  repositoryResourceKind,
} from '../../contracts';
import { githubGraphqlRequest } from './githubGraphqlRequest';

const key = githubOperationSchema.enum['pulls.read'];

const pullSchema = z.object({
  number: z.number().int().positive(),
  title: z.string(),
  body: z.string(),
  state: z.string(),
  isDraft: z.boolean(),
  url: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  mergedAt: z.string().nullable(),
  closedAt: z.string().nullable(),
  baseRefName: z.string(),
  headRefName: z.string(),
  baseRefOid: gitObjectIdSchema.nullable(),
  headRefOid: gitObjectIdSchema.nullable(),
  mergeCommit: z.object({ oid: gitObjectIdSchema }).nullable(),
  author: z.object({ login: z.string() }).nullable(),
  closingIssuesReferences: z.object({
    nodes: z.array(
      z.object({
        number: z.number().int().positive(),
        repository: z.object({ nameWithOwner: z.string() }),
      }),
    ),
  }),
  timelineItems: z.object({
    nodes: z.array(
      z.object({
        createdAt: z.string().optional(),
        actor: z.object({ login: z.string() }).nullable().optional(),
        beforeCommit: z.object({ oid: gitObjectIdSchema }).nullable().optional(),
        afterCommit: z.object({ oid: gitObjectIdSchema }).nullable().optional(),
      }),
    ),
  }),
});

export const fetchGithubPull = makeApiOperation({
  key,
  idempotent: true,
  response: 'graphql',
  errorCode: graphqlErrorCode,
  meta: {
    name: githubOperationNames[key],
    resourceKind: repositoryResourceKind,
    requiredScopes: ['pull_requests:read', 'issues:read'],
  },
  input: providerOperationInputSchema(
    ['githubOrganization', 'githubUser'],
    repositoryResourceKind,
    githubInputSchemas[key],
  ),
  toRequest: ({ resource, input }) =>
    githubGraphqlRequest(
      resource.metadata.fullName,
      'query RepositoryPull($owner: String!, $repository: String!, $number: Int!) { repository(owner: $owner, name: $repository) { pullRequest(number: $number) { number title body state isDraft url createdAt updatedAt mergedAt closedAt baseRefName headRefName baseRefOid headRefOid mergeCommit { oid } author { login } closingIssuesReferences(first: 50) { nodes { number repository { nameWithOwner } } } timelineItems(itemTypes: [HEAD_REF_FORCE_PUSHED_EVENT], first: 50) { nodes { ... on HeadRefForcePushedEvent { createdAt actor { login } beforeCommit { oid } afterCommit { oid } } } } } } }',
      { number: input.pullNumber },
    ),
  parse: ({ body }, { resource }) => {
    const raw = z
      .object({ repository: z.object({ pullRequest: pullSchema.nullable() }).nullable() })
      .parse(body).repository?.pullRequest;
    if (!raw) throw new ApiError('provider_not_found', 404);
    const own = resource.metadata.fullName;
    return {
      number: raw.number,
      title: raw.title,
      body: raw.body,
      state: raw.state.toLowerCase(),
      draft: raw.isDraft,
      url: raw.url,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      mergedAt: raw.mergedAt,
      closedAt: raw.closedAt,
      baseRefName: raw.baseRefName,
      headRefName: raw.headRefName,
      baseSha: raw.baseRefOid,
      headSha: raw.headRefOid,
      mergeCommitSha: raw.mergeCommit?.oid ?? null,
      author: raw.author?.login ?? null,
      closingIssues: [
        ...new Set(
          raw.closingIssuesReferences.nodes
            .filter((node) => node.repository.nameWithOwner.toLowerCase() === own)
            .map((node) => node.number),
        ),
      ],
      forcePushes: raw.timelineItems.nodes.flatMap((event) =>
        event.createdAt
          ? [
              {
                createdAt: event.createdAt,
                actor: event.actor?.login ?? null,
                beforeSha: event.beforeCommit?.oid ?? null,
                afterSha: event.afterCommit?.oid ?? null,
              },
            ]
          : [],
      ),
    };
  },
});
