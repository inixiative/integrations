import { type ApiClient, ApiError } from '@inixiative/api-client';
import { bearerAuth } from '@inixiative/api-client/operation';
import { callChorusOperation } from '../callChorusOperation';
import type { ChorusCallOutcome } from '../chorusCallOutcome';
import type { ChorusFailure } from '../chorusFailure';
import type { ChorusTransport } from '../chorusTransport';

const offContractCodes = [
  'provider_invalid_response',
  'provider_empty_response',
  'provider_response_too_large',
];

const failureOf = (
  error: unknown,
  baseUrl: string,
  operation: string,
  timeoutMs: number,
): ChorusFailure => {
  if (error instanceof ApiError && error.code === 'provider_timeout')
    return {
      ok: false,
      failure: 'timeout',
      message: `Chorus did not answer within ${timeoutMs}ms`,
    };
  if (!(error instanceof ApiError) || error.code === 'provider_unreachable')
    return { ok: false, failure: 'unreachable', message: `Chorus at ${baseUrl} unreachable` };
  if (offContractCodes.includes(error.code))
    return {
      ok: false,
      failure: 'invalid_response',
      message: `Chorus's ${operation} answer is not the contract's outcome`,
    };
  const status = error.providerStatus ?? error.status;
  return {
    ok: false,
    failure: 'rejected',
    message: `Chorus answered ${status}${error.detail ? ` (${error.detail})` : ''}`,
  };
};

export const makeDirectChorusTransport =
  (
    client: Pick<ApiClient, 'baseUrl' | 'send'>,
    fetchToken: () => Promise<string | undefined>,
  ): ChorusTransport =>
  async (operation, call, timeoutMs) => {
    const token = await fetchToken();
    if (!token) return { ok: false, failure: 'no_token', message: 'no Chorus token' };
    try {
      const outcome = await callChorusOperation(
        client,
        { operation, ...call },
        { auth: bearerAuth(async () => token), timeoutMs },
      );
      // why: every Chorus operation shares one refusal list, so the outcome is this operation's own.
      return outcome as ChorusCallOutcome<typeof operation>;
    } catch (error) {
      return failureOf(error, client.baseUrl, operation, timeoutMs);
    }
  };
