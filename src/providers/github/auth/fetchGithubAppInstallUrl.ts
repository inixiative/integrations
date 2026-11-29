import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { githubRequestHeaders } from '../githubRequestHeaders';

const githubAppSchema = z.object({
  html_url: z.url({ protocol: /^https$/, hostname: /^github\.com$/ }),
});

export const fetchGithubAppInstallUrl = makeApiOperation({
  key: 'app.read',
  idempotent: true,
  response: 'json',
  input: z.strictObject({ state: z.string().min(1) }),
  toRequest: () => ({ path: 'app', headers: githubRequestHeaders }),
  parse: ({ body }, { state }) => {
    const { html_url } = githubAppSchema.parse(body);
    const url = new URL(`${html_url.replace(/\/+$/, '')}/installations/new`);
    url.searchParams.set('state', state);
    return url.toString();
  },
});
