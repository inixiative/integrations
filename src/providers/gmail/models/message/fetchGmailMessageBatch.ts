import { makeApiBatchOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { gmailMessageKind } from './gmailMessageKind';
import { gmailMessageRequest } from './gmailMessageRequest';
import { readGmailMessage } from './readGmailMessage';

export const fetchGmailMessageBatch = makeApiBatchOperation({
  key: 'messages.readBatch',
  idempotent: true,
  meta: {
    name: 'Read several messages in one batch',
    resourceKind: gmailMessageKind,
    requiredScopes: ['https://www.googleapis.com/auth/gmail.readonly'],
  },
  input: z.array(providerOperationInputSchema(['gmail'], gmailMessageKind)),
  batch: { over: 'multipart', path: 'batch/gmail/v1', maxItems: 100 },
  toItemRequest: ({ resource }) => gmailMessageRequest(resource.externalId),
  parseItem: ({ body }) => readGmailMessage(body),
});
