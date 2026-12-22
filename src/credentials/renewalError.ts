import { ApiError } from '@inixiative/api-client';

export const renewalError = (error: unknown) => {
  if (!(error instanceof ApiError)) return error;
  if (error.code === 'provider_unreachable' || error.code === 'provider_timeout')
    return new ApiError('renewal_outcome_unknown', 409);
  const status = error.providerStatus ?? 0;
  if (error.code === 'provider_rate_limited' || status >= 500)
    return new ApiError('renewal_temporarily_unavailable', 503);
  if (status >= 400) return new ApiError('renewal_rejected', 409);
  // why: the provider answered, so a token that rotates may already be spent; one that doesn't is not worth retrying.
  return new ApiError('renewal_answer_unreadable', 409);
};
