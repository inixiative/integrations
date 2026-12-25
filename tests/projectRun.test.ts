import { expect, it } from 'bun:test';
import { SignetHttpError } from '@inixiative/signet';
import { resolveProjectRun } from '../src/providers/models/projectRun';

const id = Bun.randomUUIDv7(),
  enrollmentId = Bun.randomUUIDv7(),
  projectId = Bun.randomUUIDv7(),
  integrationId = Bun.randomUUIDv7(),
  capacityId = Bun.randomUUIDv7();
const choice = {
  runtime: 'codex',
  model: 'm',
  effort: 'medium',
  authentication: 'api-key',
  integrationIds: [integrationId],
} as const;
const preference = { ...choice, integrationIds: [integrationId] };
const request = {
  projectId,
  enrollmentId,
  preferences: [preference, { ...preference, model: 'm2' }],
};
const harness = (changes: object = {}, firstError?: Error) => {
  const calls: string[] = [];
  const post = async (action: string, body: unknown) => {
    calls.push(action);
    if (action === 'revokeRun') {
      expect(body).toEqual({ bindingId: id });
      return {};
    }
    if (firstError && calls.length === 1) throw firstError;
    const { runId, selection } = body as { runId: string; selection: typeof preference };
    return {
      ...selection,
      id,
      runId,
      signetEnrollmentId: enrollmentId,
      capacityId,
      integrationId,
      gatewayPath: '/api/v1/access/gateway/' + id + '/v1',
      expiresAt: new Date(Date.now() + 60000).toISOString(),
      ...changes,
    };
  };
  return { url: 'https://kingdom.example', post, calls };
};
it('only an explicit pre-dispatch refusal advances to the next choice', async () => {
  const client = harness({}, new SignetHttpError(503, undefined, 'capacity_unavailable'));
  const run = await resolveProjectRun(client, request);
  expect(run.choice.model).toBe('m2');
  await run.revoke();
  expect(client.calls).toEqual(['resolveRun', 'resolveRun', 'revokeRun']);
  for (const failure of [new SignetHttpError(503), new Error('dropped')]) {
    const broken = harness({}, failure);
    await expect(resolveProjectRun(broken, request)).rejects.toThrow();
    expect(broken.calls).toEqual(['resolveRun']);
  }
});
it('refuses a foreign run without revoking it, and revokes a known run on a mismatched binding', async () => {
  for (const changes of [
    { runId: Bun.randomUUIDv7() },
    { signetEnrollmentId: Bun.randomUUIDv7() },
  ]) {
    const client = harness(changes);
    await expect(resolveProjectRun(client, request)).rejects.toThrow();
    expect(client.calls).toEqual(['resolveRun']);
  }
  for (const changes of [
    { model: 'other' },
    { gatewayPath: '/wrong' },
    { gatewayPath: '/api/v1/access/releaseSubscription' },
    { integrationId: Bun.randomUUIDv7() },
    { expiresAt: new Date().toISOString() },
  ]) {
    const client = harness(changes);
    await expect(resolveProjectRun(client, request)).rejects.toThrow();
    expect(client.calls).toEqual(['resolveRun', 'revokeRun']);
  }
});
it('checks capacity pairs, service lifetime and the final explicit refusal', async () => {
  const client = harness();
  await expect(
    resolveProjectRun(client, {
      ...request,
      preferences: [{ ...preference, resources: [{ id: Bun.randomUUIDv7(), integrationId }] }],
    }),
  ).rejects.toThrow();
  await expect(resolveProjectRun(client, { ...request, minRemainingMs: 90000 })).rejects.toThrow();
  expect(client.calls).toEqual(['resolveRun', 'revokeRun', 'resolveRun', 'revokeRun']);
  const failure = new SignetHttpError(503, undefined, 'capacity_unavailable');
  await expect(
    resolveProjectRun(harness({}, failure), { ...request, preferences: [preference] }),
  ).rejects.toThrow(failure);
});
it('says a run has ended only when Kingdom refuses the same request', async () => {
  const client = harness();
  const asked: unknown[] = [];
  let answer: () => unknown = () => ({});
  const run = await resolveProjectRun(
    {
      url: client.url,
      post: async (action, body) => {
        asked.push(body);
        return asked.length === 1 ? client.post(action, body) : answer();
      },
    },
    request,
  );
  expect(await run.hasEnded()).toBe(false);
  for (const [error, ended] of [
    [new SignetHttpError(403), true],
    [new SignetHttpError(401), true],
    [new SignetHttpError(503, undefined, 'capacity_unavailable'), false],
    [new Error('dropped'), false],
  ] as const) {
    answer = () => {
      throw error;
    };
    expect(await run.hasEnded()).toBe(ended);
  }
  expect(asked).toEqual(Array(6).fill(asked[0]));
});
it('checks the released credential against its binding and caps renewed access at the binding expiry', async () => {
  const { url, post } = harness();
  const short = new Date(Date.now() + 30000).toISOString();
  const api = await resolveProjectRun(
    {
      url,
      post: async (action, body) =>
        action === 'renewRun'
          ? { secret: 'kingdom_run_' + 'x'.repeat(43), expiresAt: short }
          : post(action, body),
    },
    request,
  );
  expect((await api.signIn()).expiresAt).toBe(Date.parse(short));
  const subscription = harness({ gatewayPath: '/api/v1/access/releaseSubscription' });
  const account = {
    ...preference,
    runtime: 'gemini' as const,
    authentication: 'subscription' as const,
  };
  const identity = {
    bindingId: id,
    capacityId,
    integrationId,
    runtime: 'gemini',
    accessToken: 'refresh',
    expiresAt: null,
  };
  const client = {
    url,
    post: async (action: string, body: unknown) =>
      action === 'releaseSubscription' ? identity : subscription.post(action, body),
  };
  const run = await resolveProjectRun(client, { ...request, preferences: [account] });
  expect((await run.signIn()).expiresAt).toBe(Date.parse(run.binding.expiresAt));
  identity.integrationId = Bun.randomUUIDv7();
  await expect(run.signIn()).rejects.toThrow();
});
it.each([
  ['claude', ''],
  ['codex', '/v1'],
  ['gemini', ''],
] as const)('gives a %s subscription run a token for the gateway, and never its login', async (runtime, version) => {
  const gatewayPath = `/api/v1/access/gateway/${id}${version}`;
  const { url, post, calls } = harness({ gatewayPath });
  const secret = 'kingdom_run_' + 'x'.repeat(43);
  const client = {
    url,
    post: async (action: string, body: unknown) =>
      action === 'renewRun'
        ? { secret, expiresAt: new Date(Date.now() + 30000).toISOString() }
        : post(action, body),
  };
  const account = { ...preference, runtime, authentication: 'subscription' as const };
  const run = await resolveProjectRun(client, { ...request, preferences: [account] });
  expect(run.isLoginReleased).toBe(false);
  expect((await run.signIn()).access).toEqual({
    runtime,
    authentication: 'subscription',
    gateway: { url: url + gatewayPath, token: secret },
  });
  expect(calls).toEqual(['resolveRun']);
});
it.each([
  'claude',
  'codex',
] as const)('refuses a run that would be handed a %s login', async (runtime) => {
  const client = harness({ gatewayPath: '/api/v1/access/releaseSubscription' });
  const account = { ...preference, runtime, authentication: 'subscription' as const };
  await expect(resolveProjectRun(client, { ...request, preferences: [account] })).rejects.toThrow();
  expect(client.calls).toEqual(['resolveRun', 'revokeRun']);
});
it('releases an Antigravity login as the refresh token its CLI renews from', async () => {
  const subscription = harness({ gatewayPath: '/api/v1/access/releaseSubscription' });
  const account = { ...preference, runtime: 'gemini', authentication: 'subscription' } as const;
  const released = {
    bindingId: id,
    capacityId,
    integrationId,
    runtime: 'gemini',
    accessToken: 'refresh',
    expiresAt: null,
  };
  const client = {
    url: subscription.url,
    post: async (action: string, body: unknown) =>
      action === 'releaseSubscription' ? released : subscription.post(action, body),
  };
  const run = await resolveProjectRun(client, { ...request, preferences: [account] });
  expect(run.isLoginReleased).toBe(true);
  expect(await run.signIn()).toEqual({
    access: { runtime: 'gemini', refreshToken: 'refresh' },
    expiresAt: Date.parse(run.binding.expiresAt),
  });
});
