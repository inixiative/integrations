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
  kcpDeviceResourceKind,
  kcpInputSchemas,
  kcpOperationSchema,
  kcpRelayedOperations,
  kcpSetupOperations,
  providerSchema,
  relayedOperationRequestFrameSchema,
  relayedOperationResponseFrameSchema,
  validateKcpGrantLens,
} from '../src/contracts';

const str = { kind: 'scalar' as const, type: 'String' as const, isRequired: true };
const kcpOperationsLens = createOperationsLens({
  model: 'KcpDeviceOperation',
  operations: kcpOperationSchema.options,
  rowModel: (op) =>
    op === 'command.run' ? kcpCallRowDefinitions['command.run'].model : 'KcpDeviceCall',
  rowModels: {
    KcpDeviceCall: {},
    [kcpCallRowDefinitions['command.run'].model]: {
      command: str,
      cwd: str,
    },
  },
});

describe('kcp provider & relayed contracts', () => {
  it('registers kcp as an inbound installationSocket provider on the device resource kind', () => {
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
  });

  it('excludes command.run from the premade onboarding setup operations', () => {
    expect(kcpSetupOperations).toEqual([
      'device.inspect',
      'archive.setup',
      'foundry.setup',
      'claudeCode.wire',
    ]);
    expect((kcpSetupOperations as readonly string[]).includes('command.run')).toBe(false);
  });

  it('validates relayed request and response frames for command.run and rejects control chars', () => {
    const reqSchema = relayedOperationRequestFrameSchema('command.run');
    const resSchema = relayedOperationResponseFrameSchema('command.run');
    const requestId = crypto.randomUUID();
    const signetId = crypto.randomUUID();
    const deviceId = crypto.randomUUID();

    expect(
      reqSchema.safeParse({
        type: 'operation.request',
        requestId,
        signetId,
        acceptedRevision: 1,
        deviceId,
        operation: 'command.run',
        input: { command: 'git', args: ['status', '--short'], cwd: '/Users/dev/erp' },
      }).success,
    ).toBe(true);

    expect(
      kcpInputSchemas['command.run'].safeParse({
        command: 'git\nrm -rf /',
        args: [],
      }).success,
    ).toBe(false);

    expect(
      kcpInputSchemas['command.run'].safeParse({
        command: 'git',
        args: ['ok\0bad'],
      }).success,
    ).toBe(false);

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
  });

  it('narrows command.run by command and cwd via KcpCommandCall Signet lens', () => {
    const narrowed = composeGrantLensChain(kcpOperationsLens, [
      {
        root: narrowEveryOperationBranch(kcpOperationSchema.options),
        mapDefaults: {
          [operationsMapName]: {
            models: {
              [kcpCallRowDefinitions['command.run'].model]: {
                where: {
                  all: [
                    { field: 'command', operator: Operator.in, value: ['git', 'pnpm'] },
                    { field: 'cwd', operator: Operator.startsWith, value: '/Users/dev/erp' },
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

    const allowedRow = kcpCallRowDefinitions['command.run'].rows({
      command: 'pnpm',
      args: ['test'],
      cwd: '/Users/dev/erp',
    });
    const wrongCommand = kcpCallRowDefinitions['command.run'].rows({
      command: 'rm',
      args: ['-rf', '.'],
      cwd: '/Users/dev/erp',
    });
    const wrongCwd = kcpCallRowDefinitions['command.run'].rows({
      command: 'git',
      args: ['status'],
      cwd: '/etc',
    });

    expect(projectOperationRows(narrowed.lens, 'command.run', allowedRow)).toEqual(allowedRow);
    expect(projectOperationRows(narrowed.lens, 'command.run', wrongCommand)).toEqual([]);
    expect(projectOperationRows(narrowed.lens, 'command.run', wrongCwd)).toEqual([]);

    expect(() =>
      composeGrantLensChain(kcpOperationsLens, [
        {
          root: narrowEveryOperationBranch(kcpOperationSchema.options, (leaf) =>
            leaf === 'device.inspect'
              ? { where: { field: 'command', operator: Operator.equals, value: 'git' } }
              : {},
          ),
        },
      ]),
    ).toThrow(/does not resolve/);

    const unnarrowed = composeGrantLensChain(kcpOperationsLens, []);
    expect(
      validateKcpGrantLens({ full: false, operations: ['device.inspect'] }, unnarrowed).ok,
    ).toBe(true);
  });
});
