import { makeApiOperation } from '@inixiative/api-client/operation';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { objectSchema } from '../../../../utils/objectSchema';
import { select } from '../../../../utils/select';
import { linearGraphqlErrorCode } from '../../linearGraphqlErrorCode';

const kind = 'issue';

export const fetchLinearIssue = makeApiOperation({
  key: 'issues.read',
  idempotent: true,
  response: 'graphql',
  errorCode: linearGraphqlErrorCode,
  meta: { name: 'Read an issue', resourceKind: kind, requiredScopes: ['read'] },
  input: providerOperationInputSchema(['linear'], kind),
  toRequest: ({ resource }) => ({
    headers: acceptJsonHeaders,
    query:
      'query OwnerIssue($id: String!) { issue(id: $id) { id identifier title description url state { name } } }',
    variables: { id: resource.externalId },
  }),
  parse: ({ body }) =>
    select(objectSchema.parse(body).issue, [
      'id',
      'identifier',
      'title',
      'description',
      'url',
      'state',
    ]),
});
