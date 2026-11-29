import type { ApiClient } from '@inixiative/api-client';
import { ApiError } from '@inixiative/api-client';
import { fetchAllGraphqlPages } from '@inixiative/api-client/graphql';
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
    await fetchAllGraphqlPages(
      linearPagination,
      (page) => listLinearWebhookPage(client, page, options),
      { query: listLinearWebhookPage.definition.key, variables: {} },
      {
        connection: 'webhooks',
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
