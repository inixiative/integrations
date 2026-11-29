import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { acceptJsonHeaders } from '../../../utils/acceptJsonHeaders';
import { linearGraphqlErrorCode } from '../linearGraphqlErrorCode';

const updatedSchema = z.object({ webhookUpdate: z.object({ success: z.boolean() }) });

export const repairLinearWebhook = makeApiOperation({
  key: 'webhooks.update',
  idempotent: true,
  response: 'graphql',
  errorCode: linearGraphqlErrorCode,
  input: z.strictObject({ id: z.string(), secret: z.string() }),
  toRequest: ({ id, secret }) => ({
    headers: acceptJsonHeaders,
    query:
      'mutation WebhookRepair($id: String!, $input: WebhookUpdateInput!) { webhookUpdate(id: $id, input: $input) { success } }',
    variables: { id, input: { enabled: true, secret } },
  }),
  parse: ({ body }) => updatedSchema.parse(body).webhookUpdate.success,
});
