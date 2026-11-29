import type { ApiRequestInput } from '@inixiative/api-client/http';
import { acceptJsonHeaders } from '../../../../utils/acceptJsonHeaders';

export const gmailMessageRequest = (messageId: string): ApiRequestInput => ({
  path: 'gmail/v1/users/me/messages/:messageId',
  headers: acceptJsonHeaders,
  params: { messageId },
  query: { format: 'metadata', metadataHeaders: ['From', 'To', 'Subject', 'Date'] },
});
