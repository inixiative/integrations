import type { ApiClient } from '@inixiative/api-client';
import { collectPages, iterateApiPages } from '@inixiative/api-client/http/pagination';
import type { ApiOperationOptions } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { listSlackUserConversations } from '../models/channel/listSlackUserConversations';
import { slackPagination } from '../slackPagination';

const channelsSchema = z.array(z.object({ id: z.string().min(1), name: z.string().min(1) }));

export const listSlackChannels = async (client: ApiClient, options?: ApiOperationOptions) => {
  let truncated = false;
  const channels = channelsSchema.parse(
    await collectPages(
      (walk) =>
        iterateApiPages(slackPagination, {
          ...walk,
          keys: { data: 'channels' },
          fetchPage: (query) => listSlackUserConversations(client, { query }, options),
        }),
      {
        maxPages: 20,
        onCapped: () => {
          truncated = true;
        },
      },
    ),
  );
  return { channels, truncated };
};
