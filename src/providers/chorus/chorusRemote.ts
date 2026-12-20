import type { RelayedOperationInputOf } from '../relayedContracts';
import type { ChorusCallOutcome } from './chorusCallOutcome';
import type { ChorusOperation } from './contracts';

export type ChorusRemote = {
  readonly projectId: string;
  readonly endpoint: string;
  call<O extends ChorusOperation>(
    operation: O,
    input: RelayedOperationInputOf<O>,
  ): Promise<ChorusCallOutcome<O>>;
};
