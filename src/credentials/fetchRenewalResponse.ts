import { ApiError } from '@inixiative/api-client';
import { readApiJson } from '@inixiative/api-client/http';
import { z } from 'zod';
import { PROVIDER_EXCHANGE_TIMEOUT_MS } from './providerExchangeTimeoutMs';
import type { RenewalRequest } from './renewalRequest';

export const fetchRenewalResponse = async (
  send: (request: Request) => Promise<Response>,
  request: RenewalRequest,
) => {
  let response: Response;
  try {
    response = await send(
      new Request(request.url, {
        method: 'POST',
        headers: request.headers,
        body: request.body,
        redirect: 'error',
        signal: AbortSignal.timeout(PROVIDER_EXCHANGE_TIMEOUT_MS),
      }),
    );
  } catch {
    throw new ApiError('renewal_outcome_unknown', 409);
  }
  if (response.status === 429 || response.status >= 500) {
    await response.body?.cancel();
    throw new ApiError('renewal_temporarily_unavailable', 503);
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new ApiError('renewal_rejected', 409);
  }
  if (!response.body) throw new ApiError('renewal_outcome_unknown', 409);
  try {
    return z
      .record(z.string(), z.unknown())
      .parse(await readApiJson(response, { remainingBytes: 128 * 1024 }));
  } catch {
    throw new ApiError('renewal_outcome_unknown', 409);
  }
};
