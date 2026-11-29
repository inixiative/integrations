import { ApiError } from '@inixiative/api-client';
import { gitObjectIdSchema } from '@inixiative/signet/contracts';
import { z } from 'zod';

export const readGithubObjectIdentity = (data: unknown, objectId: string) => {
  const identity = z.object({ sha: gitObjectIdSchema }).parse(data);
  if (identity.sha !== objectId) throw new ApiError('provider_invalid_response');
  return data;
};
