import { ApiError } from '@inixiative/api-client';
import { readRateLimit } from '@inixiative/api-client/http';
import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { githubRequestHeaders } from '../githubRequestHeaders';

const membershipSchema = z.object({ state: z.string(), role: z.string() });

export const fetchGithubOrganizationRole = makeApiOperation({
  key: 'user.memberships.orgs.read',
  idempotent: true,
  response: 'json',
  readableStatuses: [403, 404],
  input: z.strictObject({ organizationLogin: z.string().min(1) }),
  toRequest: ({ organizationLogin }) => ({
    path: 'user/memberships/orgs/:organizationLogin',
    params: { organizationLogin },
    headers: githubRequestHeaders,
  }),
  parse: ({ status, headers, body }) => {
    const { rateLimited, retryAfterMs } = readRateLimit(headers, status);
    if (rateLimited) throw new ApiError('provider_rate_limited', 502, retryAfterMs);
    if (status !== 200) return null;
    const membership = membershipSchema.parse(body);
    return membership.state === 'active' ? membership.role : null;
  },
});
