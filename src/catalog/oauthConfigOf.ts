import type { IntegrationFamily, OAuthEndpoints, Provider } from '../contracts';
import { findProvider } from './findProvider';
import { integrationFamilyDefinition } from './integrationFamilyDefinition';

export const oauthConfigOf = (
  owner: { provider: Provider } | { integrationFamily: IntegrationFamily },
): OAuthEndpoints | undefined => {
  if ('integrationFamily' in owner) {
    return integrationFamilyDefinition(owner.integrationFamily)?.oauth;
  }
  const definition = findProvider(owner.provider);
  if (!definition) return undefined;
  return (
    definition.oauth ??
    (definition.integrationFamily
      ? integrationFamilyDefinition(definition.integrationFamily)?.oauth
      : undefined)
  );
};
