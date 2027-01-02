import { describe, expect, it } from 'bun:test';
import type { ApiSend } from '@inixiative/api-client';
import { acceptedCredentialMethods } from '../src/catalog/acceptedCredentialMethods';
import { findProvider } from '../src/catalog/findProvider';
import { isUncalledLeaf } from '../src/catalog/isUncalledLeaf';
import { providerServesInferenceProtocol } from '../src/catalog/providerServesInferenceProtocol';
import { providers } from '../src/catalog/providers';
import {
  type CredentialMethod,
  type Provider,
  providerDefinitionSchema,
  subscriptionRuntimeSchema,
} from '../src/contracts';
import { credentialAuth } from '../src/credentials/credentialAuth';
import { providerOperation } from '../src/operations/providerOperation';
import type { ProviderOperationInput } from '../src/operations/providerOperationInput';
import { providerOperations } from '../src/operations/providerOperations';
import { modelIdSchema, modelPreferenceSchema } from '../src/providers/models/contracts';
import { resourceExternalIdSchemas } from '../src/resources/resourceExternalIdSchemas';

const isGithub = (key: string) => key === 'githubOrganization' || key === 'githubUser';

const firstOperation = (key: Provider) => {
  const operation = providers.find((item) => item.key === key)?.operations[0];
  if (!operation) throw new Error(`${key} declares no operation`);
  return operation;
};

const operationSampleInput = (
  provider: Provider,
  operationKey?: string,
): Record<string, unknown> => {
  const sha = 'a'.repeat(40);
  if (isGithub(provider)) {
    switch (operationKey) {
      case 'pulls.read':
      case 'pulls.commits.read':
      case 'pulls.reviews.read':
      case 'pulls.reviewThreads.read':
        return { pullNumber: 42 };
      case 'issues.read':
      case 'issues.comments.read':
        return { issueNumber: 42 };
      case 'refs.create':
        return { branch: 'oracle/docs', objectId: sha };
      case 'commits.create':
        return {
          branch: 'oracle/docs',
          expectedHeadSha: sha,
          message: 'docs: update',
          changes: [{ path: 'docs/a.md', content: 'hi' }],
        };
      case 'branches.merge':
        return { head: 'oracle/docs', headSha: sha, base: 'main' };
      case 'branches.update':
        return { branch: 'oracle/docs', from: 'main' };
      case 'pulls.create':
        return { title: 'Update docs', head: 'oracle/docs', base: 'main' };
      case 'git.fetchToken.create':
        return {};
      default:
        return { objectId: sha };
    }
  }
  if (provider === 'slack') {
    return operationKey === 'messages.replies.read' ? { ts: '1700000000.000100' } : {};
  }
  if (provider === 'linear') return { issueId: 'ACM-42' };
  return {};
};

const envelope = (
  key: Provider,
  kind = firstOperation(key).resourceKind,
  operationKey?: string,
): ProviderOperationInput => ({
  configuration: ['jira', 'confluence'].includes(key) ? { cloudId: Bun.randomUUIDv7() } : {},
  ...(key === 'githubOrganization' ? { subjectId: '77' } : {}),
  resource: {
    kind,
    externalId: isGithub(key) ? '1296269' : 'resource-123',
    metadata:
      key === 'teams'
        ? { teamId: Bun.randomUUIDv7() }
        : isGithub(key)
          ? { fullName: 'inixiative/kingdom' }
          : {},
  },
  input: operationSampleInput(key, operationKey),
  limit: 15,
});

const methodOf = (key: Provider): CredentialMethod =>
  acceptedCredentialMethods(key).includes('bearer')
    ? 'bearer'
    : (acceptedCredentialMethods(key)[0] ?? 'oauth2');

const call = (
  provider: Provider,
  operation: string,
  input: ProviderOperationInput | ProviderOperationInput[],
  send: ApiSend,
  { method = methodOf(provider), token = 'private-provider-token' } = {},
) =>
  providerOperation(provider, operation)(
    {
      baseUrl: findProvider(provider)?.apiBaseUrl ?? '',
      auth: credentialAuth({ provider, method, token: async () => token }),
      send,
    },
    input,
  );

const recording = (answer: (request: Request) => Response = () => Response.json({})) => {
  const requests: Request[] = [];
  const send: ApiSend = async (request) => {
    requests.push(request);
    return answer(request);
  };
  return { requests, send };
};

