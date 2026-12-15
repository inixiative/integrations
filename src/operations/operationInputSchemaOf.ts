import type { AnyApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';

/** Reads the inner `input` schema from a non-batch `providerOperationInputSchema` envelope. */
export const operationInputSchemaOf = (operation: AnyApiOperation): z.ZodObject | null => {
  if ('batch' in operation.definition) return null;
  const envelope = operation.definition.input;
  if (!(envelope instanceof z.ZodObject)) return null;
  const inner = (envelope.shape as Record<string, unknown>).input;
  return inner instanceof z.ZodObject ? inner : null;
};
