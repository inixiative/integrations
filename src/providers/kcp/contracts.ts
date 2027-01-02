import { lensVisit, listFields, type ValidationResult, walkLensPath } from '@inixiative/json-rules';
import {
  describeWhetherLensFiltersOperationRows,
  type GrantLens,
  type OperationScope,
  type RelayedOperationCatalog,
  relayedOperationCommonRefusals,
  validateOperationsInScope,
} from '@inixiative/signet/contracts';
import { z } from 'zod';

/**
 * KCP (Kingdom CLI protocol) device operations (`R-2026-12-30-03`).
 * A KCP installation is a paired device integration (`delivery: 'installationSocket'`), sharing the
 * same `InstallationSocket` + `relayedOperations` tunnel Foundry and Chorus use. Each device holds
 * one `device` resource (`externalId` = the installation id). Signets are the sole limiter:
 * onboarding proposes a short-lived Setup Signet covering `kcpSetupOperations`, while `command.run`
 * is excluded by default and supports json-rules lens narrowing over `KcpCommandCall` (`command`, `cwd`).
 */
export const kcpDeviceResourceKind = 'device';

export const kcpDeviceIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/)
  .refine((id) => !id.includes('..'), 'Invalid device id');

const BIDI_OR_FORMAT = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/;
const hasUnsafeControlOrBidi = (value: string): boolean => {
  if (BIDI_OR_FORMAT.test(value)) return true;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) return true;
  }
  return false;
};

const safeLabelSchema = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine(
      (value) => !hasUnsafeControlOrBidi(value),
      'Must not contain control or bidi characters',
    );

/** Bare executable name only (no slashes, whitespace, traversal, or control/bidi chars) so lenses match unambiguously. */
export const kcpCommandNameSchema = z
  .string()
  .regex(/^[A-Za-z0-9._+-]{1,128}$/, 'Command must be a bare executable name')
  .refine((name) => name !== '.' && name !== '..', 'Invalid command name');

const isCanonicalAbsolutePath = (value: string): boolean => {
  if (!value.startsWith('/') || value.includes('\\') || hasUnsafeControlOrBidi(value)) return false;
  if (value === '/') return true;
  if (value.endsWith('/')) return false;
  return value
    .slice(1)
    .split('/')
    .every((segment) => segment.length > 0 && segment !== '.' && segment !== '..');
};

/** Canonical absolute POSIX path (no traversal, backslashes, trailing slash, or control/bidi chars) so `cwd` lenses cannot be bypassed. */
export const kcpPathSchema = z
  .string()
  .min(1)
  .max(1024)
  .refine(isCanonicalAbsolutePath, 'Path must be a canonical absolute POSIX path');

export const kcpOutputLimit = 64_000;
export const kcpCommandTimeoutLimitMs = 120_000;

export const kcpDaemonServiceSchema = z.enum(['foundry', 'archive', 'kcp']);
export type KcpDaemonService = z.infer<typeof kcpDaemonServiceSchema>;

export const kcpDaemonAutoUpdateSchema = z.enum(['off', 'check', 'apply']);
export type KcpDaemonAutoUpdate = z.infer<typeof kcpDaemonAutoUpdateSchema>;

export const kcpDaemonServiceStatusSchema = z.object({
  id: kcpDaemonServiceSchema,
  registered: z.boolean(),
  enabled: z.boolean(),
  autoUpdate: kcpDaemonAutoUpdateSchema,
  updateCheckSeconds: z.number().int().min(30).max(86_400),
  runtime: z.string().max(32).nullable(),
  runtimeVersion: z.string().max(64).nullable(),
  stable: z.string().max(128).nullable(),
  previous: z.string().max(128).nullable(),
  candidate: z.string().max(128).nullable(),
  holdReason: z.enum(['stopped', 'terminal', 'bootFailures']).nullable(),
  runningUnits: z.number().int().min(0).max(32),
  totalUnits: z.number().int().min(0).max(32),
});
export type KcpDaemonServiceStatus = z.infer<typeof kcpDaemonServiceStatusSchema>;

export const kcpOperationSchema = z.enum([
  'device.inspect',
  'archive.setup',
  'foundry.setup',
  'claudeCode.wire',
  'daemon.status',
  'daemon.configure',
  'daemon.update',
  'command.run',
]);
export type KcpOperation = z.infer<typeof kcpOperationSchema>;

/** Premade Setup Signet operations for onboarding (explicitly excludes `command.run`). */
export const kcpSetupOperations = [
  'device.inspect',
  'archive.setup',
  'foundry.setup',
  'claudeCode.wire',
  'daemon.status',
  'daemon.configure',
  'daemon.update',
] as const satisfies readonly KcpOperation[];

