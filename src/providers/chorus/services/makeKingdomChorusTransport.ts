import {
  type ParsedSignetDescription,
  type SignetClient,
  SignetHttpError,
} from '@inixiative/signet';
import { ZodError } from 'zod';
import type { ChorusCallOutcome } from '../chorusCallOutcome';
import type { ChorusTransport } from '../chorusTransport';
import {
  type ChorusOperation,
  chorusMinDeadlineMs,
  chorusRefusalSchema,
  chorusRelayedOperations,
  chorusResourceKind,
} from '../contracts';

type SignetAccessHandle = Pick<SignetClient, 'signetId' | 'describe' | 'execute'>;

type ChorusGrant = {
  readonly handle: SignetAccessHandle;
  readonly integrationId: string;
  readonly resourceId: string;
};

// why: a Chorus host reconnects 1 s after Kingdom closes its socket.
const restartWaitMs = 3_000;

const errorText = (error: unknown) => String((error as Error)?.message ?? error).slice(0, 300);

const isTimeoutError = (error: unknown) =>
  (error as Error)?.name === 'TimeoutError' || (error as Error)?.name === 'AbortError';

type ChorusInput = Record<string, unknown> & { deadlineMs?: number };

const isStaleGrantError = (error: unknown): error is SignetHttpError =>
  error instanceof SignetHttpError &&
  (((error.status === 401 || error.status === 403) && !error.refusal) ||
    error.refusal === 'access_changed');

const inputWithRemainingDeadline = (input: ChorusInput, deadlineAt: number, waitMs = 0) => {
  const remainingMs = deadlineAt - Date.now() - waitMs;
  if (remainingMs < chorusMinDeadlineMs) return undefined;
  return input.deadlineMs === undefined ? input : { ...input, deadlineMs: remainingMs };
};

const isPlatformError = (error: SignetHttpError) =>
  !error.refusal && (error.status === 502 || error.status === 503);

// why: fetch throws a TypeError when the connection drops; a dead local Signet throws a plain Error.
const isLostInRestart = (error: unknown) =>
  error instanceof SignetHttpError ? isPlatformError(error) : error instanceof TypeError;

const signetHttpErrorOutcome = <O extends ChorusOperation>(
  error: SignetHttpError,
  endpoint: string,
  timeoutMs: number,
): ChorusCallOutcome<O> => {
  if (isPlatformError(error))
    return {
      ok: false,
      failure: 'unreachable',
      message: `Kingdom at ${endpoint} did not answer (${error.status})`,
    };
  if (error.refusal === 'host_timeout' || error.status === 504)
    return {
      ok: false,
      failure: 'timeout',
      message:
        error.refusalMessage ?? error.detail ?? `Chorus did not answer within ${timeoutMs}ms`,
    };
  if (error.refusal === 'host_offline' || error.refusal === 'host_unavailable')
    return {
      ok: false,
      refusal: 'chorus_unavailable',
      message: error.refusalMessage ?? error.detail ?? error.refusal,
    };
  const refusal = chorusRefusalSchema.safeParse(error.refusal);
  if (!refusal.success)
    return {
      ok: false,
      failure: 'rejected',
      message: error.detail ?? `Kingdom refused Chorus request (${error.status})`,
    };
  const message = error.refusalMessage ?? error.detail;
  return { ok: false, refusal: refusal.data, ...(message ? { message } : {}) };
};

const thrownOutcome = <O extends ChorusOperation>(
  error: unknown,
  endpoint: string,
  timeoutMs: number,
): ChorusCallOutcome<O> => {
  if (error instanceof SignetHttpError) return signetHttpErrorOutcome(error, endpoint, timeoutMs);
  if (error instanceof ZodError)
    return {
      ok: false,
      failure: 'invalid_response',
      message: `Kingdom response off contract: ${error.issues[0]?.message ?? error.message}`.slice(
        0,
        300,
      ),
    };
  if (isTimeoutError(error))
    return {
      ok: false,
      failure: 'timeout',
      message: `Chorus via Kingdom did not answer within ${timeoutMs}ms`,
    };
  return {
    ok: false,
    failure: 'unreachable',
    message: `Kingdom at ${endpoint} unreachable: ${errorText(error)}`,
  };
};

