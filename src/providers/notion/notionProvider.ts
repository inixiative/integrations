import { catalogOperations } from '../../catalog/catalogOperations';
import type { ProviderDefinition } from '../../contracts';
import { notionApiBaseUrl } from './notionApiBaseUrl';
import { notionOperations } from './notionOperations';

export const notionProvider: ProviderDefinition = {
  key: 'notion',
  name: 'Notion',
  documentationUrl: 'https://developers.notion.com/reference/get-block-children',
  authMethods: ['bearer', 'oauth2'],
  apiBaseUrl: notionApiBaseUrl,
  operations: catalogOperations(notionOperations),
};
