import type { ApiSend } from '@inixiative/api-client';
import type { CredentialSecret, OAuthClient, Provider, SigningClient } from '../contracts';

export type CredentialClient = {
  app?: OAuthClient | SigningClient;
  send?: ApiSend;
  refreshWithOwnProgram?: (input: {
    provider: Provider;
    secret: CredentialSecret;
  }) => Promise<{ secret: CredentialSecret; expiresIn: number | null }>;
};
