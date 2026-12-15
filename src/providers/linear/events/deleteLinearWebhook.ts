import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { graphqlErrorCode } from '../../../operations/graphqlErrorCode';
import { acceptJsonHeaders } from '../../../utils/acceptJsonHeaders';

const deletedSchema = z.object({ webhookDelete: z.object({ success: z.boolean() }) });

export const deleteLinearWebhook = makeApiOperation({
  key: 'webhooks.delete',
  idempotent: true,
  response: 'graphql',
  errorCode: graphqlErrorCode,
  input: z.strictObject({ id: z.string() }),
  toRequest: ({ id }) => ({
    headers: acceptJsonHeaders,
    query: 'mutation WebhookDelete($id: String!) { webhookDelete(id: $id) { success } }',
    variables: { id },
  }),
  parse: ({ body }) => deletedSchema.parse(body).webhookDelete.success,
});
