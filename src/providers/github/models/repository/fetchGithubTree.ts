import { ApiError } from '@inixiative/api-client';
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
import { githubTreeEntryModeSchema } from './githubTreeEntryModeSchema';
import { githubTreeEntryTypeForMode } from './githubTreeEntryTypeForMode';
import { githubTreeEntryTypeSchema } from './githubTreeEntryTypeSchema';
import { readGithubObjectIdentity } from './readGithubObjectIdentity';

const key = githubOperationSchema.enum['trees.read'];

const isEntryName = (path: string) =>
  path !== '.' &&
  path !== '..' &&
  [...path].every(
    (character) =>
      character.charCodeAt(0) >= 32 &&
      character.charCodeAt(0) !== 127 &&
      character !== '/' &&
      character !== String.fromCharCode(92),
  );

const entrySchema = z
  .object({
    path: z.string().min(1).max(255).refine(isEntryName),
    mode: githubTreeEntryModeSchema,
    type: githubTreeEntryTypeSchema,
    sha: gitObjectIdSchema,
    size: z
      .number()
      .int()
      .min(0)
      .max(512 * 1024)
      .optional(),
  })
  .refine((entry) => githubTreeEntryTypeForMode[entry.mode] === entry.type);

export const fetchGithubTree = makeApiOperation({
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
    githubObjectRequest('trees', resource.metadata.fullName, input.objectId),
  parse: ({ body }, { input, limit }) => {
    const tree = z
      .object({
        sha: gitObjectIdSchema,
        truncated: z.literal(false),
        tree: z.array(entrySchema).max(limit),
      })
      .parse(readGithubObjectIdentity(body, input.objectId));
    if (new Set(tree.tree.map((entry) => entry.path)).size !== tree.tree.length)
      throw new ApiError('provider_invalid_response');
    return tree;
  },
});
