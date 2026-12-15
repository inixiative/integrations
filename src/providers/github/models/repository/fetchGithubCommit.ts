import { makeApiOperation } from '@inixiative/api-client/operation';
import {
  githubInputSchemas,
  githubOperationNames,
  githubOperationSchema,
  repositoryResourceKind,
} from '@inixiative/signet/contracts';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { githubObjectRequest } from './githubObjectRequest';
import { githubCommitSchema } from './githubRepositoryRequest';
import { readGithubObjectIdentity } from './readGithubObjectIdentity';

const key = githubOperationSchema.enum['commits.read'];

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
    githubCommitSchema.parse(readGithubObjectIdentity(body, input.objectId)),
});
