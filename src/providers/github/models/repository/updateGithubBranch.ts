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
import { githubRestPostRequest } from './githubRestPostRequest';

const key = githubOperationSchema.enum['branches.update'];

export const updateGithubBranch = makeApiOperation({
  key,
  idempotent: false,
  response: 'json',
  meta: {
    name: githubOperationNames[key],
    resourceKind: repositoryResourceKind,
    requiredScopes: ['contents:write'],
    callRow: repositoryCallRowDefinitions[key],
  },
  input: providerOperationInputSchema(
    ['githubOrganization', 'githubUser'],
    repositoryResourceKind,
    githubInputSchemas[key],
  ),
  toRequest: ({ resource, input }) =>
    githubRestPostRequest(resource.metadata.fullName, 'merges', {
      base: input.branch,
      head: input.from,
    }),
  // GitHub sends no body when the branch already holds it all, and that is `provider_empty_response`.
  parse: ({ body }) => {
    const { sha, parents } = z
      .object({
        sha: gitObjectIdSchema,
        // The first parent of a merge is the commit it was made on.
        parents: z.tuple([z.object({ sha: gitObjectIdSchema })]).rest(z.unknown()),
      })
      .parse(body);
    return { headSha: sha, previousSha: parents[0].sha };
  },
});
