import { z } from 'zod';
import { gitObjectIdSchema } from '../github/contracts';

/**
 * Customer-facing Oracle operations (Aron, 2027-01-02, R-2027-01-02-03).
 * An Oracle resource represents one project's Oracle (`externalId` = the Kingdom Project ID).
 * Oracle idles to zero between jobs, so Kingdom executes these operations directly against
 * Kingdom-held ManagedFile and database state (`delivery: 'kingdom'`) without waking a Fly box.
 */
export const oracleResourceKind = 'oracle';

export const oracleOperationSchema = z.enum(['appraisal.read', 'progress.read', 'jobs.create']);
export type OracleOperation = z.infer<typeof oracleOperationSchema>;

export const oracleOperationNames: Record<OracleOperation, string> = {
  'appraisal.read': 'Read live chime and correction appraisal for this project',
  'progress.read': 'Read Oracle progress, weekly counts, schedules, and Warden status',
  'jobs.create': 'Start an Oracle job for this project unless one is running',
};

const count = z.number().int().nonnegative();

export const oracleRegionCategorySchema = z.enum(['process', 'knowledge']);
export type OracleRegionCategory = z.infer<typeof oracleRegionCategorySchema>;

export const oracleAppraiserMissClassSchema = z.enum([
  'knowledge-missing',
  'knowledge-unrecognized',
  'process-trigger-absent',
  'region-too-broad',
  'task-specific',
]);
export type OracleAppraiserMissClass = z.infer<typeof oracleAppraiserMissClassSchema>;

export const oracleCorrectionSignalSchema = z.enum([
  'repeat',
  'explicit',
  'interruption',
  'opener',
]);
export type OracleCorrectionSignal = z.infer<typeof oracleCorrectionSignalSchema>;

export const oraclePointerUsefulnessSchema = z.enum(['helpful', 'vague', 'misleading']);
export type OraclePointerUsefulness = z.infer<typeof oraclePointerUsefulnessSchema>;

export const oracleAgentResponseSchema = z.enum([
  'followed',
  'reasonably_rejected',
  'ignored',
  'misread',
]);
export type OracleAgentResponse = z.infer<typeof oracleAgentResponseSchema>;

const oracleAppraisalCategorySummarySchema = z.object({
  regions: count,
  chimesSpoke: count,
  helpful: count,
  vague: count,
  misleading: count,
  corrections: count,
});

export const oracleAppraisalSummarySchema = z.object({
  at: z.iso.datetime(),
  sessionsAppraised: count,
  chimes: z.object({
    total: count,
    spoke: count,
    silent: count,
    notSent: count,
    failed: count,
    unanswered: count,
    helpful: count,
    vague: count,
    misleading: count,
    followed: count,
    reasonablyRejected: count,
    ignored: count,
    misread: count,
  }),
  corrections: z.object({
    total: count,
    withChime: count,
    withoutChime: count,
    byMissClass: z.object({
      'knowledge-missing': count,
      'knowledge-unrecognized': count,
      'process-trigger-absent': count,
      'region-too-broad': count,
      'task-specific': count,
    }),
  }),
  byCategory: z.object({
    process: oracleAppraisalCategorySummarySchema,
    knowledge: oracleAppraisalCategorySummarySchema,
  }),
});
export type OracleAppraisalSummary = z.infer<typeof oracleAppraisalSummarySchema>;

export const oracleAppraisalRegionRowSchema = z.object({
  regionId: z.string(),
  title: z.string().nullable(),
  category: oracleRegionCategorySchema.nullable(),
  spoke: count,
  helpful: count,
  vague: count,
  misleading: count,
  followed: count,
  reasonablyRejected: count,
  ignored: count,
  misread: count,
  corrections: count,
});
export type OracleAppraisalRegionRow = z.infer<typeof oracleAppraisalRegionRowSchema>;

export const oracleAppraisalCorrectionRowSchema = z.object({
  id: z.string(),
  appraisedAt: z.iso.datetime(),
  signal: oracleCorrectionSignalSchema,
  missClass: oracleAppraiserMissClassSchema,
  regionId: z.string().nullable(),
  regionTitle: z.string().nullable(),
  withChime: z.boolean(),
  theme: z.string().max(80),
});
export type OracleAppraisalCorrectionRow = z.infer<typeof oracleAppraisalCorrectionRowSchema>;

export const oracleAppraisalResultSchema = z.object({
  summary: oracleAppraisalSummarySchema.nullable(),
  regions: z.array(oracleAppraisalRegionRowSchema),
  recentCorrections: z.array(oracleAppraisalCorrectionRowSchema),
});
export type OracleAppraisalResult = z.infer<typeof oracleAppraisalResultSchema>;

export const oracleScheduleSchema = z.enum(['manual', 'nightly', 'weekly']);
export type OracleSchedule = z.infer<typeof oracleScheduleSchema>;

export const oracleDocumentationMergeSchema = z.enum([
  'autoMerge',
  'mergeWhenApproved',
  'waitForApproval',
  'neverMerge',
]);
export type OracleDocumentationMerge = z.infer<typeof oracleDocumentationMergeSchema>;

export const oracleJobStatusSchema = z.enum([
  'started',
  'processed',
  'partial',
  'awaiting-pr',
  'failed',
]);
export type OracleJobStatus = z.infer<typeof oracleJobStatusSchema>;

