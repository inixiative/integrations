import { z } from 'zod';
import type { capacityWindowSchema } from './capacityWindowSchema';

/** The limits Google's own models share. Their ids are the ones agent-session reports for the same limits. */
const ANTIGRAVITY_WINDOWS: Partial<Record<string, { id: string; windowMinutes: number }>> = {
  'gemini-5h': { id: 'five_hour', windowMinutes: 5 * 60 },
  'gemini-weekly': { id: 'weekly', windowMinutes: 7 * 24 * 60 },
};

const quotaSummarySchema = z.object({
  groups: z.array(
    z.object({
      buckets: z.array(
        z.object({
          bucketId: z.string(),
          remainingFraction: z.number().min(0).max(1),
          resetTime: z.string().optional(),
        }),
      ),
    }),
  ),
});

/** An Antigravity login's limits, from the answer to `retrieveUserQuotaSummary`: Google names them on no other answer. */
export const readAntigravityWindows = (
  quotaSummary: unknown,
): z.infer<typeof capacityWindowSchema>[] => {
  const summary = quotaSummarySchema.safeParse(quotaSummary);
  // why: a malformed answer must never throw into the gateway, as with a malformed header
  if (!summary.success) return [];
  return summary.data.groups
    .flatMap(({ buckets }) => buckets)
    .flatMap(({ bucketId, remainingFraction, resetTime }) => {
      const window = ANTIGRAVITY_WINDOWS[bucketId];
      const resetsAt = Date.parse(resetTime ?? '');
      return window
        ? [
            {
              ...window,
              usedPercent: Number(((1 - remainingFraction) * 100).toFixed(5)),
              resetsAt: Number.isFinite(resetsAt) ? resetsAt : null,
            },
          ]
        : [];
    });
};
