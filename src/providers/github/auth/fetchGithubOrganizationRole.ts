import type { ApiClient } from '@inixiative/api-client';
import { ApiError } from '@inixiative/api-client';
import { z } from 'zod';
import { requestGithub } from '../requestGithub';

const membershipSchema = z.object({ state: z.string(), role: z.string() });

export const fetchGithubOrganizationRole = async (
  client: ApiClient,
  { organizationLogin }: { organizationLogin: string },
) => {
  try {
    const membership = membershipSchema.parse(
      await requestGithub(client, {
        path: `/user/memberships/orgs/${encodeURIComponent(organizationLogin)}`,
      }),
    );
    return membership.state === 'active' ? membership.role : null;
  } catch (error) {
    if (
      error instanceof ApiError &&
      ['provider_not_found', 'provider_access_denied'].includes(error.code)
    )
      return null;
    throw error;
  }
};
