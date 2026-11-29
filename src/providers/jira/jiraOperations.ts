import { defineApiOperations } from '@inixiative/api-client/operation';
import { fetchJiraIssue } from './models/issue/fetchJiraIssue';

export const jiraOperations = defineApiOperations({ 'issues.read': fetchJiraIssue });
