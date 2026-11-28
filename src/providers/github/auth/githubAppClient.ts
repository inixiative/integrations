import type { ApiClient } from '@inixiative/api-client';
import type { SigningClient } from '../../../contracts';

export type GithubAppClient = Pick<ApiClient, 'send' | 'logger'> & { app: SigningClient };
