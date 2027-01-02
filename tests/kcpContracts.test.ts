import { describe, expect, it } from 'bun:test';
import { Operator } from '@inixiative/json-rules';
import {
  composeGrantLensChain,
  createOperationsLens,
  narrowEveryOperationBranch,
  operationsMapName,
  projectOperationRows,
} from '@inixiative/signet/contracts';
import { findProvider } from '../src/catalog/findProvider';
import {
  calledRelayedOperationSchema,
  kcpCallRowDefinitions,
  kcpCommandNameSchema,
  kcpCommandTimeoutLimitMs,
  kcpDeviceResourceKind,
  kcpInputSchemas,
  kcpOperationSchema,
  kcpPathSchema,
  kcpRelayedOperations,
  providerSchema,
  relayedOperationRequestFrameSchema,
  relayedOperationResponseFrameSchema,
  validateKcpGrantLens,
} from '../src/contracts';
import { callRowDefinitionOf } from '../src/operations/callRowDefinitionOf';

const str = { kind: 'scalar' as const, type: 'String' as const, isRequired: true };

/** Standard Boolean-leaf operations lens (matches Kingdom's `operationsLensOf`). */
const booleanLeafOperationsLens = createOperationsLens({
  model: 'KcpDeviceOperation',
  operations: kcpOperationSchema.options,
  rowModel: (op) => (op === 'command.run' ? kcpCallRowDefinitions['command.run'].model : undefined),
  rowModels: {
    [kcpCallRowDefinitions['command.run'].model]: {
      command: str,
      cwd: str,
    },
  },
});

