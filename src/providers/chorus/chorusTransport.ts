import type { RelayedOperationInputOf } from '../relayedContracts';
import type { ChorusCallOutcome } from './chorusCallOutcome';
import type { ChorusOperation } from './contracts';

export type ChorusTransport = <O extends ChorusOperation>(
  operation: O,
  call: { readonly projectId: string; readonly input: RelayedOperationInputOf<O> },
  timeoutMs: number,
) => Promise<ChorusCallOutcome<O>>;
