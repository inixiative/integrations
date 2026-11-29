import { makeApiOperation } from '@inixiative/api-client/operation';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';
import { objectSchema } from '../../../../utils/objectSchema';
import { select } from '../../../../utils/select';

const kind = 'file';
const fields = ['id', 'name', 'mimeType', 'description', 'modifiedTime', 'size'];

export const fetchDriveFile = makeApiOperation({
  key: 'files.read',
  idempotent: true,
  response: 'json',
  meta: {
    name: 'Read file metadata',
    resourceKind: kind,
    requiredScopes: ['https://www.googleapis.com/auth/drive.metadata.readonly'],
  },
  input: providerOperationInputSchema(['drive'], kind),
  toRequest: ({ resource }) => ({
    path: 'files/:fileId',
    headers: acceptJsonHeaders,
    params: { fileId: resource.externalId },
    query: { fields: fields.join(','), supportsAllDrives: 'true' },
  }),
  parse: ({ body }) => select(objectSchema.parse(body), fields),
});
