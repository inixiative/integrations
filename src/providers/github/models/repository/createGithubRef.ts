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

const key = githubOperationSchema.enum['refs.create'];

export const createGithubRef = makeApiOperation({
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
    githubRestPostRequest(resource.metadata.fullName, 'git/refs', {
      ref: `refs/heads/${input.branch}`,
      sha: input.objectId,
    }),
  parse: ({ body }) => {
    const parsed = z
      .object({ ref: z.string(), object: z.object({ sha: gitObjectIdSchema }) })
      .parse(body);
    return { ref: parsed.ref, headSha: parsed.object.sha };
  },
});
