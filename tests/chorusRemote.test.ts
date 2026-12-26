import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type ParsedSignetDescription, SignetClient, SignetHttpError } from '@inixiative/signet';
import { verifySignetProof } from '@inixiative/signet/proof';
import { type ChorusOperation, chorusResourceKind } from '../src/contracts';
import { createChorusRemote } from '../src/providers/chorus/services/createChorusRemote';
import { makeDirectChorusTransport } from '../src/providers/chorus/services/makeDirectChorusTransport';
import { makeKingdomChorusTransport } from '../src/providers/chorus/services/makeKingdomChorusTransport';

type SignetAccessHandle = Awaited<
  ReturnType<Parameters<typeof makeKingdomChorusTransport>[0]['fetchSignets']>
>[number];

const baseUrl = 'https://chorus.test/';
const spoke = {
  ok: true,
  result: {
    rosterRevision: 'r1',
    contributions: [
      {
        callId: '00000000-0000-4000-8000-000000000001',
        domain: 'convention',
        outcome: 'spoke',
        snippets: ['Use the repo helper.'],
        layers: [],
        confidence: 0.9,
      },
    ],
    elapsedMs: 5,
  },
};

type SeenRequest = { path: string; authorization: string | null; body: unknown };

const makeChorusHost = () => {
  const seen: SeenRequest[] = [];
  const send = async (request: Request) => {
    const body = (await request.json()) as { projectId: string; input: { moment?: string } };
    const path = new URL(request.url).pathname;
    seen.push({ path, authorization: request.headers.get('authorization'), body });
    if (request.headers.get('authorization') !== 'Bearer devtoken')
      return Response.json({ error: 'unauthorized' }, { status: 401 });
    if (!path.startsWith('/operations/chorus.'))
      return Response.json({ error: 'unknown_operation' }, { status: 404 });
    const reply = body.input.moment;
    if (reply === '400')
      return Response.json({ ok: false, refusal: 'invalid_request' }, { status: 400 });
    if (reply === '500') return Response.json({ ok: false, refusal: 'failed' }, { status: 500 });
    if (reply === 'warming') return Response.json({ ok: false, refusal: 'chorus_warming' });
    if (reply === 'off contract') return Response.json({ hello: 'world' });
    if (reply === 'never')
      await new Promise((_, reject) =>
        request.signal.addEventListener('abort', () => reject(request.signal.reason)),
      );
    return Response.json(spoke);
  };
  return { seen, send };
};

const token = (value: string | undefined) => async () => value;
const advise = (moment: string) => ({ moment, deadlineMs: 1_000 });

