import { makeApiOperation } from '@inixiative/api-client/operation';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { objectSchema } from '../../../../utils/objectSchema';
import { select } from '../../../../utils/select';
import { notionVersion } from '../../notionVersion';
import { notionPageKind } from './notionPageKind';

export const fetchNotionPage = makeApiOperation({
  key: 'pages.read',
  idempotent: true,
  response: 'json',
  meta: {
    name: 'Read page properties',
    resourceKind: notionPageKind,
    requiredScopes: ['Read content'],
  },
  input: providerOperationInputSchema(['notion'], notionPageKind),
  toRequest: ({ resource }) => ({
    path: 'pages/:pageId',
    params: { pageId: resource.externalId },
    headers: { ...acceptJsonHeaders, 'Notion-Version': notionVersion },
  }),
  parse: ({ body }) =>
    select(objectSchema.parse(body), [
      'id',
      'properties',
      'created_time',
      'last_edited_time',
      'archived',
    ]),
});
