import { ApiError } from '@inixiative/api-client';

export const readGithubRepositoryItem = <T extends { repository: { nameWithOwner: string } }>(
  item: T | null | undefined,
  fullName: string,
): T => {
  if (!item || item.repository.nameWithOwner.toLowerCase() !== fullName)
    throw new ApiError('provider_not_found', 404);
  return item;
};
