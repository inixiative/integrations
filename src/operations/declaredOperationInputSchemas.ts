import type { z } from 'zod';
import { archiveInputSchemas } from '../providers/archive/contracts';
import { relayedOperations } from '../providers/relayedContracts';

const relayedInputSchemas = Object.fromEntries(
  Object.entries(relayedOperations).map(([key, definition]) => [key, definition.input]),
) as Record<string, z.ZodObject>;

/** Input schemas for non-HTTP declared operations (Archive and InstallationSocket-relayed ops). */
export const declaredOperationInputSchemas: Record<string, z.ZodObject> = {
  ...archiveInputSchemas,
  ...relayedInputSchemas,
};
