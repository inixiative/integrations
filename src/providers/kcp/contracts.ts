import { lensVisit, listFields, type ValidationResult } from '@inixiative/json-rules';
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
  .regex(/^[A-Za-z0-9_.-]{1,128}$/)
  .refine((id) => id !== '.' && id !== '..', 'Invalid device id');

const noNullOrControl = (value: string) => {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return false;
  }
  return true;
};

const noNullByte = (value: string) => !value.includes('\0');

export const kcpCommandNameSchema = z
  .string()
  .min(1)
  .max(256)
  .refine(noNullOrControl, 'Command must not contain control characters');

export const kcpPathSchema = z
  .string()
  .min(1)
  .max(1024)
  .refine(noNullOrControl, 'Path must not contain control characters');

export const kcpOutputLimit = 64_000;

export const kcpOperationSchema = z.enum([
  'device.inspect',
  'archive.setup',
  'foundry.setup',
  'claudeCode.wire',
  'command.run',
]);
export type KcpOperation = z.infer<typeof kcpOperationSchema>;

/** Premade Setup Signet operations for onboarding (explicitly excludes `command.run`). */
export const kcpSetupOperations = [
  'device.inspect',
  'archive.setup',
  'foundry.setup',
  'claudeCode.wire',
] as const satisfies readonly KcpOperation[];

export const kcpOperationNames: Record<KcpOperation, string> = {
  'device.inspect': 'Check local tools, repository match, and Archive/editor connection state',
  'archive.setup': 'Set up Local Archive and connect it to Hosted Archive',
  'foundry.setup': 'Connect Foundry ACP to this project Chorus and local editors',
  'claudeCode.wire': 'Wire and verify Claude Code terminal connection for this project',
  'command.run': 'Run a command on this device (narrowable by Signet lens)',
};

export const kcpInputSchemas = {
  'device.inspect': z.strictObject({
    repoSlug: z.string().min(1).max(256).optional(),
    projectId: z.uuid().optional(),
  }),
  'archive.setup': z.strictObject({
    organizationId: z.uuid(),
    projectId: z.uuid(),
    kingdomUrl: z.url({ protocol: /^https?$/ }).optional(),
    repoPath: kcpPathSchema.optional(),
    confirmCapture: z.boolean().optional(),
  }),
  'foundry.setup': z.strictObject({
    chorusResourceId: z.uuid(),
    ownerRef: z.string().min(1).max(256),
    repository: z.string().min(1).max(256).optional(),
    kingdomUrl: z.url({ protocol: /^https?$/ }).optional(),
  }),
  'claudeCode.wire': z.strictObject({
    projectId: z.uuid(),
    chorusResourceId: z.uuid().optional(),
    kingdomUrl: z.url({ protocol: /^https?$/ }).optional(),
    repoPath: kcpPathSchema.optional(),
    verify: z.boolean().optional(),
  }),
  'command.run': z.strictObject({
    command: kcpCommandNameSchema,
    args: z.array(z.string().max(4_096).refine(noNullByte, 'Null byte not allowed')).max(64),
    cwd: kcpPathSchema.optional(),
    timeoutMs: z.number().int().min(1_000).max(300_000).optional(),
  }),
} as const satisfies Record<KcpOperation, z.ZodObject>;

/** Flat context fields Kingdom attaches to every relayed KCP `operation.request`. */
export const kcpOperationContextSchema = z.strictObject({
  deviceId: kcpDeviceIdSchema,
});
export type KcpOperationContext = z.infer<typeof kcpOperationContextSchema>;

export const kcpResultSchemas = {
  'device.inspect': z.object({
    platform: z.string().min(1).max(64),
    hostname: z.string().min(1).max(256),
    cwd: z.string().max(1024),
    nodeVersion: z.string().max(64).nullable(),
    bunInstalled: z.boolean(),
    dockerAvailable: z.boolean(),
    claudeCliAvailable: z.boolean(),
    repoSlug: z.string().max(256).nullable(),
    repoMatched: z.boolean(),
    archiveRunning: z.boolean(),
    claudeWired: z.boolean(),
    foundryConnected: z.boolean(),
  }),
  'archive.setup': z.object({
    configured: z.boolean(),
    sourceId: z.string().max(128).nullable(),
    archiveUrl: z.string().max(512).nullable(),
    publishedProject: z.string().max(256).nullable(),
    collectorsInstalled: z.boolean(),
    message: z.string().max(1_000),
  }),
  'foundry.setup': z.object({
    connected: z.boolean(),
    editorsConfigured: z.array(z.string().max(128)).max(32),
    message: z.string().max(1_000),
  }),
  'claudeCode.wire': z.object({
    wired: z.boolean(),
    verified: z.boolean(),
    configPath: z.string().max(1024).nullable(),
    details: z.string().max(2_000),
  }),
  'command.run': z.object({
    exitCode: z.number().int().nullable(),
    stdout: z.string().max(kcpOutputLimit),
    stderr: z.string().max(kcpOutputLimit),
    timedOut: z.boolean(),
  }),
} as const satisfies Record<KcpOperation, z.ZodType>;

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

