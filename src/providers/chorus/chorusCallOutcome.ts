import type { RelayedOperationResultOf } from '../relayedContracts';
import type { ChorusFailure } from './chorusFailure';
import type { ChorusOperation, ChorusRefusal } from './contracts';

export type ChorusCallOutcome<O extends ChorusOperation> =
  | { readonly ok: true; readonly result: RelayedOperationResultOf<O> }
  | { readonly ok: false; readonly refusal: ChorusRefusal; readonly message?: string }
  | ChorusFailure;
