import { describe, expect, it } from 'bun:test';
import { findProvider } from '../src/catalog/findProvider';
import {
  oracleInputSchemas,
  oracleOperationNames,
  oracleOperationSchema,
  oracleResourceKind,
  oracleResultSchemas,
  providerDefinitionSchema,
} from '../src/contracts';
import { declaredOperationInputSchemas } from '../src/operations/declaredOperationInputSchemas';
import { providerOperation } from '../src/operations/providerOperation';
import { oracleProvider } from '../src/providers/oracle/oracleProvider';

const uuid = () => Bun.randomUUIDv7();
const sha = 'a'.repeat(40);
const sha256 = 'b'.repeat(64);

describe('oracle provider contracts', () => {
  it('registers oracle as an inbound kingdom-delivered provider with holder handles and declared ops', () => {
    expect(providerDefinitionSchema.safeParse(oracleProvider).success).toBe(true);
    expect(findProvider('oracle')).toMatchObject({
      key: 'oracle',
      inbound: true,
      delivery: 'kingdom',
      authMethods: [],
      integrationFamily: 'inixiative',
      holderHandleKinds: [oracleResourceKind],
    });
    expect(oracleProvider.operations).toEqual(
      oracleOperationSchema.options.map((key) => ({
        key,
        name: oracleOperationNames[key],
        resourceKind: oracleResourceKind,
        requiredScopes: [],
      })),
    );
    for (const op of oracleOperationSchema.options) {
      expect(declaredOperationInputSchemas[op]).toBe(oracleInputSchemas[op]);
      expect(oracleInputSchemas[op].safeParse({}).success).toBe(true);
      expect(oracleInputSchemas[op].safeParse({ unexpected: true }).success).toBe(false);
      expect(() => providerOperation('oracle', op)).toThrow('unsupported_operation');
    }
  });

  it('validates appraisal.read, progress.read, and jobs.create result payloads', () => {
    const validSummary = {
      at: '2027-01-02T05:00:00.000Z',
      sessionsAppraised: 3,
      chimes: {
        total: 5,
        spoke: 3,
        silent: 1,
        notSent: 0,
        failed: 0,
        unanswered: 1,
        helpful: 2,
        vague: 1,
        misleading: 0,
        followed: 2,
        reasonablyRejected: 0,
        ignored: 1,
        misread: 0,
      },
      corrections: {
        total: 1,
        withChime: 0,
        withoutChime: 1,
        byMissClass: {
          'knowledge-missing': 1,
          'knowledge-unrecognized': 0,
          'process-trigger-absent': 0,
          'region-too-broad': 0,
          'task-specific': 0,
        },
      },
      byCategory: {
        process: {
          regions: 1,
          chimesSpoke: 1,
          helpful: 1,
          vague: 0,
          misleading: 0,
          corrections: 0,
        },
        knowledge: {
          regions: 2,
          chimesSpoke: 2,
          helpful: 1,
          vague: 1,
          misleading: 0,
          corrections: 1,
        },
      },
    };
    const appraisal = oracleResultSchemas['appraisal.read'].parse({
      summary: validSummary,
      regions: [
        {
          regionId: 'lib-permissions',
          title: 'Permissions',
          category: 'knowledge',
          spoke: 2,
          helpful: 1,
          vague: 1,
          misleading: 0,
          followed: 1,
          reasonablyRejected: 0,
          ignored: 1,
          misread: 0,
          corrections: 1,
        },
      ],
      recentCorrections: [
        {
          id: 'corr-1',
          appraisedAt: '2027-01-02T05:00:00.000Z',
          signal: 'explicit',
          missClass: 'knowledge-missing',
          regionId: 'lib-permissions',
          regionTitle: 'Permissions',
          withChime: false,
          theme: 'Use syntax-first ReBAC rules',
        },
      ],
    });
    expect(appraisal.summary?.sessionsAppraised).toBe(3);

    const { 'task-specific': _, ...incompleteMissClass } = validSummary.corrections.byMissClass;
    expect(
      oracleResultSchemas['appraisal.read'].safeParse({
        summary: {
          ...validSummary,
          corrections: { ...validSummary.corrections, byMissClass: incompleteMissClass },
        },
        regions: [],
        recentCorrections: [],
      }).success,
    ).toBe(false);

    const progress = oracleResultSchemas['progress.read'].parse({
      isRunning: false,
      lastFinishedAt: '2027-01-02T04:00:00.000Z',
      lastFinishedStatus: 'processed',
      schedule: 'nightly',
      schedulePause: null,
      documentationMerge: 'autoMerge',
      instructionsMerge: 'waitForApproval',
      tokensPerScheduledJob: 120_000,
      weeks: [{ start: '2026-12-28', tokens: 120_000, cachedTokens: 80_000, experiments: 2 }],
      experimentCount: 2,
      lastExperimentAt: '2027-01-02T03:00:00.000Z',
      fixtureSizes: { small: 2, medium: 1, large: 0 },
      wardenRating: {
        at: '2027-01-02T04:00:00.000Z',
        tasks: 5,
        helped: 4,
        pointers: 6,
        used: 5,
      },
      wardensLiveSince: '2027-01-01T12:00:00.000Z',
      wardenWaits: null,
      automatonSetup: {
        status: 'verified',
        profile: 'offline-unit',
        recipeDigest: sha256,
        verifiedCommit: sha,
        verifiedAt: '2027-01-02T01:00:00.000Z',
        checks: [{ name: 'test', passed: true, exitCode: 0, durationMs: 4_200 }],
      },
    });
    expect(progress.schedule).toBe('nightly');

    const started = oracleResultSchemas['jobs.create'].parse({
      triggered: true,
      jobId: uuid(),
      commit: sha,
      source: 'manual',
    });
    expect(started.triggered).toBe(true);

    const skipped = oracleResultSchemas['jobs.create'].parse({
      triggered: false,
      reason: 'already_running',
      jobId: uuid(),
    });
    expect(skipped.triggered).toBe(false);
    expect(
      oracleResultSchemas['jobs.create'].safeParse({
        triggered: true,
        jobId: uuid(),
        commit: 'not-a-sha',
        source: 'manual',
      }).success,
    ).toBe(false);
    expect(
      oracleResultSchemas['jobs.create'].safeParse({
        triggered: false,
        reason: 'unknown_reason',
        jobId: null,
      }).success,
    ).toBe(false);
  });
});