export const kcpOperationTimeoutMs: Record<KcpOperation, number> = {
  'device.inspect': 15_000,
  'archive.setup': 180_000,
  'foundry.setup': 120_000,
  'claudeCode.wire': 30_000,
  'command.run': 120_000,
};

export const kcpRelayedOperations = {
  'device.inspect': {
    input: kcpInputSchemas['device.inspect'],
    context: kcpOperationContextSchema,
    result: kcpResultSchemas['device.inspect'],
    refusals: kcpRefusalSchema,
    deniedRefusals: kcpDeniedRefusals,
    timeoutMs: kcpOperationTimeoutMs['device.inspect'],
  },
  'archive.setup': {
    input: kcpInputSchemas['archive.setup'],
    context: kcpOperationContextSchema,
    result: kcpResultSchemas['archive.setup'],
    refusals: kcpRefusalSchema,
    deniedRefusals: kcpDeniedRefusals,
    timeoutMs: kcpOperationTimeoutMs['archive.setup'],
  },
  'foundry.setup': {
    input: kcpInputSchemas['foundry.setup'],
    context: kcpOperationContextSchema,
    result: kcpResultSchemas['foundry.setup'],
    refusals: kcpRefusalSchema,
    deniedRefusals: kcpDeniedRefusals,
    timeoutMs: kcpOperationTimeoutMs['foundry.setup'],
  },
  'claudeCode.wire': {
    input: kcpInputSchemas['claudeCode.wire'],
    context: kcpOperationContextSchema,
    result: kcpResultSchemas['claudeCode.wire'],
    refusals: kcpRefusalSchema,
    deniedRefusals: kcpDeniedRefusals,
    timeoutMs: kcpOperationTimeoutMs['claudeCode.wire'],
  },
  'command.run': {
    input: kcpInputSchemas['command.run'],
    context: kcpOperationContextSchema,
    result: kcpResultSchemas['command.run'],
    refusals: kcpRefusalSchema,
    deniedRefusals: kcpDeniedRefusals,
    timeoutMs: kcpOperationTimeoutMs['command.run'],
  },
} as const satisfies RelayedOperationCatalog;

/** Row-filterable KCP operations: lets Signet lenses narrow which commands and directories `command.run` may execute. */
export const kcpCallRowDefinitions = {
  'command.run': {
    model: 'KcpCommandCall',
    fields: ['command', 'cwd'] as readonly string[],
    rows: (input: Record<string, unknown>) => [
      {
        command: String(input.command ?? ''),
        cwd: typeof input.cwd === 'string' ? input.cwd : '',
      },
    ],
  },
} as const;

type KcpCallRowKey = keyof typeof kcpCallRowDefinitions;
const isKcpCallRowKey = (operation: string): operation is KcpCallRowKey =>
  Object.hasOwn(kcpCallRowDefinitions, operation);

export const validateKcpOperationLens = (
  operation: KcpOperation,
  grant: GrantLens,
): ValidationResult => {
  if (!describeWhetherLensFiltersOperationRows(grant.lens, operation))
    return { ok: true, errors: [] };
  const allowed = isKcpCallRowKey(operation) ? kcpCallRowDefinitions[operation].fields : undefined;
  const visit = lensVisit(grant.lens, operation);
  const valid = Boolean(
    allowed &&
      visit &&
      visit.whereClauses.length > 0 &&
      visit.whereClauses.flatMap(listFields).every((field) => allowed.includes(field)),
  );
  if (valid) return { ok: true, errors: [] };
  const message =
    allowed && visit && visit.whereClauses.length > 0
      ? `Filtering ${operation} may only reference ${allowed.join(', ')}`
      : `Row filtering is not supported on ${operation}`;
  return { ok: false, errors: [{ path: operation, message, code: 'invalid_lens' }] };
};

export const validateKcpGrantLens = (scope: OperationScope, grant: GrantLens) =>
  validateOperationsInScope(scope, kcpOperationSchema.options, (operation) =>
    validateKcpOperationLens(operation, grant),
  );
