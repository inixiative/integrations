import type { ApiSend } from '@inixiative/api-client';
import type { OAuthClient, SigningClient } from '../contracts';

export type CredentialClient = { app?: OAuthClient | SigningClient; send?: ApiSend };
