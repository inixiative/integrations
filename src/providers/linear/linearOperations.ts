import { defineApiOperations } from '@inixiative/api-client/operation';
import { fetchLinearIssue } from './models/team/fetchLinearIssue';
import { fetchLinearIssueHistory } from './models/team/fetchLinearIssueHistory';

export const linearOperations = defineApiOperations({
  'issues.read': fetchLinearIssue,
  'issues.history.read': fetchLinearIssueHistory,
});
