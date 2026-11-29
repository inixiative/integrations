import { bearerAuth } from '@inixiative/api-client/operation';
import type { SigningClient } from '../../../contracts';
import { githubAppJwt } from './githubAppJwt';

export const githubAppAuth = (app: Pick<SigningClient, 'appId' | 'privateKey'>) =>
  bearerAuth(() => githubAppJwt(app));
