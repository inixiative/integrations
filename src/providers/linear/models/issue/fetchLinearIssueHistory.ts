import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { objectSchema } from '../../../../utils/objectSchema';
import { select } from '../../../../utils/select';
import { linearGraphqlErrorCode } from '../../linearGraphqlErrorCode';

const kind = 'issue';

export const fetchLinearIssueHistory = makeApiOperation({
  key: 'issues.history.read',
  idempotent: true,
  response: 'graphql',
  errorCode: linearGraphqlErrorCode,
  meta: { name: "Read an issue's history", resourceKind: kind, requiredScopes: ['read'] },
  input: providerOperationInputSchema(['linear'], kind),
  toRequest: ({ resource, limit }) => ({
    headers: acceptJsonHeaders,
    query:
      'query OwnerIssueHistory($id: String!, $first: Int!) { issue(id: $id) { id identifier history(first: $first) { nodes { id createdAt fromTitle toTitle fromState { name } toState { name } fromPriority toPriority actor { id name } } pageInfo { hasNextPage } } } }',
    variables: { id: resource.externalId, first: limit },
  }),
  parse: ({ body }) => {
    const issue = objectSchema.parse(objectSchema.parse(body).issue);
    const history = objectSchema.parse(issue.history);
    const pageInfo = objectSchema.parse(history.pageInfo);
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
      hasMore: pageInfo.hasNextPage === true,
    };
  },
});
