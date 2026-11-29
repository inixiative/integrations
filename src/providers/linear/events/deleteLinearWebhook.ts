import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { linearGraphqlErrorCode } from '../linearGraphqlErrorCode';

const deletedSchema = z.object({ webhookDelete: z.object({ success: z.boolean() }) });

export const deleteLinearWebhook = makeApiOperation({
  key: 'webhooks.delete',
  idempotent: true,
  response: 'graphql',
  errorCode: linearGraphqlErrorCode,
  input: z.strictObject({ id: z.string() }),
  toRequest: ({ id }) => ({
    query: 'mutation WebhookDelete($id: String!) { webhookDelete(id: $id) { success } }',
    variables: { id },
  }),
  parse: ({ body }) => deletedSchema.parse(body).webhookDelete.success,
});
