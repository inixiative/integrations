import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { graphqlErrorCode } from '../../../../operations/graphqlErrorCode';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { select } from '../../../../utils/select';
import { linearIssueIdSchema } from './linearIssueIdSchema';
import { linearTeam } from './linearTeam';
import { readLinearTeamIssue } from './readLinearTeamIssue';

export const fetchLinearIssue = makeApiOperation({
  key: 'issues.read',
  idempotent: true,
  response: 'graphql',
  errorCode: graphqlErrorCode,
  meta: {
    name: 'Read an issue',
    resourceKind: linearTeam.kind,
    requiredScopes: ['read'],
  },
  input: providerOperationInputSchema(
    ['linear'],
    linearTeam.kind,
    z.strictObject({ issueId: linearIssueIdSchema }),
  ),
  toRequest: ({ input }) => ({
    headers: acceptJsonHeaders,
    query:
      'query OwnerIssue($id: String!) { issue(id: $id) { id identifier title description url team { id } state { name } } }',
    variables: { id: input.issueId },
  }),
  parse: ({ body }, { resource }) =>
    select(readLinearTeamIssue(body, resource.externalId), [
      'id',
      'identifier',
      'title',
      'description',
      'url',
      'state',
    ]),
});
