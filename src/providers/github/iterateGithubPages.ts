import type { ApiClient } from '@inixiative/api-client';
import type { ApiRequestInput } from '@inixiative/api-client/http';
import type { ApiPagesOptions } from '@inixiative/api-client/http/pagination';
import { iterateRequestPages } from '@inixiative/api-client/http/pagination';
import { githubPagination } from './githubPagination';
import { requestGithub } from './requestGithub';

export const iterateGithubPages = (
  client: ApiClient,
  input: ApiRequestInput,
  options?: ApiPagesOptions,
) => iterateRequestPages(githubPagination, (page) => requestGithub(client, page), input, options);
