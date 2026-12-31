import { describe, expect, it } from 'bun:test';
import { createHash } from 'node:crypto';
import type { ApiSend } from '@inixiative/api-client';
import { bearerAuth } from '@inixiative/api-client/operation';
import { acceptedCredentialMethods } from '../src/catalog/acceptedCredentialMethods';
import { providerOperation } from '../src/operations/providerOperation';
import type { ProviderOperationInput } from '../src/operations/providerOperationInput';
import { githubApiBaseUrl } from '../src/providers/github/githubApiBaseUrl';

const bytes = Buffer.from('export const answer = 42;');
const sha = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
const input: ProviderOperationInput = {
  configuration: {},
  resource: {
    kind: 'repository',
    externalId: '1296269',
    metadata: { fullName: 'inixiative/kingdom' },
  },
  input: { objectId: sha },
  limit: 20,
};
const blob = { sha, size: bytes.length, encoding: 'base64', content: bytes.toString('base64') };
const entry = { path: 'file.ts', mode: '100644', type: 'blob', sha, size: bytes.length };
const tree = { sha, truncated: false, tree: [entry] };

const client = (send: ApiSend) => ({
  baseUrl: githubApiBaseUrl,
  auth: bearerAuth(async () => 'private-test-token'),
  send,
});
const run = (operation: string, value: ProviderOperationInput, send: ApiSend) =>
  providerOperation('githubOrganization', operation)(client(send), value);
const read = (data: unknown, operation = 'blobs.read', value = input) =>
  run(operation, value, async () => Response.json(data));
const sent = async (operation: string, value = input) => {
  const requests: Request[] = [];
  await run(operation, value, async (request) => {
    requests.push(request);
    return Response.json({});
  }).catch(() => null);
  return requests;
};

describe('what a merge would bring in', () => {
  const [base, first, side, head] = ['a', 'b', 'c', 'd'].map((letter) => letter.repeat(40));
  const merge = { ...input, input: { head: 'oracle/docs', headSha: head, base: 'main' } };
  const commit = (id = '', ...parents: (string | undefined)[]) => ({
    sha: id,
    parents: parents.map((parent) => ({ sha: parent })),
  });
  const changes = (answer: Record<string, unknown>) => {
    const declared = providerOperation('githubOrganization', 'branches.merge').definition.meta
      ?.changes;
    if (!declared) throw new Error('a merge declares what it changes');
    expect(declared.operation).toBe('commits.create');
    return declared.fetch(
      client(async (request) => {
        expect(request.method).toBe('GET');
        expect(decodeURIComponent(new URL(request.url).pathname)).toBe(
          '/repos/inixiative/kingdom/compare/main...oracle/docs',
        );
        return Response.json({
          behind_by: 0,
          total_commits: 1,
          merge_base_commit: { sha: base },
          commits: [commit(head, base)],
          files: [{ filename: 'docs/a.md' }],
          ...answer,
        });
      }),
      merge,
    );
  };

  it('is a row for every file, and both names of a renamed one', async () => {
    expect(
      await changes({
        total_commits: 3,
        // The branch's last commit is a merge, and GitHub need not list it last.
        commits: [commit(head, first, side), commit(first, base), commit(side, base)],
        files: [
          { filename: 'docs/a.md' },
          { filename: 'docs/b.md', previous_filename: 'src/secret.ts' },
        ],
      }),
    ).toEqual(
      ['docs/a.md', 'docs/b.md', 'src/secret.ts'].map((path) => ({ branch: 'oracle/docs', path })),
    );
  });

  it('accepts a comparison whose embedded patches exceed the 1 MB default response limit', async () => {
    expect(
      await changes({
        files: [{ filename: 'docs/big.md', patch: `+${'x'.repeat(1_200_000)}` }],
      }),
    ).toEqual([{ branch: 'oracle/docs', path: 'docs/big.md' }]);
  });

  it.each([
    ['branch_behind_base', { behind_by: 1 }],
    ['branch_moved', { commits: [commit(side, base)] }],
    ['branch_moved', { total_commits: 0, commits: [], files: [] }],
    ['path_not_allowed', { files: [{ filename: 'docs/CODEOWNERS' }] }],
    [
      'comparison_incomplete',
      { files: Array.from({ length: 300 }, (_, at) => ({ filename: `docs/${at}.md` })) },
    ],
    ['comparison_incomplete', { total_commits: 251 }],
  ])('refuses with %s when the files read may not be the files changed: %#', async (code, answer) => {
    await expect(changes(answer)).rejects.toThrow(code);
  });
});

