import { describe, expect, test } from 'bun:test';
import { Operator } from '@inixiative/json-rules';
import {
  composeGrantLensChain,
  createOperationsLens,
  narrowEveryOperationBranch,
  operationsMapName,
} from '@inixiative/signet/contracts';
import {
  githubInputSchemas,
  githubOperationNames,
  githubOperationSchema,
  repositoryCallRowDefinitions,
  validateRepositoryGrantLens,
  validateRepositoryOperationLens,
} from '../src/contracts';
import { findProviderOperation } from '../src/operations/findProviderOperation';
import { operationInputSchemaOf } from '../src/operations/operationInputSchemaOf';
import { providerOperations } from '../src/operations/providerOperations';

const a = 'a'.repeat(40);

describe('the GitHub repository contract', () => {
  test('declares object reads, PR reads, fetchToken, and docs-PR writes, each named with typed inputs', () => {
    expect(githubOperationSchema.options).toEqual([
      'commits.read',
      'trees.read',
      'blobs.read',
      'checks.read',
      'pulls.read',
      'pulls.commits.read',
      'pulls.reviews.read',
      'pulls.reviewThreads.read',
      'issues.read',
      'issues.comments.read',
      'refs.create',
      'commits.create',
      'branches.update',
      'branches.merge',
      'pulls.create',
      'git.fetchToken.create',
    ]);
    for (const operation of githubOperationSchema.options) {
      expect(githubOperationNames[operation].length).toBeGreaterThan(0);
      expect(githubInputSchemas[operation]).toBeDefined();
      const op = providerOperations.githubOrganization[operation];
      expect(op).toBeDefined();
      if (op) expect(operationInputSchemaOf(op)).toBe(githubInputSchemas[operation]);
    }
    for (const operation of ['commits.read', 'trees.read', 'blobs.read'] as const)
      expect(Object.keys(githubInputSchemas[operation].shape)).toEqual(['objectId']);
    expect(Object.keys(githubInputSchemas['pulls.read'].shape)).toEqual(['pullNumber']);
    expect(Object.keys(githubInputSchemas['pulls.commits.read'].shape)).toEqual([
      'pullNumber',
      'cursor',
    ]);
    expect(Object.keys(githubInputSchemas['pulls.reviews.read'].shape)).toEqual([
      'pullNumber',
      'cursor',
    ]);
    expect(Object.keys(githubInputSchemas['pulls.reviewThreads.read'].shape)).toEqual([
      'pullNumber',
      'cursor',
    ]);
    expect(Object.keys(githubInputSchemas['issues.read'].shape)).toEqual(['issueNumber']);
    expect(Object.keys(githubInputSchemas['issues.comments.read'].shape)).toEqual([
      'issueNumber',
      'cursor',
    ]);
    expect(Object.keys(githubInputSchemas['refs.create'].shape)).toEqual(['branch', 'objectId']);
    expect(Object.keys(githubInputSchemas['commits.create'].shape)).toEqual([
      'branch',
      'expectedHeadSha',
      'message',
      'changes',
    ]);
    expect(Object.keys(githubInputSchemas['pulls.create'].shape)).toEqual([
      'title',
      'body',
      'head',
      'base',
      'draft',
    ]);
  });

  test('the object id is required, lowercase and 40 hexadecimal characters', () => {
    expect(githubInputSchemas['blobs.read'].safeParse({ objectId: a })).toMatchObject({
      success: true,
      data: { objectId: a },
    });
    expect(githubInputSchemas['trees.read'].safeParse({}).success).toBe(false);
    for (const objectId of ['main', 'A'.repeat(40), 'a'.repeat(64), '../secret'])
      expect(githubInputSchemas['blobs.read'].safeParse({ objectId }).success).toBe(false);
  });

  test('write inputs enforce structural git safety only — policy paths belong in Signet lenses', () => {
    expect(
      githubInputSchemas['refs.create'].safeParse({ branch: 'oracle/docs-update', objectId: a }),
    ).toMatchObject({
      success: true,
      data: { branch: 'oracle/docs-update', objectId: a },
    });
    for (const branch of [
      '../main',
      '.hidden',
      'a//b',
      'branch.lock',
      'a.lock/b',
      'a b',
      '@',
      'HEAD',
      'refs/heads/main',
      '%2e%2e',
      'a#b',
    ]) {
      expect(githubInputSchemas['refs.create'].safeParse({ branch, objectId: a }).success).toBe(
        false,
      );
      expect(
        githubInputSchemas['pulls.create'].safeParse({ title: 't', head: branch, base: 'main' })
          .success,
      ).toBe(false);
    }

    const baseCommit = {
      branch: 'oracle/docs-update',
      expectedHeadSha: a,
      message: 'docs: update guide',
    };
    // Structural git-tree safety hazards and sensitive GitHub governance paths are refused.
    for (const path of [
      '/etc/passwd',
      '../outside.md',
      'docs/./a.md',
      'docs\\a.md',
      '.git/config',
      '.GIT/config',
      'a/.git/hooks/pre-commit',
      '.git./config',
      'git~1/config',
      '.gitmodules',
      '.github/workflows/ci.yml',
      '.GITHUB/WORKFLOWS/deploy.yml',
      'CODEOWNERS',
      '.github/CODEOWNERS',
      'docs/CODEOWNERS',
      'a\u0001b',
      'a\u202eb.md',
    ])
      expect(
        githubInputSchemas['commits.create'].safeParse({
          ...baseCommit,
          changes: [{ path, content: 'x' }],
        }).success,
      ).toBe(false);

    expect(
      githubInputSchemas['commits.create'].safeParse({
        ...baseCommit,
        changes: [
          { path: 'docs/a.md', content: 'x' },
          { path: 'docs/a.md', content: null },
        ],
      }).success,
    ).toBe(false);
    expect(
      githubInputSchemas['commits.create'].safeParse({
        ...baseCommit,
        message: '   \nbody only',
        changes: [{ path: 'docs/a.md', content: 'x' }],
      }).success,
    ).toBe(false);
    const oneFileOf = (characters: number) =>
      githubInputSchemas['commits.create'].safeParse({
        ...baseCommit,
        changes: [{ path: 'docs/big.md', content: 'x'.repeat(characters) }],
      }).success;
    expect(oneFileOf(512_000)).toBe(true);
    expect(oneFileOf(512_001)).toBe(false);
    expect(
      githubInputSchemas['commits.create'].safeParse({
        ...baseCommit,
        changes: Array.from({ length: 5 }, (_, i) => ({
          path: `docs/big-${i}.md`,
          content: 'x'.repeat(110_000),
        })),
      }).success,
    ).toBe(false);
  });

  test('per-operation row models refuse commit pins on other ops while allowing read+docs-write grants', () => {
    const str = { kind: 'scalar' as const, type: 'String' as const, isRequired: true };
    const rowModels = {
      RepositoryCall: {},
      RepositoryCommitCall: { sha: str },
      RepositoryRefCall: { branch: str },
      RepositoryFileChangeCall: { branch: str, path: str },
      RepositoryPullCall: { head: str, base: str },
      RepositoryMergeCall: { head: str, base: str },
      RepositoryUpdateCall: { branch: str, from: str },
    };
    const base = createOperationsLens({
      model: 'GithubRepositoryOperation',
      operations: githubOperationSchema.options,
      rowModel: (op) =>
        providerOperations.githubOrganization[op]?.definition.meta?.callRow?.model ??
        'RepositoryCall',
      rowModels,
    });
    const root = narrowEveryOperationBranch(githubOperationSchema.options);

    const commitPinned = composeGrantLensChain(base, [
      {
        root,
        mapDefaults: {
          [operationsMapName]: {
            models: {
              [repositoryCallRowDefinitions['commits.read'].model]: {
                where: { field: 'sha', operator: Operator.in, value: [a] },
              },
            },
          },
        },
      },
    ]);
    expect(
      validateRepositoryGrantLens({ full: false, operations: ['commits.read'] }, commitPinned).ok,
    ).toBe(true);
    expect(
      validateRepositoryGrantLens({ full: false, operations: ['trees.read'] }, commitPinned).ok,
    ).toBe(false);
    expect(validateRepositoryOperationLens('blobs.read', commitPinned).ok).toBe(false);

    const oracleDocsGrant = composeGrantLensChain(base, [
      {
        root,
        mapDefaults: {
          [operationsMapName]: {
            models: {
              [repositoryCallRowDefinitions['refs.create'].model]: {
                where: { field: 'branch', operator: Operator.startsWith, value: 'oracle/' },
              },
              [repositoryCallRowDefinitions['commits.create'].model]: {
                where: {
                  all: [
                    { field: 'branch', operator: Operator.startsWith, value: 'oracle/' },
                    { field: 'path', operator: Operator.startsWith, value: 'docs/' },
                  ],
                },
              },
              [repositoryCallRowDefinitions['pulls.create'].model]: {
                where: {
                  all: [
                    { field: 'head', operator: Operator.startsWith, value: 'oracle/' },
                    { field: 'base', operator: Operator.equals, value: 'main' },
                  ],
                },
              },
            },
          },
        },
      },
    ]);
    expect(
      validateRepositoryGrantLens(
        { full: false, operations: githubOperationSchema.options },
        oracleDocsGrant,
      ).ok,
    ).toBe(true);
    expect(
      findProviderOperation('githubOrganization', 'commits.read')?.definition.meta?.callRow?.rows({
        objectId: a,
      }),
    ).toEqual([{ sha: a }]);
    expect(
      findProviderOperation('githubOrganization', 'refs.create')?.definition.meta?.callRow?.rows({
        branch: 'oracle/x',
        objectId: a,
      }),
    ).toEqual([{ branch: 'oracle/x' }]);
    expect(
      findProviderOperation('githubOrganization', 'commits.create')?.definition.meta?.callRow?.rows(
        {
          branch: 'oracle/x',
          changes: [
            { path: 'docs/a.md', content: 'hi' },
            { path: 'docs/b.md', content: null },
          ],
        },
      ),
    ).toEqual([
      { branch: 'oracle/x', path: 'docs/a.md' },
      { branch: 'oracle/x', path: 'docs/b.md' },
    ]);
    expect(
      findProviderOperation('githubOrganization', 'pulls.create')?.definition.meta?.callRow?.rows({
        head: 'oracle/x',
        base: 'main',
      }),
    ).toEqual([{ head: 'oracle/x', base: 'main' }]);
    expect(
      findProviderOperation('githubOrganization', 'pulls.read')?.definition.meta?.callRow,
    ).toBeUndefined();
    expect(findProviderOperation('githubOrganization', 'constructor')).toBeUndefined();
    expect(findProviderOperation('githubOrganization', '__proto__')).toBeUndefined();
  });
});
