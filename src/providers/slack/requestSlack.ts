import type { ApiClient } from '@inixiative/api-client';
import type { ApiRequestInput } from '@inixiative/api-client/http';
import { apiRequest, requestApiJson } from '@inixiative/api-client/http';
import { z } from 'zod';
import { slackProviderError } from './slackProviderError';

const slackResultSchema = z.looseObject({ ok: z.boolean(), error: z.string().optional() });

export const requestSlack = async (client: ApiClient, input: ApiRequestInput) => {
  const headers = new Headers(input.headers);
  headers.set('Authorization', `Bearer ${client.token}`);
  headers.set('Accept', 'application/json');
  const body = slackResultSchema.parse(
    await requestApiJson(client, apiRequest('https://slack.com/api/', input, headers)),
  );
  if (!body.ok) throw slackProviderError(body.error);
  return body;
};
