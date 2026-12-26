import type { ApiSend } from '@inixiative/api-client';
import type { CredentialSecret, OAuthClient, SigningClient } from '../contracts';

export type CredentialClient = {
  app?: OAuthClient | SigningClient;
  send?: ApiSend;
  refreshWithOwnProgram?: (
    secret: CredentialSecret,
  ) => Promise<{ secret: CredentialSecret; expiresIn: number | null }>;
};
