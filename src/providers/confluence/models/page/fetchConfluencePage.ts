import { makeApiOperation } from '@inixiative/api-client/operation';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { objectSchema } from '../../../../utils/objectSchema';
import { select } from '../../../../utils/select';

const kind = 'page';

export const fetchConfluencePage = makeApiOperation({
  key: 'pages.read',
  idempotent: true,
  response: 'json',
  meta: { name: 'Read a page', resourceKind: kind, requiredScopes: ['read:page:confluence'] },
  input: providerOperationInputSchema(['confluence'], kind),
  toRequest: ({ resource, configuration }) => ({
    path: ':cloudId/wiki/api/v2/pages/:pageId',
    headers: acceptJsonHeaders,
    params: { cloudId: configuration.cloudId, pageId: resource.externalId },
    query: { 'body-format': 'storage' },
  }),
  parse: ({ body }) =>
    select(objectSchema.parse(body), ['id', 'title', 'status', 'body', 'version']),
});