describe('makeDirectChorusTransport', () => {
  test('posts {projectId, input} to operations/<operation> with the bearer and returns the outcome', async () => {
    const { seen, send } = makeChorusHost();
    const transport = makeDirectChorusTransport({ baseUrl, send }, token('devtoken'));
    const outcome = await transport(
      'chorus.advise',
      { projectId: 'p1', input: advise('hi') },
      5_000,
    );
    expect(outcome).toEqual(spoke as never);
    expect(seen).toEqual([
      {
        path: '/operations/chorus.advise',
        authorization: 'Bearer devtoken',
        body: { projectId: 'p1', input: advise('hi') },
      },
    ]);
  });

  test('a wrong token is rejected, naming the status and the host’s error', async () => {
    const { send } = makeChorusHost();
    const outcome = await makeDirectChorusTransport({ baseUrl, send }, token('nope'))(
      'chorus.advise',
      { projectId: 'p1', input: advise('hi') },
      5_000,
    );
    expect(outcome).toEqual({
      ok: false,
      failure: 'rejected',
      message: 'Chorus answered 401 (unauthorized)',
    });
  });

  test('no token is a no_token failure and no request is sent', async () => {
    const { seen, send } = makeChorusHost();
    const outcome = await makeDirectChorusTransport({ baseUrl, send }, token(undefined))(
      'chorus.advise',
      { projectId: 'p1', input: advise('hi') },
      5_000,
    );
    expect(outcome).toMatchObject({ ok: false, failure: 'no_token' });
    expect(seen).toHaveLength(0);
  });

  test('a base URL with a path keeps it, and a path the host does not serve is rejected', async () => {
    const { seen, send } = makeChorusHost();
    const transport = makeDirectChorusTransport(
      { baseUrl: `${baseUrl}nested`, send },
      token('devtoken'),
    );
    const outcome = await transport(
      'chorus.advise',
      { projectId: 'p1', input: advise('hi') },
      5_000,
    );
    expect(seen[0]?.path).toBe('/nested/operations/chorus.advise');
    expect(outcome).toEqual({
      ok: false,
      failure: 'rejected',
      message: 'Chorus answered 404 (unknown_operation)',
    });
  });

  test('400 is invalid_request, 500 carries the host’s refusal, and a 200 refusal passes through', async () => {
    const { send } = makeChorusHost();
    const transport = makeDirectChorusTransport({ baseUrl, send }, token('devtoken'));
    const call = (moment: string) =>
      transport('chorus.advise', { projectId: 'p1', input: advise(moment) }, 5_000);
    expect(await call('400')).toMatchObject({ ok: false, refusal: 'invalid_request' });
    expect(await call('500')).toEqual({ ok: false, refusal: 'failed' });
    expect(await call('warming')).toEqual({ ok: false, refusal: 'chorus_warming' });
  });

  test('a body off the contract is invalid_response', async () => {
    const { send } = makeChorusHost();
    const outcome = await makeDirectChorusTransport({ baseUrl, send }, token('devtoken'))(
      'chorus.advise',
      { projectId: 'p1', input: advise('off contract') },
      5_000,
    );
    expect(outcome).toMatchObject({ ok: false, failure: 'invalid_response' });
  });

  test('no answer in time is a timeout', async () => {
    const { send } = makeChorusHost();
    const outcome = await makeDirectChorusTransport({ baseUrl, send }, token('devtoken'))(
      'chorus.advise',
      { projectId: 'p1', input: advise('never') },
      50,
    );
    expect(outcome).toEqual({
      ok: false,
      failure: 'timeout',
      message: 'Chorus did not answer within 50ms',
    });
  });

  test('a host that cannot be reached is unreachable', async () => {
    const send = async () => {
      throw new TypeError('connection refused');
    };
    const outcome = await makeDirectChorusTransport({ baseUrl, send }, token('devtoken'))(
      'chorus.advise',
      { projectId: 'p1', input: advise('hi') },
      5_000,
    );
    expect(outcome).toMatchObject({ ok: false, failure: 'unreachable' });
  });
});

describe('createChorusRemote', () => {
  test('an input off the schema is invalid_request and never reaches the transport', async () => {
    let sent = 0;
    const remote = createChorusRemote({
      projectId: 'p1',
      endpoint: baseUrl,
      transport: async () => {
        sent += 1;
        return spoke as never;
      },
    });
    const outcome = await remote.call('chorus.advise', { moment: '', deadlineMs: 1_000 });
    expect(outcome).toMatchObject({ ok: false, refusal: 'invalid_request' });
    expect(sent).toBe(0);
  });

  test('sends its project id and waits deadlineMs plus slack, or the operation’s own timeout', async () => {
    const calls: { projectId: string; timeoutMs: number }[] = [];
    const remote = createChorusRemote({
      projectId: 'p1',
      endpoint: baseUrl,
      transport: async (_operation, call, timeoutMs) => {
        calls.push({ projectId: call.projectId, timeoutMs });
        return spoke as never;
      },
    });
    await remote.call('chorus.advise', advise('hi'));
    await remote.call('chorus.advise', { moment: 'hi' });
    expect(calls).toEqual([
      { projectId: 'p1', timeoutMs: 6_000 },
      { projectId: 'p1', timeoutMs: 180_000 },
    ]);
  });
});

const chorusGrant = () => ({
  projectId: Bun.randomUUIDv7(),
  integrationId: Bun.randomUUIDv7(),
  resourceId: Bun.randomUUIDv7(),
});

const descriptionOf = (
  signetId: string,
  grant: ReturnType<typeof chorusGrant>,
  operations: ChorusOperation[],
): ParsedSignetDescription => ({
  signetId,
  name: 'Test Signet',
  expiresAt: null,
  lifecycle: 'ongoing',
  taskId: null,
  currentRevision: 1,
  remainingRequests: null,
  dropped: [],
  operations: operations.map((key) => ({
    key,
    name: key,
    resources: [
      {
        id: grant.resourceId,
        name: 'Chorus',
        kind: chorusResourceKind,
        externalId: grant.projectId,
        integrationId: grant.integrationId,
        provider: 'chorus',
      },
    ],
  })),
});

