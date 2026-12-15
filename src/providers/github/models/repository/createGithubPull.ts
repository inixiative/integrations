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

const key = githubOperationSchema.enum['pulls.create'];

export const createGithubPull = makeApiOperation({
  key,
  idempotent: false,
  response: 'json',
  meta: {
    name: githubOperationNames[key],
    resourceKind: repositoryResourceKind,
    requiredScopes: ['pull_requests:write'],
    callRow: repositoryCallRowDefinitions[key],
  },
  input: providerOperationInputSchema(
    ['githubOrganization', 'githubUser'],
    repositoryResourceKind,
    githubInputSchemas[key],
  ),
  toRequest: ({ resource, input }) =>
    githubRestPostRequest(resource.metadata.fullName, 'pulls', {
      title: input.title,
      ...(input.body !== undefined ? { body: input.body } : {}),
      head: input.head,
      base: input.base,
      ...(input.draft !== undefined ? { draft: input.draft } : {}),
    }),
  parse: ({ body }) => {
    const parsed = z
      .object({
        number: z.number().int().positive(),
        html_url: z.string(),
        state: z.string(),
        draft: z.boolean().optional(),
        head: z.object({ sha: gitObjectIdSchema }),
      })
      .parse(body);
    return {
      number: parsed.number,
      url: parsed.html_url,
      state: parsed.state.toLowerCase(),
      draft: parsed.draft === true,
      headSha: parsed.head.sha,
    };
  },
});
