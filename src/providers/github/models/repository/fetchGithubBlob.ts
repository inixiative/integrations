import { createHash } from 'node:crypto';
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
import { readGithubObjectIdentity } from './readGithubObjectIdentity';

const key = githubOperationSchema.enum['blobs.read'];
const blobSchema = z.object({
  sha: gitObjectIdSchema,
  encoding: z.literal('base64'),
  size: z
    .number()
    .int()
    .min(0)
    .max(512 * 1024),
  content: z
    .string()
    .max(750000)
    .regex(/^[A-Za-z0-9+/=\r\n]*$/),
});

export const fetchGithubBlob = makeApiOperation({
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
    githubObjectRequest('blobs', resource.metadata.fullName, input.objectId),
  parse: ({ body }, { input }) => {
    const blob = blobSchema.parse(readGithubObjectIdentity(body, input.objectId));
    const encoded = blob.content.replace(/[\r\n]/g, '');
    const bytes = Buffer.from(encoded, 'base64');
    if (
      bytes.toString('base64') !== encoded ||
      bytes.length !== blob.size ||
      createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex') !== blob.sha
    )
      throw new ApiError('provider_invalid_response');
    return { sha: blob.sha, encoding: blob.encoding, size: blob.size, content: encoded };
  },
});
