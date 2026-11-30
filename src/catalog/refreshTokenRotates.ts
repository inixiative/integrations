import type { IntegrationFamily, Provider } from '../contracts';
import { findProvider } from './findProvider';
import { integrationFamilyDefinition } from './integrationFamilyDefinition';

export const refreshTokenRotates = (
  owner: { provider: Provider } | { integrationFamily: IntegrationFamily },
) => {
  // why: an unknown refresh outcome may have spent a rotating token, so only a non-rotating one is safe to retry.
  if ('integrationFamily' in owner)
    return integrationFamilyDefinition(owner.integrationFamily)?.oauth?.refreshTokenRotates ?? true;
  return findProvider(owner.provider)?.refreshTokenRotates ?? true;
};
