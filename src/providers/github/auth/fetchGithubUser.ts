import type { ApiClient } from '@inixiative/api-client';
import { z } from 'zod';
import { requestGithub } from '../requestGithub';

const githubUserSchema = z.object({
  id: z.number().int().positive(),
  login: z.string().min(1).max(39),
});

export const fetchGithubUser = async (client: ApiClient) =>
  githubUserSchema.parse(await requestGithub(client, { path: '/user' }));
