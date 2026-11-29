import { defineApiOperations } from '@inixiative/api-client/operation';
import { fetchNotionPage } from './models/page/fetchNotionPage';
import { fetchNotionPageBlocks } from './models/page/fetchNotionPageBlocks';

export const notionOperations = defineApiOperations({
  'pages.read': fetchNotionPage,
  'blocks.read': fetchNotionPageBlocks,
});