describe('kcp provider & relayed contracts', () => {
  it('registers kcp as an inbound installationSocket provider and wires callRowDefinitionOf', () => {
    expect(providerSchema.safeParse('kcp').success).toBe(true);
    const provider = findProvider('kcp');
    expect(provider).toMatchObject({
      key: 'kcp',
      name: 'KCP',
      inbound: true,
      delivery: 'installationSocket',
      authMethods: [],
      holderHandleKinds: [kcpDeviceResourceKind],
    });
    expect(provider?.operations.map((op) => op.key)).toEqual([...kcpOperationSchema.options]);
    for (const op of kcpOperationSchema.options) {
      expect(calledRelayedOperationSchema.safeParse(op).success).toBe(true);
    }
    expect(callRowDefinitionOf('kcp', 'command.run')).toBe(kcpCallRowDefinitions['command.run']);
    expect(callRowDefinitionOf('kcp', 'device.inspect')).toBeUndefined();
  });

  it('rejects command path prefixes, traversal, bidi/control chars, and oversized timeouts', () => {
    for (const badCommand of [
      '/bin/sh',
      './sh',
      'git/../../bin/sh',
      'sh ',
      ' sh',
      'sh -c id',
      'git\nrm',
      'git\u202e',
      '.',
      '..',
    ]) {
      expect(kcpCommandNameSchema.safeParse(badCommand).success).toBe(false);
    }
    expect(kcpCommandNameSchema.safeParse('git').success).toBe(true);
    expect(kcpCommandNameSchema.safeParse('claude-code').success).toBe(true);

    for (const badPath of [
      '../etc',
      '.',
      '..',
      '/Users/dev/erp/../../../etc',
      '/Users/dev/erp\\..\\etc',
      '/Users/dev/erp//sub',
      '/Users/dev/erp/',
      '/Users/dev/erp\u202e',
      '   ',
    ]) {
      expect(kcpPathSchema.safeParse(badPath).success).toBe(false);
    }
    expect(kcpPathSchema.safeParse('/Users/dev/erp').success).toBe(true);
    expect(kcpPathSchema.safeParse('/').success).toBe(true);

    expect(
      kcpInputSchemas['command.run'].safeParse({
        command: 'git',
        args: [],
        timeoutMs: kcpCommandTimeoutLimitMs + 1,
      }).success,
    ).toBe(false);
    expect(
      kcpInputSchemas['command.run'].safeParse({
        command: 'git',
        args: ['ok\0bad'],
      }).success,
    ).toBe(false);

    const reqSchema = relayedOperationRequestFrameSchema('command.run');
    const resSchema = relayedOperationResponseFrameSchema('command.run');
    const requestId = crypto.randomUUID();
    expect(
      reqSchema.safeParse({
        type: 'operation.request',
        requestId,
        signetId: crypto.randomUUID(),
        acceptedRevision: 1,
        deviceId: crypto.randomUUID(),
        operation: 'command.run',
        input: { command: 'git', args: ['status'], cwd: '/Users/dev/erp' },
      }).success,
    ).toBe(true);
    expect(
      resSchema.safeParse({
        action: 'operation.response',
        requestId,
        outcome: {
          ok: true,
          result: { exitCode: 0, stdout: 'M README.md\n', stderr: '', timedOut: false },
        },
      }).success,
    ).toBe(true);
    expect(Object.keys(kcpRelayedOperations)).toEqual([...kcpOperationSchema.options]);
    expect(
      kcpInputSchemas['archive.setup'].safeParse({
        organizationId: crypto.randomUUID(),
        projectId: crypto.randomUUID(),
        libraryResourceId: crypto.randomUUID(),
        repoPath: '/Users/dev/erp',
        confirmCapture: true,
        setupCode: 'ABCD-2345',
      }).success,
    ).toBe(true);
    expect(
      kcpInputSchemas['foundry.setup'].safeParse({
        chorusResourceId: crypto.randomUUID(),
        ownerRef: 'OrganizationUser:org',
        repository: 'owner/erp',
        repoPath: '/Users/dev/erp',
        setupCode: 'ABCD-2345',
      }).success,
    ).toBe(true);
    expect(
      kcpRelayedOperations['device.inspect'].result.safeParse({
        platform: 'darwin',
        hostname: 'mac',
        cwd: '/Users/dev',
        nodeVersion: 'v22.0.0',
        bunInstalled: true,
        dockerAvailable: true,
        claudeCliAvailable: true,
        repoSlug: null,
        repoMatched: false,
        matchedRepoPaths: ['/Users/dev/code/erp'],
        archiveRunning: false,
        claudeWired: false,
        foundryConnected: false,
      }).success,
    ).toBe(true);
    expect(kcpInputSchemas['daemon.status'].safeParse({ service: 'kcp' }).success).toBe(true);
    expect(
      kcpInputSchemas['daemon.configure'].safeParse({
        service: 'foundry',
        enabled: true,
        autoUpdate: 'apply',
      }).success,
    ).toBe(true);
    expect(
      kcpInputSchemas['daemon.configure'].safeParse({
        service: 'unknown',
      }).success,
    ).toBe(false);
    expect(kcpInputSchemas['daemon.update'].safeParse({ service: 'archive' }).success).toBe(true);
    expect(
      kcpRelayedOperations['daemon.update'].result.safeParse({
        service: 'archive',
        state: 'queued',
      }).success,
    ).toBe(true);
  });

  it('narrows command.run by command and canonical cwd on a standard Boolean-leaf operations lens', () => {
    const unnarrowed = composeGrantLensChain(booleanLeafOperationsLens, []);
    expect(
      validateKcpGrantLens({ full: false, operations: ['device.inspect'] }, unnarrowed).ok,
    ).toBe(true);
    expect(validateKcpGrantLens({ full: true }, unnarrowed).ok).toBe(true);

    const narrowed = composeGrantLensChain(booleanLeafOperationsLens, [
      {
        root: narrowEveryOperationBranch(['command.run']),
        mapDefaults: {
          [operationsMapName]: {
            models: {
              [kcpCallRowDefinitions['command.run'].model]: {
                where: {
                  all: [
                    { field: 'command', operator: Operator.in, value: ['git', 'pnpm'] },
                    {
                      any: [
                        { field: 'cwd', operator: Operator.equals, value: '/Users/dev/erp' },
                        { field: 'cwd', operator: Operator.startsWith, value: '/Users/dev/erp/' },
                      ],
                    },
                  ],
                },
              },
            },
          },
        },
      },
    ]);

    expect(validateKcpGrantLens({ full: false, operations: ['command.run'] }, narrowed).ok).toBe(
      true,
    );
    expect(validateKcpGrantLens({ full: true }, narrowed).ok).toBe(true);

    const allowedRoot = kcpCallRowDefinitions['command.run'].rows({
      command: 'pnpm',
      args: ['test'],
      cwd: '/Users/dev/erp',
    });
    const allowedChild = kcpCallRowDefinitions['command.run'].rows({
      command: 'git',
      args: ['status'],
      cwd: '/Users/dev/erp/packages/api',
    });
    const siblingDir = kcpCallRowDefinitions['command.run'].rows({
      command: 'git',
      args: ['status'],
      cwd: '/Users/dev/erp-secrets',
    });
    const wrongCommand = kcpCallRowDefinitions['command.run'].rows({
      command: 'rm',
      args: ['-rf', '.'],
      cwd: '/Users/dev/erp',
    });

    expect(projectOperationRows(narrowed.lens, 'command.run', allowedRoot)).toEqual(allowedRoot);
    expect(projectOperationRows(narrowed.lens, 'command.run', allowedChild)).toEqual(allowedChild);
    expect(projectOperationRows(narrowed.lens, 'command.run', siblingDir)).toEqual([]);
    expect(projectOperationRows(narrowed.lens, 'command.run', wrongCommand)).toEqual([]);

    const filteredBooleanAncestor = composeGrantLensChain(booleanLeafOperationsLens, [
      {
        root: {
          relations: {
            device: { where: { field: 'inspect', operator: Operator.equals, value: true } },
          },
        },
      },
    ]);
    expect(
      validateKcpGrantLens({ full: false, operations: ['device.inspect'] }, filteredBooleanAncestor)
        .ok,
    ).toBe(false);
  });
});
