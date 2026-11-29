import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { linearGraphqlErrorCode } from '../../linearGraphqlErrorCode';

const workspaceSchema = z.object({
  organization: z.object({ id: z.string().min(1), urlKey: z.string() }),
  teams: z.object({
    pageInfo: z.object({ hasNextPage: z.boolean() }),
    nodes: z.array(
      z.object({
        id: z.string().min(1),
        key: z.string(),
        name: z.string(),
        private: z.boolean(),
      }),
    ),
  }),
});

export const fetchLinearWorkspace = makeApiOperation({
  key: 'workspace.read',
  idempotent: true,
  response: 'graphql',
  errorCode: linearGraphqlErrorCode,
  input: z.strictObject({}),
  toRequest: () => ({
    headers: acceptJsonHeaders,
    query:
      'query Workspace { organization { id urlKey } teams(first: 250) { pageInfo { hasNextPage } nodes { id key name private } } }',
  }),
  parse: ({ body }) => {
    const workspace = workspaceSchema.parse(body);
    return {
      organizationId: workspace.organization.id,
      teams: workspace.teams.nodes,
      truncated: workspace.teams.pageInfo.hasNextPage,
    };
  },
});