export const kcpOperationNames: Record<KcpOperation, string> = {
  'device.inspect': 'Check local tools, repository match, and Archive/editor connection state',
  'archive.setup': 'Set up Local Archive and connect it to Hosted Archive',
  'foundry.setup': 'Connect Foundry ACP to this project Chorus and local editors',
  'claudeCode.wire': 'Wire and verify Claude Code terminal connection for this project',
  'daemon.status': 'Inspect status, versions, and update settings for local background services',
  'daemon.configure':
    'Enable, disable, or change auto-update settings for local background services',
  'daemon.update':
    'Trigger an update check/apply for a local background service from blessed releases',
  'command.run': 'Run a command on this device (narrowable by Signet lens)',
};

export const kcpInputSchemas = {
  'device.inspect': z.strictObject({
    repoSlug: safeLabelSchema(256).optional(),
    projectId: z.uuid().optional(),
  }),
  'archive.setup': z.strictObject({
    organizationId: z.uuid(),
    projectId: z.uuid(),
    libraryResourceId: z.uuid().optional(),
    repoPath: kcpPathSchema.optional(),
    confirmCapture: z.boolean().optional(),
    setupCode: safeLabelSchema(32).optional(),
  }),
  'foundry.setup': z.strictObject({
    chorusResourceId: z.uuid(),
    ownerRef: safeLabelSchema(256),
    repository: safeLabelSchema(256).optional(),
    repoPath: kcpPathSchema.optional(),
    setupCode: safeLabelSchema(32).optional(),
  }),
  'claudeCode.wire': z.strictObject({
    projectId: z.uuid(),
    chorusResourceId: z.uuid().optional(),
    repoPath: kcpPathSchema.optional(),
    verify: z.boolean().optional(),
  }),
  'daemon.status': z.strictObject({
    service: kcpDaemonServiceSchema.optional(),
  }),
  'daemon.configure': z.strictObject({
    service: kcpDaemonServiceSchema,
    enabled: z.boolean().optional(),
    autoUpdate: kcpDaemonAutoUpdateSchema.nullable().optional(),
    updateCheckSeconds: z.number().int().min(30).max(86_400).nullable().optional(),
  }),
  'daemon.update': z.strictObject({
    service: kcpDaemonServiceSchema,
  }),
  'command.run': z.strictObject({
    command: kcpCommandNameSchema,
    args: z
      .array(
        z
          .string()
          .max(4_096)
          .refine((s) => !s.includes('\0'), 'Null byte not allowed'),
      )
      .max(64),
    cwd: kcpPathSchema.optional(),
    timeoutMs: z.number().int().min(1_000).max(kcpCommandTimeoutLimitMs).optional(),
  }),
} as const satisfies Record<KcpOperation, z.ZodObject>;

/** Flat context fields Kingdom attaches to every relayed KCP `operation.request`. */
export const kcpOperationContextSchema = z.strictObject({
  deviceId: kcpDeviceIdSchema,
});
export type KcpOperationContext = z.infer<typeof kcpOperationContextSchema>;

export const kcpRefusalSchema = z.enum([
  ...relayedOperationCommonRefusals,
  'command_not_found',
  'permission_denied',
  'timed_out',
  'prerequisite_missing',
  'capture_declined',
]);
export type KcpRefusal = z.infer<typeof kcpRefusalSchema>;

export const kcpDeniedRefusals = [
  'permission_denied',
  'capture_declined',
] as const satisfies readonly KcpRefusal[];

const sharedRelayed = {
  context: kcpOperationContextSchema,
  refusals: kcpRefusalSchema,
  deniedRefusals: kcpDeniedRefusals,
} as const;

