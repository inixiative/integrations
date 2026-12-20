import { relayedOperations } from '../../relayedContracts';
import type { ChorusRemote } from '../chorusRemote';
import type { ChorusTransport } from '../chorusTransport';
import { chorusOperationTimeoutMs } from '../contracts';

const answerSlackMs = 5_000;

export const createChorusRemote = ({
  projectId,
  endpoint,
  transport,
}: {
  readonly projectId: string;
  readonly endpoint: string;
  readonly transport: ChorusTransport;
}): ChorusRemote => ({
  projectId,
  endpoint,
  async call(operation, input) {
    const parsed = relayedOperations[operation].input.safeParse(input);
    if (!parsed.success)
      return {
        ok: false,
        refusal: 'invalid_request',
        message: parsed.error.issues
          .slice(0, 3)
          .map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`)
          .join('; ')
          .slice(0, 500),
      };
    const deadlineMs = (input as { deadlineMs?: number }).deadlineMs;
    const timeoutMs =
      deadlineMs === undefined ? chorusOperationTimeoutMs[operation] : deadlineMs + answerSlackMs;
    return transport(operation, { projectId, input }, timeoutMs);
  },
});
