import type { ApiSend } from '@inixiative/api-client';
import type { SigningClient } from '../../../contracts';

export type GithubAppClient = { app: SigningClient; send?: ApiSend };
