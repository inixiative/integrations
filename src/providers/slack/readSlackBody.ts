import { z } from 'zod';
import { slackProviderError } from './slackProviderError';

const slackResultSchema = z.looseObject({ ok: z.boolean(), error: z.string().optional() });

export const readSlackBody = (body: unknown) => {
  const result = slackResultSchema.parse(body);
  if (!result.ok) throw slackProviderError(result.error);
  return result;
};
