import type { ApiRequestInput } from '@inixiative/api-client/http';

// why: Gmail repeats metadataHeaders once per header, and a query record holds each key once.
const metadataQuery =
  'format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date';

export const gmailMessageRequest = (messageId: string): ApiRequestInput => ({
  path: `gmail/v1/users/me/messages/:messageId?${metadataQuery}`,
  params: { messageId },
});
