import type { ApiClient } from '@inixiative/api-client';
import { collectPages, iterateApiPages } from '@inixiative/api-client/http/pagination';
import type { ApiOperationOptions } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { githubNotificationSchema } from '../events/githubNotificationSchema';
import { listGithubNotificationPage } from '../events/listGithubNotificationPage';
import { githubPagination } from '../githubPagination';

export const listGithubNotifications = async (
  client: ApiClient,
  { since }: { since: Date },
  options?: ApiOperationOptions,
) => {
  let truncated = false;
  const notifications = z.array(githubNotificationSchema).parse(
    await collectPages(
      (walk) =>
        iterateApiPages(githubPagination, {
          ...walk,
          pageSize: 50,
          fetchPage: (query) =>
            listGithubNotificationPage(client, { since: since.toISOString(), query }, options),
        }),
      {
        maxPages: 10,
        onCapped: () => {
          truncated = true;
        },
      },
    ),
  );
  return { notifications, truncated };
};
