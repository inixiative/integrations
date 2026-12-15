import { z } from 'zod';
import { gitObjectIdSchema } from '../../contracts';

export const githubCommitSchema = z.object({
  sha: gitObjectIdSchema,
  tree: z.object({ sha: gitObjectIdSchema }),
});
