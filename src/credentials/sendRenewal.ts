import { ApiError, type ApiSend } from '@inixiative/api-client';

const renewalError = (error: unknown, status: number) => {
  if (!(error instanceof ApiError) || error.code === 'provider_unreachable')
    return new ApiError('renewal_outcome_unknown', 409);
  if (error.code === 'provider_rate_limited' || status >= 500)
    return new ApiError('renewal_temporarily_unavailable', 503);
  if (status >= 400) return new ApiError('renewal_rejected', 409);
  return new ApiError('renewal_outcome_unknown', 409);
};

export const sendRenewal = async <Output>(
  send: ApiSend = fetch,
  call: (send: ApiSend) => Promise<Output>,
) => {
  // why: a failed status reaches the caller as a code, and renewal needs 4xx told from 5xx.
  let status = 0;
  const watched: ApiSend = async (request) => {
    const response = await send(request);
    status = response.status;
    return response;
  };
  try {
    return await call(watched);
  } catch (error) {
    throw renewalError(error, status);
  }
};
