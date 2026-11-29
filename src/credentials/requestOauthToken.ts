import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';

const inputSchema = z.strictObject({
  encoding: z.enum(['form', 'json']),
  fields: z.record(z.string(), z.string()),
  headers: z.record(z.string(), z.string()).optional(),
});

export const requestOauthToken = makeApiOperation({
  key: 'oauth.token',
  idempotent: false,
  response: 'json',
  responseLimitBytes: 128 * 1024,
  input: inputSchema,
  toRequest: ({ encoding, fields, headers }) => ({
    path: '',
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type':
        encoding === 'form' ? 'application/x-www-form-urlencoded' : 'application/json',
      ...headers,
    },
    body: encoding === 'form' ? new URLSearchParams(fields).toString() : fields,
  }),
  parse: ({ body }) => z.record(z.string(), z.unknown()).parse(body),
});
