import { defineApiOperations } from '@inixiative/api-client/operation';
import { fetchConfluencePage } from './models/page/fetchConfluencePage';

export const confluenceOperations = defineApiOperations({ 'pages.read': fetchConfluencePage });
