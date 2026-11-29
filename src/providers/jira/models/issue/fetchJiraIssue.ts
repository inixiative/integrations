import { makeApiOperation } from '@inixiative/api-client/operation';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { objectSchema } from '../../../../utils/objectSchema';
import { select } from '../../../../utils/select';

const kind = 'issue';

export const fetchJiraIssue = makeApiOperation({
  key: 'issues.read',
  idempotent: true,
  response: 'json',
  meta: { name: 'Read an issue', resourceKind: kind, requiredScopes: ['read:jira-work'] },
  input: providerOperationInputSchema(['jira'], kind),
  toRequest: ({ resource, configuration }) => ({
    path: ':cloudId/rest/api/3/issue/:issueId',
    headers: acceptJsonHeaders,
    params: { cloudId: configuration.cloudId, issueId: resource.externalId },
    query: { fields: 'summary,description,status' },
  }),
  parse: ({ body }) => select(objectSchema.parse(body), ['id', 'key', 'fields']),
});
