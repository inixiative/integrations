import { defineApiOperations } from '@inixiative/api-client/operation';
import { fetchLinearIssue } from './models/issue/fetchLinearIssue';
import { fetchLinearIssueHistory } from './models/issue/fetchLinearIssueHistory';

export const linearOperations = defineApiOperations({
  'issues.read': fetchLinearIssue,
  'issues.history.read': fetchLinearIssueHistory,
});
