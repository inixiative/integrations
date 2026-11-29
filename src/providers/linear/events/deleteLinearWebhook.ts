import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { acceptJsonHeaders } from '../../../utils/acceptJsonHeaders';
import { linearGraphqlErrorCode } from '../linearGraphqlErrorCode';

const deletedSchema = z.object({ webhookDelete: z.object({ success: z.boolean() }) });

export const deleteLinearWebhook = makeApiOperation({
  key: 'webhooks.delete',
  idempotent: true,
  response: 'graphql',
  errorCode: linearGraphqlErrorCode,
  input: z.strictObject({ id: z.string() }),
  toRequest: ({ id }) => ({
    headers: acceptJsonHeaders,
    query: 'mutation WebhookDelete($id: String!) { webhookDelete(id: $id) { success } }',
    variables: { id },
  }),
  parse: ({ body }) => deletedSchema.parse(body).webhookDelete.success,
});
