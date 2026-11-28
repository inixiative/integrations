import {
  fetchAllGraphqlPages,
  type GraphqlPagesOptions,
  type GraphqlRequestInput,
} from '@inixiative/api-client/graphql';
import type { LinearClient } from './linearClient';
import { linearPagination } from './linearPagination';
import { requestLinear } from './requestLinear';

export const fetchAllLinearPages = (
  client: LinearClient,
  input: GraphqlRequestInput,
  options: GraphqlPagesOptions,
) => fetchAllGraphqlPages(linearPagination, (page) => requestLinear(client, page), input, options);