const advised = (rosterRevision: string) => ({
  executionId: Bun.randomUUIDv7(),
  result: { rosterRevision, contributions: [], elapsedMs: 5 },
});

describe('makeKingdomChorusTransport', () => {
  test('maps Kingdom’s structured refusals, checks the result, and describes again once on an unstructured 403', async () => {
    const grant = chorusGrant();
    const signetId = Bun.randomUUIDv7();
    let describes = 0;
    let next: 'warming' | 'timeout' | 'off contract' | 'answer' = 'warming';
    const handle: SignetAccessHandle = {
      signetId,
      describe: async () => {
        describes += 1;
        return descriptionOf(signetId, grant, ['chorus.advise']);
      },
      execute: async (request) => {
        if (next === 'warming')
          throw new SignetHttpError(
            503,
            'chorus_warming; execution x',
            'chorus_warming',
            'Warming up',
          );
        if (next === 'timeout')
          throw new SignetHttpError(504, 'host_timeout; execution x', 'host_timeout');
        if (next === 'off contract')
          return { executionId: Bun.randomUUIDv7(), result: { bogus: true } };
        if (request.input.resourceId !== grant.resourceId)
          throw new SignetHttpError(403, 'Resource rotated');
        return advised('rev-rotated');
      },
    };
    const { transport } = makeKingdomChorusTransport({
      endpoint: 'kingdom:test',
      fetchSignets: async () => [handle],
    });
    const call = (moment: string, projectId = grant.projectId) =>
      transport('chorus.advise', { projectId, input: { moment } }, 5_000);

    expect(await call('a')).toEqual({
      ok: false,
      refusal: 'chorus_warming',
      message: 'Warming up',
    });
    next = 'timeout';
    expect(await call('b')).toMatchObject({ ok: false, failure: 'timeout' });
    next = 'off contract';
    expect(await call('c')).toMatchObject({ ok: false, failure: 'invalid_response' });

    next = 'answer';
    const describesBefore = describes;
    grant.resourceId = Bun.randomUUIDv7();
    expect(await call('d')).toEqual({
      ok: true,
      result: { rosterRevision: 'rev-rotated', contributions: [], elapsedMs: 5 },
    });
    expect(describes).toBe(describesBefore + 1);

    expect(await call('e', Bun.randomUUIDv7())).toMatchObject({
      ok: false,
      failure: 'no_grant',
    });
  });

  test('access_changed describes again and asks once more within the deadline, and never a third time', async () => {
    const grant = chorusGrant();
    const signetId = Bun.randomUUIDv7();
    let describes = 0;
    let remainingRefusals = 1;
    let hasGrant = true;
    const deadlines: unknown[] = [];
    let dropGrantOnRefusal = false;
    const handle: SignetAccessHandle = {
      signetId,
      describe: async () => {
        describes += 1;
        return descriptionOf(signetId, grant, hasGrant ? ['chorus.advise'] : []);
      },
      execute: async (request) => {
        deadlines.push(request.input.deadlineMs);
        if (remainingRefusals > 0) {
          remainingRefusals -= 1;
          if (dropGrantOnRefusal) hasGrant = false;
          await Bun.sleep(20);
          throw new SignetHttpError(
            409,
            'access_changed; execution x',
            'access_changed',
            'Signet revision changed',
          );
        }
        return advised('rev-after-access-change');
      },
    };
    const otherSignetId = Bun.randomUUIDv7();
    let otherExecutes = 0;
    let otherHasGrant = true;
    const otherHandle: SignetAccessHandle = {
      signetId: otherSignetId,
      describe: async () =>
        descriptionOf(otherSignetId, grant, otherHasGrant ? ['chorus.advise'] : []),
      execute: async () => {
        otherExecutes += 1;
        return advised('rev-other');
      },
    };
    const { transport, invalidate } = makeKingdomChorusTransport({
      endpoint: 'kingdom:test',
      fetchSignets: async () => [handle, otherHandle],
    });
    const call = (deadlineMs: number) =>
      transport(
        'chorus.advise',
        { projectId: grant.projectId, input: { moment: 'a', deadlineMs } },
        5_000,
      );

    expect(await call(4_000)).toEqual({
      ok: true,
      result: { rosterRevision: 'rev-after-access-change', contributions: [], elapsedMs: 5 },
    });
    expect(describes).toBe(2);
    expect(otherExecutes).toBe(0);
    expect(deadlines[0]).toBe(4_000);
    expect(deadlines[1]).toBeWithin(1_000, 3_990);

    remainingRefusals = 2;
    expect(await call(4_000)).toEqual({
      ok: false,
      refusal: 'access_changed',
      message: 'Signet revision changed',
    });
    expect(deadlines).toHaveLength(4);

    remainingRefusals = 1;
    dropGrantOnRefusal = true;
    expect(await call(4_000)).toEqual({
      ok: true,
      result: { rosterRevision: 'rev-other', contributions: [], elapsedMs: 5 },
    });
    expect(otherExecutes).toBe(1);

    invalidate();
    hasGrant = true;
    otherHasGrant = false;
    remainingRefusals = 1;
    expect(await call(4_000)).toMatchObject({ ok: false, failure: 'no_grant' });

    invalidate();
    dropGrantOnRefusal = false;
    hasGrant = true;
    otherHasGrant = true;
    remainingRefusals = 1;
    const before = deadlines.length;
    expect(await call(1_005)).toEqual({
      ok: false,
      refusal: 'access_changed',
      message: 'Signet revision changed',
    });
    expect(deadlines).toHaveLength(before + 1);
  });

  test('a structured 403 is the host’s answer; an unstructured 403 moves on to the next Signet', async () => {
    const grant = chorusGrant();
    let describes = 0;
    let executes = 0;
    let hostUnavailable = true;
    const makeHandle = (refuses: boolean): SignetAccessHandle => {
      const signetId = Bun.randomUUIDv7();
      return {
        signetId,
        describe: async () => {
          describes += 1;
          return descriptionOf(signetId, grant, ['chorus.advise']);
        },
        execute: async () => {
          executes += 1;
          if (hostUnavailable)
            throw new SignetHttpError(403, 'host_unavailable', 'host_unavailable');
          if (refuses) throw new SignetHttpError(403, 'Signet quota exhausted');
          return advised('rev-second-signet');
        },
      };
    };
    const handles = [makeHandle(true), makeHandle(false)];
    const { transport } = makeKingdomChorusTransport({
      endpoint: 'kingdom:test',
      fetchSignets: async () => handles,
    });
    const call = () =>
      transport('chorus.advise', { projectId: grant.projectId, input: { moment: 'a' } }, 5_000);

    expect(await call()).toEqual({
      ok: false,
      refusal: 'chorus_unavailable',
      message: 'host_unavailable',
    });
    expect({ describes, executes }).toEqual({ describes: 1, executes: 1 });

    hostUnavailable = false;
    expect(await call()).toEqual({
      ok: true,
      result: { rosterRevision: 'rev-second-signet', contributions: [], elapsedMs: 5 },
    });
  });

  test('describes each Signet once across calls and callers until invalidated', async () => {
    const grant = chorusGrant();
    const signetId = Bun.randomUUIDv7();
    let describes = 0;
    const timeouts: (number | undefined)[] = [];
    const handle: SignetAccessHandle = {
      signetId,
      describe: async () => {
        describes += 1;
        await Bun.sleep(5);
        return descriptionOf(signetId, grant, ['chorus.advise']);
      },
      execute: async (_request, options) => {
        timeouts.push(options?.timeoutMs);
        return advised('rev-1');
      },
    };
    const { transport, invalidate } = makeKingdomChorusTransport({
      endpoint: 'kingdom:test',
      fetchSignets: async () => [handle],
    });
    const call = () =>
      transport('chorus.advise', { projectId: grant.projectId, input: { moment: 'a' } }, 12_000);

    await Promise.all([call(), call()]);
    await call();
    expect(describes).toBe(1);
    expect(timeouts).toEqual([12_000, 12_000, 12_000]);

    invalidate();
    await call();
    expect(describes).toBe(2);
  });

  test('a Chorus paused in Kingdom answers again once it is back on', async () => {
    const grant = chorusGrant();
    const signetId = Bun.randomUUIDv7();
    let isPaused = false;
    const handle: SignetAccessHandle = {
      signetId,
      describe: async () => descriptionOf(signetId, grant, isPaused ? [] : ['chorus.advise']),
      execute: async () => {
        if (isPaused) throw new SignetHttpError(403, 'Signet unavailable');
        return advised('rev-1');
      },
    };
    const { transport } = makeKingdomChorusTransport({
      endpoint: 'kingdom:test',
      fetchSignets: async () => [handle],
    });
    const call = () =>
      transport('chorus.advise', { projectId: grant.projectId, input: { moment: 'a' } }, 5_000);

    expect(await call()).toMatchObject({ ok: true });
    isPaused = true;
    expect(await call()).toMatchObject({ ok: false, failure: 'no_grant' });
    isPaused = false;
    expect(await call()).toMatchObject({ ok: true });
  });

  test('asks the Chorus it is given when a project has two', async () => {
    const shared = chorusGrant();
    const personal = { ...chorusGrant(), projectId: shared.projectId };
    const makeHandle = (grant: typeof shared): SignetAccessHandle => {
      const signetId = Bun.randomUUIDv7();
      return {
        signetId,
        describe: async () => descriptionOf(signetId, grant, ['chorus.advise']),
        execute: async (request) => advised(String(request.input.resourceId)),
      };
    };
    const handles = [makeHandle(shared), makeHandle(personal)];
    const asked = async (resourceId?: string) => {
      const { transport } = makeKingdomChorusTransport({
        endpoint: 'kingdom:test',
        resourceId,
        fetchSignets: async () => handles,
      });
      return transport(
        'chorus.advise',
        { projectId: shared.projectId, input: { moment: 'a' } },
        5_000,
      );
    };
    expect(await asked(personal.resourceId)).toMatchObject({
      result: { rosterRevision: personal.resourceId },
    });
    expect(await asked()).toMatchObject({ result: { rosterRevision: shared.resourceId } });
    expect(await asked(Bun.randomUUIDv7())).toMatchObject({
      ok: false,
      failure: 'no_grant',
    });
  });

  test('no Signet is no_token, and Signets that cannot be loaded are unreachable', async () => {
    const call = (fetchSignets: () => Promise<readonly SignetAccessHandle[]>) =>
      makeKingdomChorusTransport({ endpoint: 'kingdom:test', fetchSignets }).transport(
        'chorus.advise',
        { projectId: Bun.randomUUIDv7(), input: { moment: 'a' } },
        5_000,
      );
    expect(await call(async () => [])).toMatchObject({ ok: false, failure: 'no_token' });
    expect(
      await call(async () => {
        throw Error('keychain locked');
      }),
    ).toMatchObject({ ok: false, failure: 'unreachable' });
    expect(
      await call(() => {
        throw Error('keychain locked');
      }),
    ).toMatchObject({ ok: false, failure: 'unreachable' });
    expect(await call(() => Promise.reject('keychain locked'))).toEqual({
      ok: false,
      failure: 'unreachable',
      message: 'Could not load Kingdom Signets for kingdom:test: keychain locked',
    });
  });

  test('over HTTP with a real SignetClient and its DPoP proofs', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'integrations-chorus-client-'));
    const grant = chorusGrant();
    const signetId = Bun.randomUUIDv7();
    const accessToken = `kingdom_${'A'.repeat(43)}`;
    const keyFile = join(directory, 'installation-key.json');
    const credentialFile = join(directory, `signet-${signetId}.json`);
    const nonce = 'N'.repeat(43);
    let warming = false;
    let accessChanged = false;
    let restarting = false;

    const serve = (port: number): Bun.Server<undefined> =>
      Bun.serve({ hostname: '127.0.0.1', port, fetch: answer });
    const answer = async (request: Request) => {
      const { origin, pathname } = new URL(request.url);
      if (pathname === '/api/v1/access/nonce') return Response.json({ data: { nonce } });
      if (request.headers.get('authorization') !== `DPoP ${accessToken}`)
        return new Response('Unauthorized', { status: 401 });
      const proof = await verifySignetProof({
        proof: request.headers.get('dpop') ?? '',
        url: `${origin}${pathname}`,
        method: 'POST',
        now: new Date(),
        token: accessToken,
      });
      if (proof.nonce !== nonce) return new Response('Bad nonce', { status: 401 });
      if (pathname === '/api/v1/access/describe') {
        const { dropped: _dropped, ...described } = descriptionOf(signetId, grant, [
          'chorus.conventions',
        ]);
        return Response.json({ data: described });
      }
      if (pathname !== '/api/v1/access/execute') return new Response('Not found', { status: 404 });
      const body = (await request.json()) as {
        integrationId: string;
        input: { resourceId: string; domain: string };
      };
      expect(body.integrationId).toBe(grant.integrationId);
      expect(body.input.resourceId).toBe(grant.resourceId);
      if (restarting) {
        restarting = false;
        const port = Number(kingdom.port);
        void kingdom.stop(true).then(() => {
          kingdom = serve(port);
        });
        return new Promise<Response>(() => {});
      }
      if (accessChanged) {
        accessChanged = false;
        return Response.json(
          {
            message: 'access_changed; execution exec-2',
            details: [{ code: 'access_changed', message: 'Signet revision changed' }],
          },
          { status: 409 },
        );
      }
      if (warming)
        return Response.json(
          {
            message: 'chorus_warming; execution exec-1',
            details: [{ code: 'chorus_warming', message: 'Chorus host is warming' }],
          },
          { status: 503 },
        );
      return Response.json({
        data: {
          executionId: Bun.randomUUIDv7(),
          result: {
            domain: body.input.domain,
            found: true,
            title: 'Authentication',
            summary: 'Use requireAuth.',
            rosterRevision: 'rev-1',
          },
        },
      });
    };
    let kingdom = serve(0);

    try {
      const origin = `http://127.0.0.1:${kingdom.port}`;
      const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
      writeFileSync(keyFile, JSON.stringify(privateKey.export({ format: 'jwk' })), { mode: 0o600 });
      writeFileSync(
        credentialFile,
        JSON.stringify({
          url: origin,
          signetId,
          enrollmentId: Bun.randomUUIDv7(),
          keyFile,
          lifecycle: 'ongoing',
          taskId: null,
          accessToken,
          tokenType: 'DPoP',
          expiresAt: new Date(Date.now() + 300_000).toISOString(),
          renewalCredential: `signet_renew_${'R'.repeat(43)}`,
          renewalExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
          idleExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        }),
        { mode: 0o600 },
      );
      const endpoint = `kingdom:127.0.0.1:${kingdom.port}`;
      const { transport } = makeKingdomChorusTransport({
        endpoint,
        fetchSignets: async () => [new SignetClient(origin, credentialFile, signetId)],
      });
      const remote = createChorusRemote({ projectId: grant.projectId, endpoint, transport });

      expect(await remote.call('chorus.conventions', { domain: 'auth' })).toEqual({
        ok: true,
        result: {
          domain: 'auth',
          found: true,
          title: 'Authentication',
          summary: 'Use requireAuth.',
          rosterRevision: 'rev-1',
        },
      });
      warming = true;
      expect(await remote.call('chorus.conventions', { domain: 'auth' })).toEqual({
        ok: false,
        refusal: 'chorus_warming',
        message: 'Chorus host is warming',
      });

      warming = false;
      accessChanged = true;
      expect(await remote.call('chorus.conventions', { domain: 'auth' })).toMatchObject({
        ok: true,
        result: { rosterRevision: 'rev-1' },
      });
      expect(accessChanged).toBe(false);

      restarting = true;
      expect(await remote.call('chorus.conventions', { domain: 'auth' })).toMatchObject({
        ok: true,
        result: { rosterRevision: 'rev-1' },
      });
      expect(restarting).toBe(false);
    } finally {
      await kingdom.stop(true);
      rmSync(directory, { recursive: true, force: true });
    }
  }, 15_000);
});

