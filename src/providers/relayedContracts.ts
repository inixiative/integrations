import {
  type OperationRequestFrame,
  operationOutcomeSchema,
  operationRequestFrameSchema,
  operationResponseFrameSchema,
  type RelayedOperationCatalog,
  type RelayedOperationContext,
  type RelayedOperationInput,
  type RelayedOperationOutcome,
  type RelayedOperationRefusalCode,
  type RelayedOperationResult,
} from '@inixiative/signet/contracts';
import { z } from 'zod';
import { chorusOperationSchema, chorusRelayedOperations } from './chorus/contracts';
import { threadOperationSchema, threadRelayedOperations } from './foundry/contracts';
import { subscriptionOperationSchema, subscriptionRelayedOperations } from './models/contracts';

export const relayedOperations = {
  ...subscriptionRelayedOperations,
  ...threadRelayedOperations,
  ...chorusRelayedOperations,
} as const satisfies RelayedOperationCatalog;

type RelayedOperationTable = typeof relayedOperations;
export type RelayedOperation = keyof RelayedOperationTable;

export const relayedOperationSchema = z.enum(
  Object.keys(relayedOperations) as [RelayedOperation, ...RelayedOperation[]],
);

/** Relayed operations admitted through `access/execute` (excludes stream-open operations). */
export const calledRelayedOperationSchema = z.enum([
  ...subscriptionOperationSchema.options,
  ...threadOperationSchema.options,
  ...chorusOperationSchema.options,
]);
export type CalledRelayedOperation = z.infer<typeof calledRelayedOperationSchema>;

export type RelayedOperationRequestFrame<O extends RelayedOperation> = OperationRequestFrame<
  O,
  RelayedOperationTable[O]
>;
export type RelayedOperationInputOf<O extends RelayedOperation> = RelayedOperationInput<
  RelayedOperationTable[O]
>;
export type RelayedOperationContextOf<O extends RelayedOperation> = RelayedOperationContext<
  RelayedOperationTable[O]
>;
export type RelayedOperationResultOf<O extends RelayedOperation> = RelayedOperationResult<
  RelayedOperationTable[O]
>;
export type RelayedOperationRefusalCodeOf<O extends RelayedOperation = RelayedOperation> =
  RelayedOperationRefusalCode<RelayedOperationTable[O]>;
export type RelayedOperationOutcomeOf<O extends RelayedOperation> = RelayedOperationOutcome<
  RelayedOperationTable[O]
>;

export const relayedOperationRequestFrameSchema = <O extends RelayedOperation>(operation: O) =>
  operationRequestFrameSchema(operation, relayedOperations[operation]);

export const relayedOperationResponseFrameSchema = <O extends RelayedOperation>(operation: O) =>
  operationResponseFrameSchema(relayedOperations[operation]);

export const relayedOperationOutcomeSchema = <O extends RelayedOperation>(operation: O) => {
  const definition = relayedOperations[operation];
  return operationOutcomeSchema(definition.result, definition.refusals);
};
