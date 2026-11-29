import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { acceptJsonHeaders } from '../../../utils/acceptJsonHeaders';
import { linearGraphqlErrorCode } from '../linearGraphqlErrorCode';

const createdSchema = z.object({
  webhookCreate: z.object({
    success: z.boolean(),
    webhook: z.object({ id: z.string() }).nullish(),
  }),
});

export const createLinearWebhook = makeApiOperation({
  key: 'webhooks.create',
  idempotent: false,
  response: 'graphql',
  errorCode: linearGraphqlErrorCode,
  input: z.strictObject({
    url: z.string(),
    secret: z.string(),
    label: z.string(),
    teamId: z.string().optional(),
  }),
  toRequest: ({ url, secret, label, teamId }) => ({
    headers: acceptJsonHeaders,
    query:
      'mutation WebhookCreate($input: WebhookCreateInput!) { webhookCreate(input: $input) { success webhook { id } } }',
    variables: {
      input: {
        url,
        secret,
        label,
        resourceTypes: ['Issue', 'Comment'],
        ...(teamId ? { teamId } : { allPublicTeams: true }),
      },
    },
  }),
  parse: ({ body }) => createdSchema.parse(body).webhookCreate.success,
});
