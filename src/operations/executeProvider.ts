import { type ApiClient, ApiError } from '@inixiative/api-client';
import { requestApiJson } from '@inixiative/api-client/http';
import type { ProviderContext } from '../contracts';
import { fetchGmailMessages } from '../providers/gmail/fetchGmailMessages';
import { buildProviderRequest } from './buildProviderRequest';
import { findOperationHandler } from './findOperationHandler';

export const executeProvider = async (
  client: Pick<ApiClient, 'send' | 'logger'>,
  context: ProviderContext,
  { signal = AbortSignal.timeout(15000) }: { signal?: AbortSignal } = {},
): Promise<unknown> => {
  const request = buildProviderRequest(context, signal);
  const handler = findOperationHandler(context.provider);
  if (!handler) throw new ApiError('unsupported_integration', 400);
  try {
    // why: Gmail lists a label and then fetches each message under one byte budget.
    if (context.provider === 'gmail')
      return await fetchGmailMessages(client, { listRequest: request, context });
    return handler.parse(await requestApiJson(client, request), context);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('provider_invalid_response');
  }
};
