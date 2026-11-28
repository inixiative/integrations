import type { ApiClient } from '@inixiative/api-client';
import type { z } from 'zod';
import type { credentialMethodSchema } from '../../contracts';

export type LinearClient = ApiClient & { method: z.infer<typeof credentialMethodSchema> };
