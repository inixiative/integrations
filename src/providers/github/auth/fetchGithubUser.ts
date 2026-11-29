import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { githubRequestHeaders } from '../githubRequestHeaders';

const githubUserSchema = z.object({
  id: z.number().int().positive(),
  login: z.string().min(1).max(39),
});

export const fetchGithubUser = makeApiOperation({
  key: 'user.read',
  idempotent: true,
  response: 'json',
  input: z.strictObject({}),
  toRequest: () => ({ path: 'user', headers: githubRequestHeaders }),
  parse: ({ body }) => githubUserSchema.parse(body),
});
