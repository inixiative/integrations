import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { graphqlErrorCode } from '../../../../operations/graphqlErrorCode';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import {
  githubInputSchemas,
  githubOperationNames,
  githubOperationSchema,
  repositoryResourceKind,
} from '../../contracts';
import { githubGraphqlRequest } from './githubGraphqlRequest';
import { readGithubRepositoryItem } from './readGithubRepositoryItem';

const key = githubOperationSchema.enum['issues.read'];

const issueSchema = z.object({
  number: z.number().int().positive(),
  title: z.string(),
  body: z.string(),
  url: z.string(),
  createdAt: z.string(),
  repository: z.object({ nameWithOwner: z.string() }),
  labels: z.object({ nodes: z.array(z.object({ name: z.string() })) }),
  userContentEdits: z.object({
    totalCount: z.number().int().nonnegative(),
    nodes: z.array(
      z.object({
        editedAt: z.string(),
        deletedAt: z.string().nullable(),
        diff: z.string().nullable(),
      }),
    ),
  }),
  timelineItems: z.object({
    nodes: z.array(
      z.object({
        createdAt: z.string().optional(),
        previousTitle: z.string().optional(),
        currentTitle: z.string().optional(),
      }),
    ),
  }),
});

export const fetchGithubIssue = makeApiOperation({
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
  toRequest: ({ resource, input }) =>
    githubGraphqlRequest(
      resource.metadata.fullName,
      'query RepositoryIssue($owner: String!, $repository: String!, $number: Int!) { repository(owner: $owner, name: $repository) { issue(number: $number) { number title body url createdAt repository { nameWithOwner } labels(first: 50) { nodes { name } } userContentEdits(first: 100) { totalCount nodes { editedAt deletedAt diff } } timelineItems(itemTypes: [RENAMED_TITLE_EVENT], first: 50) { nodes { ... on RenamedTitleEvent { createdAt previousTitle currentTitle } } } } } }',
      { number: input.issueNumber },
    ),
  parse: ({ body }, { resource }) => {
    const raw = readGithubRepositoryItem(
      z.object({ repository: z.object({ issue: issueSchema.nullable() }).nullable() }).parse(body)
        .repository?.issue,
      resource.metadata.fullName,
    );
    return {
      number: raw.number,
      title: raw.title,
      body: raw.body,
      url: raw.url,
      createdAt: raw.createdAt,
      labels: raw.labels.nodes.map((label) => label.name),
      editsTotalCount: raw.userContentEdits.totalCount,
      edits: raw.userContentEdits.nodes,
      titleRenames: raw.timelineItems.nodes.flatMap((event) =>
        event.createdAt && event.previousTitle !== undefined && event.currentTitle !== undefined
          ? [
              {
                createdAt: event.createdAt,
                previousTitle: event.previousTitle,
                currentTitle: event.currentTitle,
              },
            ]
          : [],
      ),
    };
  },
});
