import { makeApiOperation } from '@inixiative/api-client/operation';
import {
  githubInputSchemas,
  githubOperationNames,
  githubOperationSchema,
  gitObjectIdSchema,
  repositoryResourceKind,
} from '@inixiative/signet/contracts';
import { z } from 'zod';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { githubRestPostRequest } from './githubRepositoryRequest';

const key = githubOperationSchema.enum['trees.create'];

export const createGithubTree = makeApiOperation({
  key,
  idempotent: false,
  response: 'json',
  meta: {
    name: githubOperationNames[key],
    resourceKind: repositoryResourceKind,
    requiredScopes: ['contents:write'],
  },
  input: providerOperationInputSchema(
    ['githubOrganization', 'githubUser'],
    repositoryResourceKind,
    githubInputSchemas[key],
  ),
  toRequest: ({ resource, input }) =>
    githubRestPostRequest(resource.metadata.fullName, 'git/trees', {
      base_tree: input.baseTree,
      tree: input.treeEntries.map((entry) => ({
        path: entry.path,
        mode: entry.mode,
        type: 'blob',
        ...(entry.content === null ? { sha: null } : { content: entry.content }),
      })),
    }),
  parse: ({ body }) => z.object({ sha: gitObjectIdSchema }).parse(body),
});
