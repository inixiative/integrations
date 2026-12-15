import { makeApiOperation } from '@inixiative/api-client/operation';
import {
  githubInputSchemas,
  githubOperationNames,
  githubOperationSchema,
  repositoryResourceKind,
} from '@inixiative/signet/contracts';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { githubCommitSchema, githubRestPostRequest } from './githubRepositoryRequest';

const key = githubOperationSchema.enum['commits.create'];

export const createGithubCommit = makeApiOperation({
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
    githubRestPostRequest(resource.metadata.fullName, 'git/commits', {
      message: input.message,
      tree: input.tree,
      parents: input.parents,
    }),
  parse: ({ body }) => githubCommitSchema.parse(body),
});