describe('the catalog is generated from the operations', () => {
  it('lists every operation of the registry with its own key and meta, and validates', () => {
    for (const definition of providers) {
      expect(providerDefinitionSchema.safeParse(definition).success).toBe(true);
      for (const [key, operation] of Object.entries(providerOperations[definition.key])) {
        const { meta } = operation.definition;
        expect(operation.definition.key).toBe(key);
        if (!meta) throw new Error(`${key} declares no meta`);
        expect(definition.operations).toContainEqual({
          key,
          name: meta.name,
          resourceKind: meta.resourceKind,
          requiredScopes: meta.requiredScopes,
        });
      }
      if (Object.keys(providerOperations[definition.key]).length > 0)
        expect(definition.apiBaseUrl).toStartWith('https://');
    }
  });
  it('a provider names its inference protocols exactly when it declares inference.create', () => {
    const inferenceProvider = providers.find((definition) => definition.inferenceProtocols);
    if (!inferenceProvider) throw new Error('the catalog has no inference provider');
    const { inferenceProtocols: _, ...withoutProtocols } = inferenceProvider;
    expect(providerDefinitionSchema.safeParse(withoutProtocols).success).toBe(false);
    for (const refused of [
      { ...inferenceProvider, operations: [] },
      { ...inferenceProvider, inferenceProtocols: [] },
    ])
      expect(providerDefinitionSchema.safeParse(refused).success).toBe(false);
    for (const inferenceProtocol of inferenceProvider.inferenceProtocols ?? [])
      expect(providerServesInferenceProtocol(inferenceProvider.key, inferenceProtocol)).toBe(true);
    expect(providerServesInferenceProtocol('slack', 'messages')).toBe(false);
    expect(providerServesInferenceProtocol(null, 'messages')).toBe(false);
  });
  it('identifies the model resources of every inference provider by the model id a preference names', () => {
    for (const { key, inferenceProtocols } of providers)
      expect(resourceExternalIdSchemas[key] === modelIdSchema).toBe(Boolean(inferenceProtocols));
    expect(modelPreferenceSchema.shape.model).toBe(modelIdSchema);
    expect(modelIdSchema.safeParse('team-haiku.v1_2').success).toBe(true);
    for (const refused of ['', '-leading', 'bedrock/claude', 'ft:gpt-5:team', 'a'.repeat(121)])
      expect(modelIdSchema.safeParse(refused).success, refused).toBe(false);
  });
  it('refuses every catalog leaf that is not called through this package', () => {
    for (const definition of providers)
      for (const operation of definition.operations) {
        if (Object.hasOwn(providerOperations[definition.key], operation.key)) continue;
        const declaredElsewhere =
          isUncalledLeaf(operation.key) ||
          definition.key === 'archive' ||
          definition.delivery === 'installationSocket' ||
          definition.delivery === 'kingdom' ||
          operation.key === 'inference.create' ||
          operation.key === 'subscription.use';
        expect(declaredElsewhere).toBe(true);
        expect(() => providerOperation(definition.key, operation.key)).toThrow(
          'unsupported_operation',
        );
      }
    expect(() => providerOperation('slack', 'chat.postMessage')).toThrow('unsupported_operation');
    expect(() => providerOperation('slack', 'toString')).toThrow('unsupported_operation');
  });
});

