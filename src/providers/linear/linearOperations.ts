import { defineApiOperations } from '@inixiative/api-client/operation';
import { fetchLinearIssue } from './models/issue/fetchLinearIssue';

export const linearOperations = defineApiOperations({ 'issues.read': fetchLinearIssue });
