import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import {
  githubInputSchemas,
  githubOperationNames,
  githubOperationSchema,
  repositoryResourceKind,
} from '../../contracts';
import { githubRequestHeaders } from '../../githubRequestHeaders';
import { githubRepositoryCoords } from './githubRepositoryCoords';

const key = githubOperationSchema.enum['checks.read'];

const checkRunsSchema = z.object({
  total_count: z.number().int().nonnegative(),
  check_runs: z.array(
    z.object({ name: z.string(), status: z.string(), conclusion: z.string().nullable() }),
  ),
});

export const fetchGithubChecks = makeApiOperation({
  key,
  idempotent: true,
  response: 'json',
  meta: {
    name: githubOperationNames[key],
    resourceKind: repositoryResourceKind,
    requiredScopes: ['checks:read'],
  },
  input: providerOperationInputSchema(
    ['githubOrganization', 'githubUser'],
    repositoryResourceKind,
    githubInputSchemas[key],
  ),
  toRequest: ({ resource, input }) => ({
    path: 'repos/:owner/:repository/commits/:objectId/check-runs',
    params: { ...githubRepositoryCoords(resource.metadata.fullName), objectId: input.objectId },
    query: { per_page: 100 },
    headers: githubRequestHeaders,
  }),
  parse: ({ body }) => {
    const { total_count, check_runs } = checkRunsSchema.parse(body);
    return { total: total_count, checks: check_runs };
  },
});
