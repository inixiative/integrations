import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { objectSchema } from '../../../../utils/objectSchema';
import { select } from '../../../../utils/select';
import { notionVersion } from '../../notionVersion';
import { notionPageKind } from './notionPageKind';

export const fetchNotionPageBlocks = makeApiOperation({
  key: 'blocks.read',
  idempotent: true,
  response: 'json',
  meta: {
    name: 'Read page blocks',
    resourceKind: notionPageKind,
    requiredScopes: ['Read content'],
  },
  input: providerOperationInputSchema(['notion'], notionPageKind),
  toRequest: ({ resource, limit }) => ({
    path: 'blocks/:pageId/children',
    params: { pageId: resource.externalId },
    query: { page_size: limit },
    headers: { ...acceptJsonHeaders, 'Notion-Version': notionVersion },
  }),
  parse: ({ body }) => {
    const data = objectSchema.parse(body);
    return {
      blocks: z
        .array(z.unknown())
        .parse(data.results)
        .map((item) => {
          const block = objectSchema.parse(item);
          return select(block, ['id', 'type', 'has_children', String(block.type)]);
        }),
      hasMore: data.has_more === true,
    };
  },
});
