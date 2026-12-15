import { ApiError } from '@inixiative/api-client';
import { z } from 'zod';
import { objectSchema } from '../../../../utils/objectSchema';

export const linearIssueIdSchema = z.string().min(1).max(128);

export const readLinearTeamIssue = (body: unknown, teamId: string) => {
  const issue = objectSchema.parse(objectSchema.parse(body).issue);
  const team = objectSchema.parse(issue.team);
  if (team.id !== teamId) throw new ApiError('provider_not_found', 404);
  return issue;
};
