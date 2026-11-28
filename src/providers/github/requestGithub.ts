import type { ApiClient } from '@inixiative/api-client';
import type { ApiRequestInput } from '@inixiative/api-client/http';
import { apiRequest, requestApiJson } from '@inixiative/api-client/http';
import { githubRequestHeaders } from './githubRequestHeaders';

export const requestGithub = async (client: ApiClient, input: ApiRequestInput) =>
  await requestApiJson(
    client,
    apiRequest(
      'https://api.github.com',
      input,
      githubRequestHeaders(new Headers(input.headers), client.token),
    ),
  );
