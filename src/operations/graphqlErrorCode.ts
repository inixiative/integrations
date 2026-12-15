import {
  graphqlErrorCode as baseGraphqlErrorCode,
  type GraphqlError,
} from '@inixiative/api-client/graphql';

export const graphqlErrorCode = (error: GraphqlError) => {
  const base = baseGraphqlErrorCode(error);
  if (base !== 'provider_failed') return base;
  const kind = `${error.extensions?.type ?? ''} ${error.extensions?.code ?? ''}`.toLowerCase();
  if (kind.includes('unauthorized') || kind.includes('authentication'))
    return 'provider_authentication_expired';
  if (kind.includes('forbidden')) return 'provider_access_denied';
  if (kind.includes('rate_limit') || /rate limit/i.test(error.message ?? ''))
    return 'provider_rate_limited';
  if (
    kind.includes('not_found') ||
    /could not resolve to|entity not found/i.test(error.message ?? '')
  )
    return 'provider_not_found';
  return 'provider_failed';
};
