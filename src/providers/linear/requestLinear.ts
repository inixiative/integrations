import {
  type GraphqlError,
  type GraphqlRequestInput,
  graphqlRequest,
  requestGraphql,
} from '@inixiative/api-client/graphql';
import type { LinearClient } from './linearClient';

const errorCode = ({ extensions }: GraphqlError) => {
  const kind = `${extensions?.type ?? ''} ${extensions?.code ?? ''}`.toLowerCase();
  if (kind.includes('authentication')) return 'provider_authentication_expired';
  if (kind.includes('forbidden')) return 'provider_access_denied';
  return 'provider_failed';
};

export const requestLinear = async (client: LinearClient, input: GraphqlRequestInput) =>
  await requestGraphql(
    client,
    graphqlRequest(
      'https://api.linear.app/graphql',
      input,
      new Headers({
        Accept: 'application/json',
        Authorization: client.method === 'apiKey' ? client.token : `Bearer ${client.token}`,
      }),
    ),
    { errorCode },
  );
