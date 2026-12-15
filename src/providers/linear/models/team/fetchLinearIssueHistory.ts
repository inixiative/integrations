import { makeApiOperation } from '@inixiative/api-client/operation';
import { cursorSchema } from '@inixiative/signet/contracts';
import { z } from 'zod';
import { cursorPage } from '../../../../operations/cursorPage';
import { graphqlErrorCode } from '../../../../operations/graphqlErrorCode';
import { graphqlPageInfoSchema } from '../../../../operations/graphqlPageInfoSchema';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { objectSchema } from '../../../../utils/objectSchema';
import { select } from '../../../../utils/select';
import { linearIssueIdSchema } from './linearIssueIdSchema';
import { linearTeam } from './linearTeam';
import { readLinearTeamIssue } from './readLinearTeamIssue';

export const fetchLinearIssueHistory = makeApiOperation({
  key: 'issues.history.read',
  idempotent: true,
  response: 'graphql',
  errorCode: graphqlErrorCode,
  meta: {
    name: "Read an issue's history",
    resourceKind: linearTeam.kind,
    requiredScopes: ['read'],
  },
  input: providerOperationInputSchema(
    ['linear'],
    linearTeam.kind,
    z.strictObject({
      issueId: linearIssueIdSchema,
      cursor: cursorSchema.optional(),
    }),
  ),
  toRequest: ({ input, limit }) => ({
    headers: acceptJsonHeaders,
    query:
      'query OwnerIssueHistory($id: String!, $first: Int!, $after: String) { issue(id: $id) { id identifier team { id } history(first: $first, after: $after) { nodes { id createdAt fromTitle toTitle fromState { name } toState { name } fromPriority toPriority actor { id name } } pageInfo { hasNextPage endCursor } } } }',
    variables: {
      id: input.issueId,
      first: limit,
      ...(input.cursor ? { after: input.cursor } : {}),
    },
  }),
  parse: ({ body }, { resource }) => {
    const issue = readLinearTeamIssue(body, resource.externalId);
    const history = objectSchema.parse(issue.history);
    const pageInfo = graphqlPageInfoSchema.parse(history.pageInfo);
    return {
      ...select(issue, ['id', 'identifier']),
      history: z
        .array(z.unknown())
        .parse(history.nodes)
        .map((node) =>
          select(node, [
            'id',
            'createdAt',
            'fromTitle',
            'toTitle',
            'fromState',
            'toState',
            'fromPriority',
            'toPriority',
            'actor',
          ]),
        ),
      ...cursorPage(pageInfo.hasNextPage, pageInfo.endCursor),
    };
  },
});