export const oracleJobSourceSchema = z.enum(['scheduled', 'manual']);
export type OracleJobSource = z.infer<typeof oracleJobSourceSchema>;

export const oracleSchedulePauseReasonSchema = z.enum([
  'interactive_active',
  'provider_cooldown',
  'short_window_busy',
  'weekly_window_exhausted',
  'peak_usage_hour',
  'capacity_unavailable',
  'budget_exhausted',
  'model_login_missing',
  'no_eligible_capacity',
]);
export type OracleSchedulePauseReason = z.infer<typeof oracleSchedulePauseReasonSchema>;

export const oracleFixtureSizesSchema = z.object({ small: count, medium: count, large: count });
export type OracleFixtureSizes = z.infer<typeof oracleFixtureSizesSchema>;

export const oracleWardenRatingSchema = z.object({
  at: z.iso.datetime(),
  tasks: count,
  helped: count,
  pointers: count,
  used: count,
});
export type OracleWardenRating = z.infer<typeof oracleWardenRatingSchema>;

export const oracleWardenWaitsSchema = z.object({
  reason: z.enum([
    'docsPull',
    'noImprovement',
    'tooLittleWork',
    'nextTest',
    'noChorus',
    'missingAccess',
    'failed',
  ]),
  filter: z.enum(['sorted', 'sealed', 'fresh', 'onMain', 'task', 'documented']).optional(),
  since: z.iso.datetime(),
  pull: z
    .object({ number: z.number().int().positive(), url: z.url({ protocol: /^https$/ }) })
    .optional(),
  testAfter: z.iso.datetime().optional(),
});
export type OracleWardenWaits = z.infer<typeof oracleWardenWaitsSchema>;

export const oracleAutomatonSetupStatusSchema = z.object({
  status: z.enum(['unverified', 'verifying', 'verified', 'needs_intervention']),
  profile: z.enum(['offline-unit', 'ephemeral-services']),
  recipeDigest: z.string().regex(/^[0-9a-f]{64}$/),
  manifestDigest: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
  verifiedCommit: gitObjectIdSchema.optional(),
  verifiedAt: z.iso.datetime().optional(),
  imageId: z.string().min(1).optional(),
  checks: z.array(
    z.object({
      name: z.string().min(1),
      passed: z.boolean(),
      exitCode: z.number().int(),
      durationMs: count,
    }),
  ),
  reason: z
    .enum([
      'missing_manifest',
      'unsupported_package_manager',
      'install_failed',
      'prepare_unavailable',
      'prepare_failed',
      'services_failed',
      'baseline_checks_failed',
      'private_registry_auth_required',
    ])
    .optional(),
  actionHint: z.string().max(400).optional(),
  failure: z
    .object({
      command: z.string().min(1).optional(),
      exitCode: z.number().int().optional(),
      outputTail: z.string(),
    })
    .optional(),
});
export type OracleAutomatonSetupStatus = z.infer<typeof oracleAutomatonSetupStatusSchema>;

export const oracleProgressResultSchema = z.object({
  isRunning: z.boolean(),
  lastFinishedAt: z.string().nullable(),
  lastFinishedStatus: oracleJobStatusSchema.nullable(),
  schedule: oracleScheduleSchema,
  schedulePause: z
    .object({
      reason: oracleSchedulePauseReasonSchema,
      resumeAt: z.iso.datetime().nullable(),
    })
    .nullable(),
  documentationMerge: oracleDocumentationMergeSchema,
  instructionsMerge: oracleDocumentationMergeSchema,
  tokensPerScheduledJob: count.nullable(),
  weeks: z.array(
    z.object({
      start: z.string(),
      tokens: count,
      cachedTokens: count,
      experiments: count,
    }),
  ),
  experimentCount: count,
  lastExperimentAt: z.string().nullable(),
  fixtureSizes: oracleFixtureSizesSchema.nullable(),
  wardenRating: oracleWardenRatingSchema.nullable(),
  wardensLiveSince: z.string().nullable(),
  wardenWaits: oracleWardenWaitsSchema.nullable(),
  automatonSetup: oracleAutomatonSetupStatusSchema.nullable(),
});
export type OracleProgressResult = z.infer<typeof oracleProgressResultSchema>;

export const oracleJobCreateResultSchema = z.union([
  z.object({
    triggered: z.literal(true),
    jobId: z.uuid(),
    commit: gitObjectIdSchema,
    source: oracleJobSourceSchema,
  }),
  z.object({
    triggered: z.literal(false),
    reason: z.enum([
      'already_running',
      'disabled',
      'missing_prerequisites',
      'missing_signet',
      'service_unavailable',
    ]),
    jobId: z.uuid().nullable(),
  }),
]);
export type OracleJobCreateResult = z.infer<typeof oracleJobCreateResultSchema>;

export const oracleResultSchemas = {
  'appraisal.read': oracleAppraisalResultSchema,
  'progress.read': oracleProgressResultSchema,
  'jobs.create': oracleJobCreateResultSchema,
} as const satisfies Record<OracleOperation, z.ZodType>;

export type OracleOperationResultOf<O extends OracleOperation> = z.infer<
  (typeof oracleResultSchemas)[O]
>;