export const kcpRelayedOperations = {
  'device.inspect': {
    ...sharedRelayed,
    input: kcpInputSchemas['device.inspect'],
    result: z.object({
      platform: z.string().min(1).max(64),
      hostname: z.string().min(1).max(256),
      cwd: z.string().max(1024),
      nodeVersion: z.string().max(64).nullable(),
      bunInstalled: z.boolean(),
      dockerAvailable: z.boolean(),
      claudeCliAvailable: z.boolean(),
      repoSlug: z.string().max(256).nullable(),
      repoMatched: z.boolean(),
      matchedRepoPaths: z.array(z.string().max(1024)).max(16).optional(),
      archiveRunning: z.boolean(),
      claudeWired: z.boolean(),
      foundryConnected: z.boolean(),
    }),
    timeoutMs: 15_000,
  },
  'archive.setup': {
    ...sharedRelayed,
    input: kcpInputSchemas['archive.setup'],
    result: z.object({
      configured: z.boolean(),
      sourceId: z.string().max(128).nullable(),
      archiveUrl: z.string().max(512).nullable(),
      publishedProject: z.string().max(256).nullable(),
      collectorsInstalled: z.boolean(),
      message: z.string().max(1_000),
    }),
    timeoutMs: 180_000,
  },
  'foundry.setup': {
    ...sharedRelayed,
    input: kcpInputSchemas['foundry.setup'],
    result: z.object({
      connected: z.boolean(),
      editorsConfigured: z.array(z.string().max(128)).max(32),
      message: z.string().max(1_000),
    }),
    timeoutMs: 120_000,
  },
  'claudeCode.wire': {
    ...sharedRelayed,
    input: kcpInputSchemas['claudeCode.wire'],
    result: z.object({
      wired: z.boolean(),
      verified: z.boolean(),
      configPath: z.string().max(1024).nullable(),
      details: z.string().max(2_000),
    }),
    timeoutMs: 30_000,
  },
  'daemon.status': {
    ...sharedRelayed,
    input: kcpInputSchemas['daemon.status'],
    result: z.object({
      services: z.array(kcpDaemonServiceStatusSchema).max(8),
    }),
    timeoutMs: 15_000,
  },
  'daemon.configure': {
    ...sharedRelayed,
    input: kcpInputSchemas['daemon.configure'],
    result: z.object({
      service: kcpDaemonServiceStatusSchema,
    }),
    timeoutMs: 30_000,
  },
  'daemon.update': {
    ...sharedRelayed,
    input: kcpInputSchemas['daemon.update'],
    result: z.object({
      service: kcpDaemonServiceSchema,
      state: z.enum([
        'queued',
        'staged',
        'available',
        'alreadyCurrent',
        'disabled',
        'notInstalled',
        'failed',
      ]),
      target: z.string().max(128).optional(),
      detail: z.string().max(1_000).optional(),
    }),
    timeoutMs: 120_000,
  },
  'command.run': {
    ...sharedRelayed,
    input: kcpInputSchemas['command.run'],
    result: z.object({
      exitCode: z.number().int().nullable(),
      stdout: z.string().max(kcpOutputLimit),
      stderr: z.string().max(kcpOutputLimit),
      timedOut: z.boolean(),
    }),
    timeoutMs: kcpCommandTimeoutLimitMs,
  },
} as const satisfies RelayedOperationCatalog;

/** Row-filterable KCP operations: lets Signet lenses narrow which commands and directories `command.run` may execute. */
export const kcpCallRowDefinitions = {
  'command.run': {
    model: 'KcpCommandCall',
    fields: ['command', 'cwd'] as readonly string[],
    rows: (input: Record<string, unknown>) => [
      {
        command: typeof input.command === 'string' ? input.command : '',
        cwd: typeof input.cwd === 'string' ? input.cwd : '',
      },
    ],
  },
} as const;

type KcpCallRowKey = keyof typeof kcpCallRowDefinitions;
const isKcpCallRowKey = (operation: string): operation is KcpCallRowKey =>
  Object.hasOwn(kcpCallRowDefinitions, operation);

const hasAncestorWhere = (lens: GrantLens['lens'], operation: string): boolean => {
  const segments = operation.split('.');
  for (let i = 0; i < segments.length; i++) {
    const prefix = segments.slice(0, i).join('.');
    const visit = lensVisit(lens, prefix);
    if (visit && visit.whereClauses.length > 0) return true;
  }
  return false;
};

export const validateKcpOperationLens = (
  operation: KcpOperation,
  grant: GrantLens,
): ValidationResult => {
  if (!grant.narrowed) return { ok: true, errors: [] };
  if (!isKcpCallRowKey(operation)) {
    const resolved = walkLensPath(grant.lens, operation);
    if (resolved.outcome === 'resolved' && resolved.terminal.entry.kind === 'scalar') {
      if (!hasAncestorWhere(grant.lens, operation)) return { ok: true, errors: [] };
      return {
        ok: false,
        errors: [
          {
            path: operation,
            message: `Row filtering is not supported on ${operation}`,
            code: 'invalid_lens',
          },
        ],
      };
    }
    if (!describeWhetherLensFiltersOperationRows(grant.lens, operation))
      return { ok: true, errors: [] };
    return {
      ok: false,
      errors: [
        {
          path: operation,
          message: `Row filtering is not supported on ${operation}`,
          code: 'invalid_lens',
        },
      ],
    };
  }
  if (!describeWhetherLensFiltersOperationRows(grant.lens, operation))
    return { ok: true, errors: [] };
  const allowed = kcpCallRowDefinitions[operation].fields;
  const visit = lensVisit(grant.lens, operation);
  const valid = Boolean(
    visit &&
      visit.whereClauses.length > 0 &&
      visit.whereClauses.flatMap(listFields).every((field) => allowed.includes(field)),
  );
  if (valid) return { ok: true, errors: [] };
  return {
    ok: false,
    errors: [
      {
        path: operation,
        message: `Filtering ${operation} may only reference ${allowed.join(', ')}`,
        code: 'invalid_lens',
      },
    ],
  };
};

export const validateKcpGrantLens = (scope: OperationScope, grant: GrantLens) =>
  validateOperationsInScope(scope, kcpOperationSchema.options, (operation) =>
    validateKcpOperationLens(operation, grant),
  );
