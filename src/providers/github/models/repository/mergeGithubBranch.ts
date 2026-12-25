import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import {
  githubInputSchemas,
  githubOperationNames,
  githubOperationSchema,
  gitObjectIdSchema,
  repositoryCallRowDefinitions,
  repositoryResourceKind,
} from '../../contracts';
import { fetchGithubMergeChanges } from './fetchGithubMergeChanges';
import { githubRestPostRequest } from './githubRestPostRequest';

const key = githubOperationSchema.enum['branches.merge'];

export const mergeGithubBranch = makeApiOperation({
  key,
  idempotent: false,
  response: 'json',
  meta: {
    name: githubOperationNames[key],
    resourceKind: repositoryResourceKind,
    requiredScopes: ['contents:write'],
    callRow: repositoryCallRowDefinitions[key],
    changes: {
      operation: githubOperationSchema.enum['commits.create'],
      fetch: fetchGithubMergeChanges,
    },
  },
  input: providerOperationInputSchema(
    ['githubOrganization', 'githubUser'],
    repositoryResourceKind,
    githubInputSchemas[key],
  ),
  toRequest: ({ resource, input }) =>
    githubRestPostRequest(resource.metadata.fullName, 'merges', {
      head: input.head,
      base: input.base,
      ...(input.message !== undefined ? { commit_message: input.message } : {}),
    }),
  // GitHub sends no body when the base already holds the branch, and that is `provider_empty_response`.
  parse: ({ body }) => ({
    mergeCommitSha: z.object({ sha: gitObjectIdSchema }).parse(body).sha,
  }),
});
