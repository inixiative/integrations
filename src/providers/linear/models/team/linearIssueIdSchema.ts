import { z } from 'zod';

export const linearIssueIdSchema = z.string().min(1).max(128);