describe('makeKingdomChorusTransport when Kingdom restarts', () => {
  const waits: number[] = [];
  const skipWaits = () =>
    spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms: number) => {
      waits.push(ms);
      queueMicrotask(run);
    }) as unknown as typeof setTimeout);
  let timer: ReturnType<typeof skipWaits> | undefined;

  afterEach(() => {
    timer?.mockRestore();
    waits.length = 0;
  });

  const platform = new SignetHttpError(502, 'Application failed to respond');

  const callThrough = async (
    failures: Error[],
    {
      deadlineMs,
      timeoutMs = 25_000,
      describeFailures = [],
      deadSignet,
    }: {
      deadlineMs?: number;
      timeoutMs?: number;
      describeFailures?: Error[];
      /** Held before the one that grants, and never answers. */
      deadSignet?: Error;
    } = {},
  ) => {
    timer = skipWaits();
    const grant = chorusGrant();
    const signetId = Bun.randomUUIDv7();
    const deadlines: unknown[] = [];
    const { transport } = makeKingdomChorusTransport({
      endpoint: 'kingdom:test',
      fetchSignets: async () => [
        ...(deadSignet
          ? [
              {
                signetId: Bun.randomUUIDv7(),
                describe: () => Promise.reject(deadSignet),
                execute: () => Promise.reject(deadSignet),
              },
            ]
          : []),
        {
          signetId,
          describe: async () => {
            const failure = describeFailures.shift();
            if (failure) throw failure;
            return descriptionOf(signetId, grant, ['chorus.advise']);
          },
          execute: async (request) => {
            deadlines.push(request.input.deadlineMs);
            const failure = failures.shift();
            if (failure) throw failure;
            return advised('rev-back');
          },
        },
      ],
    });
    const outcome = await transport(
      'chorus.advise',
      { projectId: grant.projectId, input: { moment: 'a', deadlineMs } },
      timeoutMs,
    );
    return { outcome, deadlines };
  };

  test.each([
    ['the platform answers for it', platform],
    ['the platform has nothing running yet', new SignetHttpError(503, 'Service Unavailable')],
    ['the connection drops', new TypeError('The socket connection was closed unexpectedly')],
  ])('asks once more when %s', async (_name, failure) => {
    const { outcome, deadlines } = await callThrough([failure]);
    expect(outcome).toMatchObject({ ok: true, result: { rosterRevision: 'rev-back' } });
    expect(deadlines).toEqual([undefined, undefined]);
    expect(waits).toEqual([3_000]);
  });

  test('asks once more when the grant could not be read', async () => {
    const { outcome, deadlines } = await callThrough([], { describeFailures: [platform] });
    expect(outcome).toMatchObject({ ok: true, result: { rosterRevision: 'rev-back' } });
    expect(deadlines).toHaveLength(1);
    expect(waits).toEqual([3_000]);
  });

  test('a dead Signet listed first does not hide that the granting one was lost', async () => {
    const { outcome } = await callThrough([], {
      describeFailures: [platform],
      deadSignet: Error('Signet enrollment idle timeout; enroll this device again'),
    });
    expect(outcome).toMatchObject({ ok: true, result: { rosterRevision: 'rev-back' } });
    expect(waits).toEqual([3_000]);
  });

  test('asks no third time, and says Kingdom did not answer', async () => {
    const { outcome, deadlines } = await callThrough([platform, platform]);
    expect(outcome).toEqual({
      ok: false,
      failure: 'unreachable',
      message: 'Kingdom at kingdom:test did not answer (502)',
    });
    expect(deadlines).toHaveLength(2);
  });

  test('the second ask keeps the call’s own deadline', async () => {
    const { outcome, deadlines } = await callThrough([platform], {
      deadlineMs: 20_000,
    });
    expect(outcome).toMatchObject({ ok: true });
    expect(deadlines[0]).toBe(20_000);
    expect(deadlines[1]).toBeWithin(16_000, 17_001);
  });

  test.each([
    ['its deadline', { deadlineMs: 3_500, timeoutMs: 8_500 }],
    ['its timeout', { timeoutMs: 3_500 }],
  ])('a call with no time left before %s is not asked again', async (_name, limits) => {
    const { outcome, deadlines } = await callThrough([platform], limits);
    expect(outcome).toMatchObject({ ok: false, failure: 'unreachable' });
    expect(deadlines).toHaveLength(1);
    expect(waits).toEqual([]);
  });

  test.each([
    ['chorus_warming', new SignetHttpError(503, 'chorus_warming', 'chorus_warming')],
    ['host_unavailable', new SignetHttpError(403, 'host_unavailable', 'host_unavailable')],
    ['host_offline', new SignetHttpError(503, 'host_offline', 'host_offline')],
    ['host_timeout', new SignetHttpError(504, 'host_timeout', 'host_timeout')],
    ['timeout', new DOMException('The operation timed out.', 'TimeoutError')],
    ['dead local Signet', Error('Signet enrollment idle timeout; enroll this device again')],
  ])('%s is not asked again', async (_name, failure) => {
    const { outcome, deadlines } = await callThrough([failure]);
    expect(outcome.ok).toBe(false);
    expect(deadlines).toHaveLength(1);
  });
});
