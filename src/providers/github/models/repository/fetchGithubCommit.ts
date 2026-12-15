import { makeApiOperation } from '@inixiative/api-client/operation';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import {
  githubInputSchemas,
  githubOperationNames,
  githubOperationSchema,
  repositoryCallRowDefinitions,
  repositoryResourceKind,
} from '../../contracts';
import { githubCommitSchema } from './githubCommitSchema';
import { githubObjectRequest } from './githubObjectRequest';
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
    callRow: repositoryCallRowDefinitions[key],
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
