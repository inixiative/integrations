import { z } from 'zod';

export const githubInstallationTokenSchema = z.object({
  token: z.string().min(1),
  expires_at: z.iso.datetime({ offset: true }),
  permissions: z.record(z.string(), z.string()).default({}),
  repository_selection: z.string().optional(),
  repositories: z.array(z.object({ id: z.number().int().positive() })).optional(),
});
