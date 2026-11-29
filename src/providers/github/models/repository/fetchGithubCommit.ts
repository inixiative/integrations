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
import { githubObjectRequest } from './githubObjectRequest';
import { readGithubObjectIdentity } from './readGithubObjectIdentity';

const key = githubOperationSchema.enum['commits.read'];
const commitSchema = z.object({
  sha: gitObjectIdSchema,
  tree: z.object({ sha: gitObjectIdSchema }),
});

export const fetchGithubCommit = makeApiOperation({
  key,
  idempotent: true,
  response: 'json',
  meta: {
    name: githubOperationNames[key],
    resourceKind: repositoryResourceKind,
    requiredScopes: ['contents:read'],
  },
  input: providerOperationInputSchema(
    ['githubOrganization', 'githubUser'],
    repositoryResourceKind,
    githubInputSchemas[key],
  ),
  toRequest: ({ resource, input }) =>
    githubObjectRequest('commits', resource.metadata.fullName, input.objectId),
  parse: ({ body }, { input }) =>
    commitSchema.parse(readGithubObjectIdentity(body, input.objectId)),
});
