import { ApiError } from '@inixiative/api-client';

export const cursorPage = (hasMore: boolean, cursor: string | null | undefined) => {
  const normalized = typeof cursor === 'string' && cursor.length > 0 ? cursor : null;
  if (hasMore && !normalized) throw new ApiError('provider_invalid_response', 502);
  return {
    hasMore: Boolean(hasMore && normalized),
    nextCursor: hasMore ? normalized : null,
  };
};
