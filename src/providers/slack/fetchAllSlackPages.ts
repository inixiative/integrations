import type { ApiClient } from '@inixiative/api-client';
import type { ApiRequestInput } from '@inixiative/api-client/http';
import type { ApiPagesOptions } from '@inixiative/api-client/http/pagination';
import { fetchAllRequestPages } from '@inixiative/api-client/http/pagination';
import { requestSlack } from './requestSlack';
import { slackPagination } from './slackPagination';

export const fetchAllSlackPages = (
  client: ApiClient,
  input: ApiRequestInput,
  options?: ApiPagesOptions,
) => fetchAllRequestPages(slackPagination, (page) => requestSlack(client, page), input, options);
