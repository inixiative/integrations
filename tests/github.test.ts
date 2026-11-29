import { describe, expect, it } from 'bun:test';
import { createHash } from 'node:crypto';
import type { ApiSend } from '@inixiative/api-client';
import { bearerAuth } from '@inixiative/api-client/operation';
import { acceptedCredentialMethods } from '../src/catalog/acceptedCredentialMethods';
import type { ProviderOperationInput } from '../src/operations/providerOperationInput';
import { providerOperationOrThrow } from '../src/operations/providerOperationOrThrow';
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
  providerOperationOrThrow('githubOrganization', operation)(client(send), value);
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
  it('rejects truncated, oversized, duplicate, traversing trees and entries whose mode contradicts its type', async () => {
    for (const value of [
      { ...tree, truncated: true },
      { ...tree, tree: Array(21).fill(entry) },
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
  it('returns symlink and submodule entries so one of them cannot hide a whole directory', async () => {
    for (const listing of [
      [entry, { ...entry, path: 'link.ts', mode: '120000' }],
      [entry, { ...entry, path: 'vendor', mode: '160000', type: 'commit' }],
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
    expect(() => providerOperationOrThrow('githubOrganization', 'pulls.create')).toThrow(
      'unsupported_operation',
    );
    expect(acceptedCredentialMethods('githubOrganization')).not.toContain('bearer');
  });
});
