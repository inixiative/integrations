import type { ApiClient } from '@inixiative/api-client';
import { fetchAllRequestPages } from '@inixiative/api-client/http/pagination';
import type { ApiOperationOptions } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { listSlackUserConversations } from '../models/channel/listSlackUserConversations';
import { slackPagination } from '../slackPagination';

const channelsSchema = z.array(z.object({ id: z.string().min(1), name: z.string().min(1) }));

export const listSlackChannels = async (client: ApiClient, options?: ApiOperationOptions) => {
  let truncated = false;
  const channels = channelsSchema.parse(
    await fetchAllRequestPages(
      slackPagination,
      (page) => listSlackUserConversations(client, page, options),
      { path: 'users.conversations' },
      {
        keys: { data: 'channels' },
        maxPages: 20,
        onCapped: () => {
          truncated = true;
        },
      },
    ),
  );
  return { channels, truncated };
};
