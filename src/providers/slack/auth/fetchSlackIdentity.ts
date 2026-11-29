import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { acceptJsonHeaders } from '../../../utils/acceptJsonHeaders';
import { readSlackBody } from '../readSlackBody';

const identitySchema = z.object({ team_id: z.string().min(1), user_id: z.string().min(1) });

export const fetchSlackIdentity = makeApiOperation({
  key: 'auth.test',
  idempotent: true,
  response: 'json',
  input: z.strictObject({}),
  toRequest: () => ({ path: 'auth.test', headers: acceptJsonHeaders }),
  parse: ({ body }) => {
    const identity = identitySchema.parse(readSlackBody(body));
    return { teamId: identity.team_id, userId: identity.user_id };
  },
});
