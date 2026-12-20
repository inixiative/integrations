import type { RelayedOperationOutcomeOf } from '../relayedContracts';
import type { ChorusFailure } from './chorusFailure';
import type { ChorusOperation } from './contracts';

export type ChorusCallOutcome<O extends ChorusOperation> =
  | Extract<RelayedOperationOutcomeOf<O>, { ok: true }>
  | Extract<RelayedOperationOutcomeOf<ChorusOperation>, { ok: false }>
  | ChorusFailure;
