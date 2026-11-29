import type { ApiClient } from '@inixiative/api-client';
import { ApiError } from '@inixiative/api-client';
import { collectPages, iterateApiPages } from '@inixiative/api-client/http/pagination';
import type { ApiOperationOptions } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { listLinearWebhookPage } from '../events/listLinearWebhookPage';
import { linearPagination } from '../linearPagination';

const webhooksSchema = z.array(
  z.object({
    id: z.string(),
    url: z.string().nullish(),
    allPublicTeams: z.boolean(),
    enabled: z.boolean(),
    secret: z.string().nullish(),
    resourceTypes: z.array(z.string()),
    team: z.object({ id: z.string() }).nullish(),
  }),
);

export const listLinearWebhooks = async (client: ApiClient, options?: ApiOperationOptions) => {
  const webhooks = webhooksSchema.parse(
    await collectPages(
      (walk) =>
        iterateApiPages(linearPagination, {
          ...walk,
          keys: {
            data: 'webhooks.nodes',
            nextCursor: 'webhooks.pageInfo.endCursor',
            hasMore: 'webhooks.pageInfo.hasNextPage',
          },
          fetchPage: (variables) => listLinearWebhookPage(client, { variables }, options),
        }),
      {
        maxPages: 40,
        onCapped: () => {
          throw new ApiError('provider_invalid_response');
        },
      },
    ),
  );
  return webhooks.map((webhook) => ({
    id: webhook.id,
    url: webhook.url ?? null,
    allPublicTeams: webhook.allPublicTeams,
    enabled: webhook.enabled,
    secret: webhook.secret ?? null,
    resourceTypes: webhook.resourceTypes,
    teamId: webhook.team?.id ?? null,
  }));
};