export const makeKingdomChorusTransport = ({
  endpoint,
  resourceId,
  fetchSignets,
}: {
  readonly endpoint: string;
  /** The Chorus to ask, for a project that has several; without one, the first granted for the project. */
  readonly resourceId?: string;
  readonly fetchSignets: () => Promise<readonly SignetAccessHandle[]>;
}): { readonly transport: ChorusTransport; invalidate(): void } => {
  let generation = 0;
  const descriptions = new Map<string, ParsedSignetDescription>();
  const describing = new Map<string, Promise<ParsedSignetDescription>>();

  const invalidate = () => {
    generation += 1;
    descriptions.clear();
    describing.clear();
  };

  const describe = async (
    handle: SignetAccessHandle,
    signal: AbortSignal,
    timeoutMs: number,
    fresh: boolean,
  ) => {
    const known = fresh ? undefined : descriptions.get(handle.signetId);
    if (known) return known;
    const pending = fresh ? undefined : describing.get(handle.signetId);
    if (pending) return pending;
    const startedIn = generation;
    const load = handle.describe({ signal, timeoutMs }).then((description) => {
      if (startedIn === generation) descriptions.set(handle.signetId, description);
      return description;
    });
    describing.set(handle.signetId, load);
    try {
      return await load;
    } finally {
      if (describing.get(handle.signetId) === load) describing.delete(handle.signetId);
    }
  };

  const grantIn = (
    handle: SignetAccessHandle,
    description: ParsedSignetDescription,
    operation: ChorusOperation,
    projectId: string,
  ): ChorusGrant | undefined => {
    const resource = description.operations
      .find((described) => described.key === operation)
      ?.resources.find(
        (candidate) =>
          candidate.kind === chorusResourceKind &&
          candidate.externalId === projectId &&
          (!resourceId || candidate.id === resourceId),
      );
    return resource && { handle, integrationId: resource.integrationId, resourceId: resource.id };
  };

  const fetchChorusGrant = async <O extends ChorusOperation>(
    operation: O,
    projectId: string,
    signal: AbortSignal,
    timeoutMs: number,
    fresh: boolean,
    triedSignetId?: string,
  ): Promise<{ grant: ChorusGrant } | { outcome: ChorusCallOutcome<O> }> => {
    const loaded = await Promise.resolve()
      .then(fetchSignets)
      .then(
        (handles) => ({ handles }),
        (error: unknown) => ({ error }),
      );
    if ('error' in loaded)
      return {
        outcome: {
          ok: false,
          failure: 'unreachable',
          message: `Could not load Kingdom Signets for ${endpoint}: ${errorText(loaded.error)}`,
        },
      };
    const held = loaded.handles;
    if (!held.length)
      return {
        outcome: {
          ok: false,
          failure: 'no_token',
          message: `No Kingdom Signet available for ${endpoint}`,
        },
      };
    const ordered = [
      ...held.filter((handle) => handle.signetId !== triedSignetId),
      ...held.filter((handle) => handle.signetId === triedSignetId),
    ];
    const errors: unknown[] = [];
    for (const handle of ordered) {
      if (signal.aborted)
        return {
          outcome: {
            ok: false,
            failure: 'timeout',
            message: `Chorus via Kingdom did not answer within ${timeoutMs}ms`,
          },
        };
      const description = await describe(handle, signal, timeoutMs, fresh).catch(
        (error: unknown) => {
          descriptions.delete(handle.signetId);
          errors.push(error);
        },
      );
      const grant = description && grantIn(handle, description, operation, projectId);
      if (grant) return { grant };
    }
    // why: Kingdom does not say when a grant it stopped honouring, as for a paused Chorus, counts again.
    descriptions.clear();
    if (errors.length) throw errors.find(isLostInRestart) ?? errors[0];
    return {
      outcome: {
        ok: false,
        failure: 'no_grant',
        message: `No Kingdom Chorus grant for ${operation} on project ${projectId}`,
      },
    };
  };

  const execute = async <O extends ChorusOperation>(
    grant: ChorusGrant,
    operation: O,
    input: Record<string, unknown>,
    signal: AbortSignal,
    timeoutMs: number,
  ): Promise<ChorusCallOutcome<O>> => {
    const { result } = await grant.handle.execute(
      {
        integrationId: grant.integrationId,
        operation,
        input: { ...input, resourceId: grant.resourceId },
      },
      { signal, timeoutMs },
    );
    const parsed = chorusRelayedOperations[operation].result.safeParse(result);
    if (!parsed.success)
      return {
        ok: false,
        failure: 'invalid_response',
        message: `Chorus's ${operation} answer via Kingdom is not the contract's result`,
      };
    // why: the result schema is this operation's own, which the lookup by key cannot show the compiler.
    return { ok: true, result: parsed.data } as ChorusCallOutcome<O>;
  };

  const ask = async <O extends ChorusOperation>(
    operation: O,
    projectId: string,
    input: ChorusInput,
    deadlineAt: number,
    signal: AbortSignal,
    timeoutMs: number,
  ): Promise<ChorusCallOutcome<O>> => {
    const found = await fetchChorusGrant(operation, projectId, signal, timeoutMs, false);
    if ('outcome' in found) return found.outcome;
    let staleGrantError: SignetHttpError;
    try {
      return await execute(found.grant, operation, input, signal, timeoutMs);
    } catch (error) {
      if (!isStaleGrantError(error)) throw error;
      staleGrantError = error;
    }
    const staleSignetId = found.grant.handle.signetId;
    descriptions.delete(staleSignetId);
    const refound = await fetchChorusGrant(
      operation,
      projectId,
      signal,
      timeoutMs,
      true,
      staleGrantError.refusal === 'access_changed' ? undefined : staleSignetId,
    );
    if ('outcome' in refound) return refound.outcome;
    const again = inputWithRemainingDeadline(input, deadlineAt);
    if (!again) throw staleGrantError;
    try {
      return await execute(refound.grant, operation, again, signal, timeoutMs);
    } catch (error) {
      if (isStaleGrantError(error)) descriptions.delete(refound.grant.handle.signetId);
      throw error;
    }
  };

  const transport: ChorusTransport = async (operation, call, timeoutMs) => {
    const signal = AbortSignal.timeout(timeoutMs);
    const input = call.input as ChorusInput;
    const deadlineAt = Date.now() + (input.deadlineMs ?? timeoutMs);
    const outcomeOf = (error: unknown) =>
      thrownOutcome<typeof operation>(error, endpoint, timeoutMs);
    try {
      return await ask(operation, call.projectId, input, deadlineAt, signal, timeoutMs);
    } catch (error) {
      if (!isLostInRestart(error)) return outcomeOf(error);
      const again = inputWithRemainingDeadline(input, deadlineAt, restartWaitMs);
      if (!again) return outcomeOf(error);
      await new Promise((resolve) => setTimeout(resolve, restartWaitMs));
      return ask(operation, call.projectId, again, deadlineAt, signal, timeoutMs).catch(outcomeOf);
    }
  };

  return { transport, invalidate };
};
