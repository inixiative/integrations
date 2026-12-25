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
import { githubRequestHeaders } from '../../githubRequestHeaders';
import { fetchGithubMergeChanges } from './fetchGithubMergeChanges';
import { githubRepositoryCoords } from './githubRepositoryCoords';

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
  // Never forced, so GitHub refuses it unless `headSha` still holds everything on the base.
  toRequest: ({ resource, input }) => ({
    path: 'repos/:owner/:repository/git/refs/heads/:base',
    method: 'PATCH',
    params: { ...githubRepositoryCoords(resource.metadata.fullName), base: input.base },
    headers: githubRequestHeaders,
    body: { sha: input.headSha, force: false },
  }),
  parse: ({ body }) => ({
    headSha: z.object({ object: z.object({ sha: gitObjectIdSchema }) }).parse(body).object.sha,
  }),
});
