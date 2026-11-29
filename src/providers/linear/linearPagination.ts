import { type GraphqlPagination, graphqlConnectionKeys } from '@inixiative/api-client/graphql';

export const linearPagination = {
  strategy: 'cursor',
  keys: graphqlConnectionKeys,
  pageSize: 250,
} satisfies GraphqlPagination;
