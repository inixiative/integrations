import type { ApiRequestInput } from '@inixiative/api-client/http';

export const gmailMessageRequest = (messageId: string): ApiRequestInput => ({
  path: 'gmail/v1/users/me/messages/:messageId',
  params: { messageId },
  query: { format: 'metadata', metadataHeaders: ['From', 'To', 'Subject', 'Date'] },
});