describe('integration transports', () => {
  it('uses fixed HTTPS destinations and the credential the auth builds', async () => {
    const hosts: Partial<Record<Provider, string>> = {
      githubOrganization: 'api.github.com',
      githubUser: 'api.github.com',
      slack: 'slack.com',
      discord: 'discord.com',
      teams: 'graph.microsoft.com',
      linear: 'api.linear.app',
      notion: 'api.notion.com',
      jira: 'api.atlassian.com',
      gmail: 'gmail.googleapis.com',
      drive: 'www.googleapis.com',
      confluence: 'api.atlassian.com',
    };
    for (const definition of providers)
      for (const [key, operation] of Object.entries(providerOperations[definition.key])) {
        const { requests, send } = recording();
        const input = envelope(definition.key, operation.definition.meta?.resourceKind, key);
        await call(
          definition.key,
          key,
          'batch' in operation.definition ? [input] : input,
          send,
        ).catch(() => null);
        expect(requests).toHaveLength(1);
        const [request] = requests;
        if (!request) throw new Error(`${definition.key} ${key} sent nothing`);
        expect(new URL(request.url).hostname).toBe(hosts[definition.key] ?? '');
        expect(request.url).toStartWith(findProvider(definition.key)?.apiBaseUrl ?? '-');
        expect(request.redirect).toBe('error');
        expect(request.url).not.toContain('private-provider-token');
        expect(request.headers.get('authorization')).toBe(
          definition.key === 'discord'
            ? 'Bot private-provider-token'
            : 'Bearer private-provider-token',
        );
      }
  });
  it('rejects URL, header, path traversal, kind and configuration injection before sending', async () => {
    const { requests, send } = recording();
    for (const externalId of [
      '../secret',
      '..',
      '.',
      'https://evil.test',
      'x?token=a',
      'x%2fsecret',
    ])
      await expect(
        call(
          'drive',
          'files.read',
          { ...envelope('drive'), resource: { ...envelope('drive').resource, externalId } },
          send,
        ),
      ).rejects.toThrow('invalid_request');
    await expect(
      call(
        'slack',
        'conversations.read',
        { ...envelope('slack'), configuration: { baseUrl: 'https://evil.test' } },
        send,
      ),
    ).rejects.toThrow('invalid_request');
    await expect(
      call(
        'slack',
        'conversations.read',
        { ...envelope('slack'), resource: { ...envelope('slack').resource, kind: 'user' } },
        send,
      ),
    ).rejects.toThrow('invalid_request');
    await expect(
      call('slack', 'conversations.read', envelope('slack'), send, {
        token: 'token\r\nX-Extra: bad',
      }),
    ).rejects.toThrow('unsupported_authentication');
    expect(requests).toHaveLength(0);
  });
  it('never sends a token outside the provider’s base URL, whatever the stored resource holds', async () => {
    const { requests, send } = recording();
    const escapes = ['../../x', '..', '.', 'x/../../y', '//evil.test/x', '%2e%2e', 'x\\..\\y'];
    for (const [provider, key] of [
      ['drive', 'files.read'],
      ['notion', 'blocks.read'],
      ['discord', 'messages.read'],
      ['gmail', 'messages.read'],
    ] as const)
      for (const externalId of escapes) {
        const base = envelope(provider, provider === 'gmail' ? 'message' : undefined);
        await expect(
          call(provider, key, { ...base, resource: { ...base.resource, externalId } }, send),
        ).rejects.toThrow('invalid_request');
      }
    for (const fullName of ['inixiative/..', '../kingdom', 'inixiative/../../x', 'a/b/c'])
      await expect(
        call(
          'githubOrganization',
          'blobs.read',
          {
            ...envelope('githubOrganization'),
            resource: { ...envelope('githubOrganization').resource, metadata: { fullName } },
          },
          send,
        ),
      ).rejects.toThrow('invalid_request');
    await expect(
      call(
        'jira',
        'issues.read',
        { ...envelope('jira'), configuration: { cloudId: '../../x' } },
        send,
      ),
    ).rejects.toThrow('invalid_request');
    expect(requests).toHaveLength(0);
  });
  it('refuses a credential method the provider does not accept', () => {
    for (const [provider, method] of [
      ['discord', 'bearer'],
      ['slack', 'apiKey'],
      ['githubOrganization', 'bearer'],
    ] as const)
      expect(() => credentialAuth({ provider, method, token: async () => 'token' })).toThrow(
        'unsupported_authentication',
      );
  });
  it('ignores input an operation without one is handed, as before', async () => {
    const { requests, send } = recording(() => Response.json({ id: 'f' }));
    await call('drive', 'files.read', { ...envelope('drive'), input: { objectId: 'x' } }, send);
    expect(requests).toHaveLength(1);
    expect(requests[0]?.headers.get('accept')).toBe('application/json');
  });
  it('uses variables for Linear IDs, enforces team ownership, and keeps API-key authentication provider-specific', async () => {
    const { requests, send } = recording(() =>
      Response.json({
        data: { issue: { id: 'iss-42', identifier: 'ACM-42', team: { id: 'resource-123' } } },
      }),
    );
    await call('linear', 'issues.read', envelope('linear'), send, { method: 'apiKey' });
    expect(requests[0]?.headers.get('authorization')).toBe('private-provider-token');
    expect(await requests[0]?.json()).toMatchObject({ variables: { id: 'ACM-42' } });
    const wrongTeam = recording(() =>
      Response.json({
        data: { issue: { id: 'iss-99', identifier: 'OTHER-1', team: { id: 'other-team' } } },
      }),
    );
    await expect(
      call('linear', 'issues.read', envelope('linear'), wrongTeam.send, { method: 'apiKey' }),
    ).rejects.toThrow('provider_not_found');
    expect(acceptedCredentialMethods('slack')).not.toContain('apiKey');
    for (const [provider, header, value] of [
      ['anthropic', 'x-api-key', 'key'],
      ['geminiApi', 'x-goog-api-key', 'key'],
      ['openai', 'authorization', 'Bearer key'],
      ['xai', 'authorization', 'Bearer key'],
      ['litellm', 'authorization', 'Bearer key'],
    ] as const) {
      const auth = credentialAuth({ provider, method: 'apiKey', token: async () => 'key' });
      expect(new Headers((await auth({ path: '' })).headers).get(header)).toBe(value);
    }
  });
  it('does not return provider transport metadata or unrequested Slack message fields', async () => {
    const { requests, send } = recording(() =>
      Response.json({
        ok: true,
        messages: [{ ts: '1', text: 'Hello', user: 'U1', private: 'not requested' }],
        response_metadata: { next_cursor: 'hidden' },
        has_more: true,
      }),
    );
    expect(await call('slack', 'messages.read', envelope('slack'), send)).toEqual({
      messages: [{ ts: '1', text: 'Hello', user: 'U1' }],
      hasMore: true,
      nextCursor: 'hidden',
    });
    const url = new URL(String(requests[0]?.url));
    expect(url.pathname).toBe('/api/conversations.history');
    expect(url.searchParams.get('channel')).toBe('resource-123');
  });
  it('reads Discord channels with a bot token and returns only requested message fields', async () => {
    const discord = { ...envelope('discord'), limit: 2 };
    const { requests, send } = recording(() =>
      Response.json([
        {
          id: '1',
          content: 'Roll for initiative',
          timestamp: '2026-09-24T00:00:00Z',
          type: 0,
          author: {
            id: 'U1',
            username: 'dm',
            global_name: 'Dungeon Master',
            email: 'hidden@example.com',
          },
          attachments: [{ url: 'https://cdn.discordapp.com/private' }],
        },
        {
          id: '2',
          content: 'Nat 20',
          timestamp: '2026-09-24T00:00:01Z',
          type: 0,
          author: { id: 'U2', username: 'rogue' },
        },
      ]),
    );
    const result = await call('discord', 'messages.read', discord, send, { method: 'apiKey' });
    expect(requests[0]?.url).toBe(
      'https://discord.com/api/v10/channels/resource-123/messages?limit=2',
    );
    expect(acceptedCredentialMethods('discord')).toEqual(['apiKey']);
    expect(result).toEqual({
      messages: [
        {
          id: '1',
          content: 'Roll for initiative',
          timestamp: '2026-09-24T00:00:00Z',
          type: 0,
          author: { id: 'U1', username: 'dm', global_name: 'Dungeon Master' },
        },
        {
          id: '2',
          content: 'Nat 20',
          timestamp: '2026-09-24T00:00:01Z',
          type: 0,
          author: { id: 'U2', username: 'rogue' },
        },
      ],
      hasMore: true,
    });
    await expect(
      call(
        'discord',
        'messages.read',
        discord,
        async () => new Response('private-provider-token', { status: 401 }),
        { method: 'apiKey' },
      ),
    ).rejects.toThrow('provider_authentication_expired');
  });
  it('normalizes authentication, rate-limit, and provider error bodies without exposing secrets', async () => {
    for (const status of [401, 403, 429, 500])
      await expect(
        call(
          'drive',
          'files.read',
          envelope('drive'),
          async () => new Response('private-provider-token', { status }),
        ),
      ).rejects.toThrow(/^provider_/);
    await expect(
      call('slack', 'conversations.read', envelope('slack'), async () =>
        Response.json({ ok: false, error: 'private-provider-token' }),
      ),
    ).rejects.toThrow('provider_access_denied');
    await expect(
      call('linear', 'issues.read', envelope('linear'), async () =>
        Response.json({ errors: [{ message: 'private-provider-token' }] }),
      ),
    ).rejects.toThrow('provider_failed');
    await expect(
      call('linear', 'issues.read', envelope('linear'), async () =>
        Response.json({
          errors: [{ message: 'Entity not found: Issue', extensions: { type: 'not_found' } }],
        }),
      ),
    ).rejects.toThrow('provider_not_found');
    await expect(
      call('linear', 'issues.read', envelope('linear'), async () =>
        Response.json({ errors: [{ message: 'Entity not found' }] }),
      ),
    ).rejects.toThrow('provider_not_found');
  });
  it('bounds upstream responses and rejects malformed JSON', async () => {
    await expect(
      call(
        'drive',
        'files.read',
        envelope('drive'),
        async () => new Response('x'.repeat(1024 * 1024 + 1)),
      ),
    ).rejects.toThrow('provider_response_too_large');
    await expect(
      call('drive', 'files.read', envelope('drive'), async () => new Response('not-json')),
    ).rejects.toThrow('provider_invalid_response');
  });
  it('builds Jira, Confluence and Teams paths from the stored configuration and metadata', async () => {
    const cloudId = Bun.randomUUIDv7();
    const teamId = Bun.randomUUIDv7();
    const { requests, send } = recording();
    await call('jira', 'issues.read', { ...envelope('jira'), configuration: { cloudId } }, send);
    await call(
      'confluence',
      'pages.read',
      { ...envelope('confluence'), configuration: { cloudId } },
      send,
    );
    await call(
      'teams',
      'messages.read',
      { ...envelope('teams'), resource: { ...envelope('teams').resource, metadata: { teamId } } },
      send,
    ).catch(() => null);
    expect(requests.map((request) => new URL(request.url).pathname)).toEqual([
      `/ex/jira/${cloudId}/rest/api/3/issue/resource-123`,
      `/ex/confluence/${cloudId}/wiki/api/v2/pages/resource-123`,
      `/v1.0/teams/${teamId}/channels/resource-123/messages`,
    ]);
  });
  it('exposes chorus resource externalId handles to Signet holders', () => {
    const chorus = providers.find((item) => item.key === 'chorus');
    expect(chorus?.holderHandleKinds).toContain('chorus');
  });
  it('reads Slack thread replies via conversations.replies with strict ts validation and 15-item cap', async () => {
    const { requests, send } = recording(() =>
      Response.json({
        ok: true,
        messages: [
          {
            ts: '1700000000.000100',
            thread_ts: '1700000000.000100',
            text: 'Parent message',
            user: 'U1',
            type: 'message',
            extra_ignored: 'drop',
          },
          {
            ts: '1700000005.000200',
            thread_ts: '1700000000.000100',
            text: 'Thread reply',
            user: 'U2',
            type: 'message',
          },
        ],
        has_more: true,
        response_metadata: { next_cursor: 'cur-slack-1' },
      }),
    );
    const result = await call(
      'slack',
      'messages.replies.read',
      {
        ...envelope('slack', 'channel'),
        limit: 50,
        input: { ts: '1700000000.000100' },
      },
      send,
    );
    expect(requests).toHaveLength(1);
    const [request] = requests;
    if (!request) throw new Error('expected request');
    const url = new URL(request.url);
    expect(url.pathname).toBe('/api/conversations.replies');
    expect(url.searchParams.get('channel')).toBe('resource-123');
    expect(url.searchParams.get('ts')).toBe('1700000000.000100');
    expect(url.searchParams.get('limit')).toBe('15');
    expect(result).toEqual({
      messages: [
        {
          ts: '1700000000.000100',
          thread_ts: '1700000000.000100',
          text: 'Parent message',
          user: 'U1',
          type: 'message',
        },
        {
          ts: '1700000005.000200',
          thread_ts: '1700000000.000100',
          text: 'Thread reply',
          user: 'U2',
          type: 'message',
        },
      ],
      hasMore: true,
      nextCursor: 'cur-slack-1',
    });

    await expect(
      call(
        'slack',
        'messages.replies.read',
        { ...envelope('slack', 'channel'), input: { ts: '1700000000.000100' } },
        async () => Response.json({ ok: true, messages: [], has_more: true }),
      ),
    ).rejects.toThrow('provider_invalid_response');

    for (const badTs of ['', 'not-a-ts', '1700000000.000100&channel=C999', '../secret']) {
      await expect(
        call(
          'slack',
          'messages.replies.read',
          { ...envelope('slack', 'channel'), input: { ts: badTs } },
          send,
        ),
      ).rejects.toThrow('invalid_request');
    }
    expect(requests).toHaveLength(1);
  });
  it('reads Linear issue history via GraphQL on a team with selected fields, cursor, and team check', async () => {
    const { requests, send } = recording(() =>
      Response.json({
        data: {
          issue: {
            id: 'iss-1',
            identifier: 'ENG-42',
            team: { id: 'resource-123' },
            history: {
              nodes: [
                {
                  id: 'h-1',
                  createdAt: '2026-12-10T10:00:00.000Z',
                  fromTitle: 'Old title',
                  toTitle: 'New title',
                  fromState: { name: 'Backlog' },
                  toState: { name: 'In Progress' },
                  fromPriority: 0,
                  toPriority: 2,
                  actor: { id: 'u-1', name: 'Aron' },
                  internalDrop: 'secret',
                },
              ],
              pageInfo: { hasNextPage: true, endCursor: 'lin-cur-1' },
            },
          },
        },
      }),
    );
    const result = await call(
      'linear',
      'issues.history.read',
      {
        ...envelope('linear', 'team', 'issues.history.read'),
        limit: 25,
        input: { issueId: 'ENG-42', cursor: 'lin-cur-0' },
      },
      send,
    );
    expect(requests).toHaveLength(1);
    const [request] = requests;
    if (!request) throw new Error('expected request');
    expect(await request.clone().json()).toMatchObject({
      variables: { id: 'ENG-42', first: 25, after: 'lin-cur-0' },
    });
    expect(result).toEqual({
      id: 'iss-1',
      identifier: 'ENG-42',
      history: [
        {
          id: 'h-1',
          createdAt: '2026-12-10T10:00:00.000Z',
          fromTitle: 'Old title',
          toTitle: 'New title',
          fromState: { name: 'Backlog' },
          toState: { name: 'In Progress' },
          fromPriority: 0,
          toPriority: 2,
          actor: { id: 'u-1', name: 'Aron' },
        },
      ],
      hasMore: true,
      nextCursor: 'lin-cur-1',
    });

    const wrongTeam = recording(() =>
      Response.json({
        data: {
          issue: {
            id: 'iss-1',
            identifier: 'ENG-42',
            team: { id: 'other-team' },
            history: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } },
          },
        },
      }),
    );
    await expect(
      call(
        'linear',
        'issues.history.read',
        { ...envelope('linear', 'team', 'issues.history.read'), input: { issueId: 'ENG-42' } },
        wrongTeam.send,
      ),
    ).rejects.toThrow('provider_not_found');
  });
});

