import type { GraphqlError } from '@inixiative/api-client/graphql';

export const linearGraphqlErrorCode = ({ extensions }: GraphqlError) => {
  const kind = `${extensions?.type ?? ''} ${extensions?.code ?? ''}`.toLowerCase();
  if (kind.includes('authentication')) return 'provider_authentication_expired';
  if (kind.includes('forbidden')) return 'provider_access_denied';
  return 'provider_failed';
};