describe('GitHub scoped immutable reads', () => {
  it('pins host, object identity, version and method without following redirects', async () => {
    const [request] = await sent('blobs.read');
    expect(request?.url).toBe(`https://api.github.com/repos/inixiative/kingdom/git/blobs/${sha}`);
    expect(request?.method).toBe('GET');
    expect(request?.redirect).toBe('error');
    expect(request?.headers.get('X-GitHub-Api-Version')).toBe('2026-03-10');
    expect(request?.headers.get('accept')).toBe('application/vnd.github+json');
    expect(request?.headers.get('authorization')).toBe('Bearer private-test-token');
    expect((await sent('trees.read'))[0]?.url).toEndWith(`/git/trees/${sha}`);
    expect((await sent('commits.read'))[0]?.url).toEndWith(`/git/commits/${sha}`);
  });
  it('returns the exact commit to root-tree binding without provider metadata', async () => {
    const commit = { sha, tree: { sha: 'a'.repeat(40) } };
    expect(
      await read(
        {
          ...commit,
          author: { email: 'private@example.test' },
          message: 'private message',
          tree: { ...commit.tree, url: 'https://untrusted.test' },
          parents: [{ sha }],
          token: 'private-test-token',
        },
        'commits.read',
      ),
    ).toEqual(commit);
    for (const value of [
      { ...commit, sha: 'b'.repeat(40) },
      { ...commit, tree: { sha: 'main' } },
      { ...commit, tree: null },
      { sha },
    ])
      await expect(read(value, 'commits.read')).rejects.toThrow('provider_invalid_response');
    await expect(
      read(commit, 'commits.read', { ...input, input: { objectId: 'b'.repeat(40) } }),
    ).rejects.toThrow('provider_invalid_response');
  });
  it('reads the repository the resource names, never one the caller supplies', async () => {
    const other = {
      ...input,
      resource: { ...input.resource, metadata: { fullName: 'inixiative/other' } },
    };
    expect((await sent('blobs.read', other))[0]?.url).toBe(
      `https://api.github.com/repos/inixiative/other/git/blobs/${sha}`,
    );
    for (const resource of [
      { ...input.resource, metadata: { fullName: 'inixiative/kingdom', repository: 'other' } },
      { ...input.resource, metadata: { fullName: 'Inixiative/Kingdom' } },
      { ...input.resource, metadata: { fullName: 'inixiative/../secret' } },
      { ...input.resource, metadata: {} },
      { ...input.resource, externalId: 'inixiative/kingdom' },
    ]) {
      expect(await sent('blobs.read', { ...input, resource })).toHaveLength(0);
      await expect(read(blob, 'blobs.read', { ...input, resource })).rejects.toThrow(
        'invalid_request',
      );
    }
    await expect(
      read(blob, 'blobs.read', { ...input, configuration: { owner: 'evil', repository: 'repo' } }),
    ).rejects.toThrow('invalid_request');
  });
  it('returns only hash-verified file bytes and excludes provider metadata', async () => {
    expect(await read({ ...blob, url: 'https://evil.test', token: 'private-test-token' })).toEqual(
      blob,
    );
    expect(await read({ ...blob, content: `${blob.content}\n` })).toEqual(blob);
  });
  it('rejects substitution, incorrect sizes, invalid base64 and oversized content', async () => {
    for (const value of [
      { ...blob, sha: 'b'.repeat(40) },
      { ...blob, size: bytes.length + 1 },
      { ...blob, content: Buffer.from('substitution').toString('base64') },
      { ...blob, content: 'eA====' },
      { ...blob, encoding: 'utf-8' },
      { ...blob, size: 524289 },
    ])
      await expect(read(value)).rejects.toThrow('provider_invalid_response');
  });
  it('returns one complete bounded directory without transport URLs', async () => {
    expect(
      await read(
        { ...tree, url: 'https://evil.test', tree: [{ ...entry, url: 'https://evil.test' }] },
        'trees.read',
      ),
    ).toEqual(tree);
  });
  it('reads a directory whole, however many entries it holds', async () => {
    const wide = {
      ...tree,
      tree: Array.from({ length: 300 }, (_, i) => ({ ...entry, path: `file${i}.ts` })),
    };
    expect(await read(wide, 'trees.read')).toEqual(wide);
  });
  it('rejects truncated, duplicate, traversing trees and entries whose mode contradicts its type', async () => {
    for (const value of [
      { ...tree, truncated: true },
      { ...tree, tree: [entry, entry] },
      { ...tree, sha: 'c'.repeat(40) },
      ...['..', '.', '../secret', 'path/file', 'path\\file', String.fromCharCode(0)].map(
        (path) => ({ ...tree, tree: [{ ...entry, path }] }),
      ),
      ...['040000', '160000'].map((mode) => ({ ...tree, tree: [{ ...entry, mode }] })),
      { ...tree, tree: [{ ...entry, mode: '120000', type: 'commit' }] },
    ])
      await expect(read(value, 'trees.read')).rejects.toThrow('provider_invalid_response');
  });
  it('returns symlink, submodule and large-file entries so one of them cannot hide a whole directory', async () => {
    for (const listing of [
      [entry, { ...entry, path: 'link.ts', mode: '120000' }],
      [entry, { ...entry, path: 'vendor', mode: '160000', type: 'commit' }],
      [entry, { ...entry, path: 'pnpm-lock.yaml', size: 1024 * 1024 }],
    ]) {
      const directory = { ...tree, tree: listing };
      expect(await read(directory, 'trees.read')).toEqual(directory);
    }
  });
  it('rejects mutable refs, URL injection, other resource kinds and write operations before dispatch', async () => {
    for (const objectId of ['main', '../secret', 'A'.repeat(40), 'https://evil.test', undefined])
      expect(await sent('blobs.read', { ...input, input: { objectId } })).toHaveLength(0);
    expect(
      await sent('blobs.read', { ...input, input: { objectId: sha, path: '.env' } }),
    ).toHaveLength(0);
    await expect(
      read(blob, 'blobs.read', {
        ...input,
        resource: { ...input.resource, kind: 'repositoryBlob' },
      }),
    ).rejects.toThrow('invalid_request');
    expect(() => providerOperation('githubOrganization', 'pulls.merge')).toThrow(
      'unsupported_operation',
    );
    expect(acceptedCredentialMethods('githubOrganization')).not.toContain('bearer');
  });

  it('reads pull requests, commits, reviews, review threads, issues and comments via GraphQL', async () => {
    const shaA = 'a'.repeat(40);
    const shaB = 'b'.repeat(40);
    const pr = await read(
      {
        data: {
          repository: {
            pullRequest: {
              number: 42,
              title: 'Fix permissions',
              body: 'Closes #7',
              state: 'MERGED',
              isDraft: false,
              url: 'https://github.com/inixiative/kingdom/pull/42',
              createdAt: '2026-12-10T00:00:00Z',
              updatedAt: '2026-12-10T02:00:00Z',
              mergedAt: '2026-12-10T02:00:00Z',
              closedAt: '2026-12-10T02:00:00Z',
              baseRefName: 'main',
              headRefName: 'fix/perms',
              baseRefOid: shaA,
              headRefOid: shaB,
              mergeCommit: { oid: shaB },
              author: { login: 'aron' },
              closingIssuesReferences: {
                nodes: [
                  { number: 7, repository: { nameWithOwner: 'inixiative/kingdom' } },
                  { number: 99, repository: { nameWithOwner: 'other/repo' } },
                ],
              },
              timelineItems: {
                nodes: [
                  {
                    createdAt: '2026-12-10T01:00:00Z',
                    actor: { login: 'aron' },
                    beforeCommit: { oid: shaA },
                    afterCommit: { oid: shaB },
                  },
                ],
              },
            },
          },
        },
      },
      'pulls.read',
      { ...input, input: { pullNumber: 42 } },
    );
    expect(pr).toMatchObject({
      number: 42,
      state: 'merged',
      draft: false,
      baseSha: shaA,
      headSha: shaB,
      closingIssues: [7],
      forcePushes: [
        { createdAt: '2026-12-10T01:00:00Z', actor: 'aron', beforeSha: shaA, afterSha: shaB },
      ],
    });
    await expect(
      read(
        {
          data: { repository: { pullRequest: null } },
          errors: [
            {
              type: 'NOT_FOUND',
              message: 'Could not resolve to a PullRequest with the number of 9999.',
            },
          ],
        },
        'pulls.read',
        { ...input, input: { pullNumber: 9999 } },
      ),
    ).rejects.toThrow('provider_not_found');

    const review = (login: string, authorCanPushToRepository: boolean) => ({
      databaseId: 1,
      state: 'APPROVED',
      body: '',
      submittedAt: '2026-12-10T02:00:00Z',
      author: { login },
      authorCanPushToRepository,
      commit: { oid: shaB },
    });
    const reviews = await read(
      {
        data: {
          repository: {
            pullRequest: {
              reviews: {
                pageInfo: { hasNextPage: false, endCursor: null },
                nodes: [review('aron', true), review('a-stranger', false)],
              },
            },
          },
        },
      },
      'pulls.reviews.read',
      { ...input, input: { pullNumber: 42 } },
    );
    expect(reviews).toMatchObject({
      reviews: [
        { author: 'aron', state: 'APPROVED', authorCanPush: true, commitSha: shaB },
        { author: 'a-stranger', state: 'APPROVED', authorCanPush: false },
      ],
    });

    const threads = await read(
      {
        data: {
          repository: {
            pullRequest: {
              reviewThreads: {
                pageInfo: { hasNextPage: true, endCursor: 'cur-1' },
                nodes: [
                  {
                    isResolved: true,
                    isOutdated: false,
                    path: 'src/a.ts',
                    line: 10,
                    originalLine: 10,
                    comments: {
                      nodes: [
                        {
                          databaseId: 101,
                          body: 'Use the primitive',
                          path: 'src/a.ts',
                          line: 10,
                          originalLine: 10,
                          createdAt: '2026-12-10T00:30:00Z',
                          author: { login: 'aron' },
                          commit: { oid: shaA },
                          originalCommit: { oid: shaA },
                        },
                      ],
                    },
                  },
                ],
              },
            },
          },
        },
      },
      'pulls.reviewThreads.read',
      { ...input, input: { pullNumber: 42 } },
    );
    expect(threads).toMatchObject({
      hasMore: true,
      nextCursor: 'cur-1',
      threads: [{ isResolved: true, path: 'src/a.ts', comments: [{ id: 101, author: 'aron' }] }],
    });
    await expect(
      read(
        {
          data: {
            repository: {
              pullRequest: {
                reviewThreads: {
                  pageInfo: { hasNextPage: true, endCursor: '' },
                  nodes: [],
                },
              },
            },
          },
        },
        'pulls.reviewThreads.read',
        { ...input, input: { pullNumber: 42 } },
      ),
    ).rejects.toThrow('provider_invalid_response');

    const issue = await read(
      {
        data: {
          repository: {
            issue: {
              number: 7,
              title: 'Bug',
              body: 'Details',
              url: 'https://github.com/inixiative/kingdom/issues/7',
              createdAt: '2026-12-09T00:00:00Z',
              repository: { nameWithOwner: 'inixiative/kingdom' },
              labels: { nodes: [{ name: 'bug' }] },
              userContentEdits: { totalCount: 0, nodes: [] },
              timelineItems: { nodes: [] },
            },
          },
        },
      },
      'issues.read',
      { ...input, input: { issueNumber: 7 } },
    );
    expect(issue).toMatchObject({ number: 7, title: 'Bug', labels: ['bug'] });
    await expect(
      read(
        {
          data: {
            repository: {
              issue: {
                number: 7,
                title: 'Transferred',
                body: 'Moved',
                url: 'https://github.com/other/repo/issues/7',
                createdAt: '2026-12-09T00:00:00Z',
                repository: { nameWithOwner: 'other/repo' },
                labels: { nodes: [] },
                userContentEdits: { totalCount: 0, nodes: [] },
                timelineItems: { nodes: [] },
              },
            },
          },
        },
        'issues.read',
        { ...input, input: { issueNumber: 7 } },
      ),
    ).rejects.toThrow('provider_not_found');
    await expect(
      read(
        {
          data: {
            repository: {
              issueOrPullRequest: {
                repository: { nameWithOwner: 'other/repo' },
                comments: {
                  pageInfo: { hasNextPage: false, endCursor: null },
                  nodes: [],
                },
              },
            },
          },
        },
        'issues.comments.read',
        { ...input, input: { issueNumber: 7 } },
      ),
    ).rejects.toThrow('provider_not_found');
  });

  it('creates branch refs, commits file changes via GraphQL, and opens pull requests', async () => {
    const shaA = 'a'.repeat(40);
    const shaB = 'b'.repeat(40);
    const shaC = 'c'.repeat(40);
    const createdRef = await run(
      'refs.create',
      {
        ...input,
        input: { branch: 'oracle/docs', objectId: shaA },
      },
      async (req) => {
        expect(req.method).toBe('POST');
        expect(new URL(req.url).pathname).toBe('/repos/inixiative/kingdom/git/refs');
        expect(await req.json()).toEqual({ ref: 'refs/heads/oracle/docs', sha: shaA });
        return Response.json({ ref: 'refs/heads/oracle/docs', object: { sha: shaA } });
      },
    );
    expect(createdRef).toEqual({
      ref: 'refs/heads/oracle/docs',
      headSha: shaA,
    });

    const createdCommit = await run(
      'commits.create',
      {
        ...input,
        input: {
          branch: 'oracle/docs',
          expectedHeadSha: shaA,
          message: 'docs: update guide\n\nClarify Signet lenses.',
          changes: [
            { path: 'docs/guide.md', content: '# Guide\n' },
            { path: 'docs/old.md', content: null },
          ],
        },
      },
      async (req) => {
        expect(new URL(req.url).pathname).toBe('/graphql');
        const body = (await req.json()) as { variables: Record<string, unknown> };
        expect(body.variables).toEqual({
          input: {
            branch: {
              repositoryNameWithOwner: 'inixiative/kingdom',
              branchName: 'oracle/docs',
            },
            expectedHeadOid: shaA,
            message: {
              headline: 'docs: update guide',
              body: 'Clarify Signet lenses.',
            },
            fileChanges: {
              additions: [
                {
                  path: 'docs/guide.md',
                  contents: Buffer.from('# Guide\n', 'utf8').toString('base64'),
                },
              ],
              deletions: [{ path: 'docs/old.md' }],
            },
          },
        });
        return Response.json({
          data: {
            createCommitOnBranch: {
              commit: {
                oid: shaB,
                tree: { oid: shaC },
                url: `https://github.com/inixiative/kingdom/commit/${shaB}`,
              },
            },
          },
        });
      },
    );
    expect(createdCommit).toEqual({
      sha: shaB,
      treeSha: shaC,
      url: `https://github.com/inixiative/kingdom/commit/${shaB}`,
    });

    const merge = { ...input, input: { head: 'oracle/docs', headSha: shaB, base: 'main' } };
    const merged = await run('branches.merge', merge, async (req) => {
      expect(req.method).toBe('PATCH');
      expect(new URL(req.url).pathname).toBe('/repos/inixiative/kingdom/git/refs/heads/main');
      expect(await req.json()).toEqual({ sha: shaB, force: false });
      return Response.json({ ref: 'refs/heads/main', object: { sha: shaB } });
    });
    expect(merged).toEqual({ headSha: shaB });

    const update = { ...input, input: { branch: 'oracle/docs', from: 'main' } };
    const updated = await run('branches.update', update, async (req) => {
      expect(new URL(req.url).pathname).toBe('/repos/inixiative/kingdom/merges');
      expect(await req.json()).toEqual({ base: 'oracle/docs', head: 'main' });
      const parents = [{ sha: shaB }, { sha: shaA }];
      return Response.json({ sha: shaC, parents }, { status: 201 });
    });
    expect(updated).toEqual({ headSha: shaC, previousSha: shaB });
    const nothingNew = async () => new Response(null, { status: 204 });
    await expect(run('branches.update', update, nothingNew)).rejects.toThrow(
      'provider_empty_response',
    );

    const checked = await run(
      'checks.read',
      { ...input, input: { objectId: shaA } },
      async (req) => {
        expect(new URL(req.url).pathname).toBe(
          `/repos/inixiative/kingdom/commits/${shaA}/check-runs`,
        );
        const run = { id: 1, name: 'check', status: 'completed', conclusion: 'success' };
        return Response.json({ total_count: 1, check_runs: [run] });
      },
    );
    expect(checked).toEqual({
      total: 1,
      checks: [{ name: 'check', status: 'completed', conclusion: 'success' }],
    });

    const createdPull = await run(
      'pulls.create',
      {
        ...input,
        input: {
          title: 'Update docs',
          body: 'Updated by Oracle',
          head: 'oracle/docs',
          base: 'main',
          draft: true,
        },
      },
      async (req) => {
        expect(req.method).toBe('POST');
        expect(await req.json()).toEqual({
          title: 'Update docs',
          body: 'Updated by Oracle',
          head: 'oracle/docs',
          base: 'main',
          draft: true,
        });
        return Response.json({
          number: 77,
          html_url: 'https://github.com/inixiative/kingdom/pull/77',
          state: 'open',
          draft: true,
          head: { sha: shaB },
        });
      },
    );
    expect(createdPull).toEqual({
      number: 77,
      url: 'https://github.com/inixiative/kingdom/pull/77',
      state: 'open',
      draft: true,
      headSha: shaB,
    });
  });
});
