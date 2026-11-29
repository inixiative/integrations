import { defineApiOperations } from '@inixiative/api-client/operation';
import { listGmailLabelMessages } from './models/label/listGmailLabelMessages';
import { fetchGmailMessage } from './models/message/fetchGmailMessage';
import { fetchGmailMessageBatch } from './models/message/fetchGmailMessageBatch';

export const gmailOperations = defineApiOperations({
  'messages.list': listGmailLabelMessages,
  'messages.read': fetchGmailMessage,
  'messages.readBatch': fetchGmailMessageBatch,
});