describe('model access', () => {
  for (const [subscription, api] of [
    ['claude', 'anthropic'],
    ['codex', 'openai'],
    ['gemini', 'geminiApi'],
    ['grok', 'xai'],
  ] as const) {
    it(`separates ${subscription} subscription use from ${api} inference`, () => {
      const native = findProvider(subscription);
      expect(subscriptionRuntimeSchema.parse(subscription)).toBe(subscription);
      expect(native?.subscription).toBe(true);
      expect(native?.operations.map((op) => op.key)).toEqual(['subscription.use']);
      expect(findProvider(api)?.subscription).toBeFalsy();
      expect(findProvider(api)?.operations.map((op) => op.key)).toEqual(['inference.create']);
      expect(subscriptionRuntimeSchema.safeParse(api).success).toBe(false);
    });
  }

  it('holds an Antigravity login as a token with its refresh token, like a ChatGPT login', () => {
    expect(acceptedCredentialMethods('gemini')).toEqual(['oauth2']);
    expect(acceptedCredentialMethods('codex')).toEqual(['oauth2']);
    expect(acceptedCredentialMethods('grok')).toEqual(['oauth2']);
    expect(findProvider('gemini')?.delivery).toBeUndefined();
    expect(findProvider('grok')?.renewedByOwnProgram).toBeUndefined();
    expect(subscriptionRuntimeSchema.options).toEqual([
      'claude',
      'codex',
      'muse',
      'gemini',
      'grok',
    ]);
    expect(acceptedCredentialMethods('geminiApi')).toEqual(['apiKey']);
    expect(acceptedCredentialMethods('xai')).toEqual(['apiKey', 'bearer']);
  });
});
