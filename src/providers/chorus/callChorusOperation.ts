import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { acceptJsonHeaders } from '../../utils/acceptJsonHeaders';
import { relayedOperationOutcomeSchema } from '../relayedContracts';
import { chorusOperationSchema } from './contracts';

const hostErrorSchema = z.object({ error: z.string() });

export const callChorusOperation = makeApiOperation({
  key: 'chorus.operation.call',
  idempotent: false,
  response: 'json',
  // why: a Chorus host answers a handler's invalid outcome as 500 with the outcome in the body.
  readableStatuses: [400, 500],
  input: z.strictObject({
    operation: chorusOperationSchema,
    projectId: z.string().min(1),
    input: z.unknown(),
  }),
  readError: (body) => {
    const hostError = hostErrorSchema.safeParse(body);
    return hostError.success ? { detail: hostError.data.error } : null;
  },
  toRequest: ({ operation, projectId, input }) => ({
    path: 'operations/:operation',
    params: { operation },
    headers: acceptJsonHeaders,
    body: { projectId, input },
  }),
  parse: ({ status, body }, { operation }) => {
    if (status === 400)
      return {
        ok: false as const,
        refusal: 'invalid_request' as const,
        message: 'Chorus refused the request as invalid',
      };
    return relayedOperationOutcomeSchema(operation).parse(body);
  },
});
