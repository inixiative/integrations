import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { acceptJsonHeaders } from '../../../utils/acceptJsonHeaders';
import { linearGraphqlErrorCode } from '../linearGraphqlErrorCode';

export const listLinearWebhookPage = makeApiOperation({
  key: 'webhooks.list',
  idempotent: true,
  response: 'graphql',
  errorCode: linearGraphqlErrorCode,
  input: z.object({
    variables: z
      .object({ first: z.number().int().optional(), after: z.string().optional() })
      .optional(),
  }),
  toRequest: ({ variables = {} }) => ({
    headers: acceptJsonHeaders,
    query:
      'query Webhooks($first: Int, $after: String) { webhooks(first: $first, after: $after) { pageInfo { hasNextPage endCursor } nodes { id url allPublicTeams enabled secret resourceTypes team { id } } } }',
    variables,
  }),
  parse: ({ body }) => body,
});
