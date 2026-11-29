import { makeApiOperation } from '@inixiative/api-client/operation';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { gmailMessageKind } from './gmailMessageKind';
import { gmailMessageRequest } from './gmailMessageRequest';
import { readGmailMessage } from './readGmailMessage';

export const fetchGmailMessage = makeApiOperation({
  key: 'messages.read',
  idempotent: true,
  response: 'json',
  meta: {
    name: 'Read a message',
    resourceKind: gmailMessageKind,
    requiredScopes: ['https://www.googleapis.com/auth/gmail.readonly'],
  },
  input: providerOperationInputSchema(['gmail'], gmailMessageKind),
  toRequest: ({ resource }) => gmailMessageRequest(resource.externalId),
  parse: ({ body }) => readGmailMessage(body),
});
