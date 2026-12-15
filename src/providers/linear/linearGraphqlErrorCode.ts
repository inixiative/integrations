import type { GraphqlError } from '@inixiative/api-client/graphql';

export const linearGraphqlErrorCode = ({ message, extensions }: GraphqlError) => {
  const kind = `${extensions?.type ?? ''} ${extensions?.code ?? ''}`.toLowerCase();
  if (kind.includes('authentication')) return 'provider_authentication_expired';
  if (kind.includes('forbidden')) return 'provider_access_denied';
  if (kind.includes('not_found') || /entity not found/i.test(message ?? ''))
    return 'provider_not_found';
  return 'provider_failed';
};
