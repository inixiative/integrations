import { afterAll, afterEach, beforeAll, expect, test } from 'bun:test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  generateSignetKey,
  InstallationSocket,
  makeRelayedOperations,
  type RelayedOperationHandlers,
  relayedOperationRefusal,
  relayedOperationResult,
  writePrivateJson,
} from '@inixiative/signet';
import type { ServerWebSocket } from 'bun';
import {
  chorusDomainIdSchema,
  chorusInputSchemas,
  chorusMaxDeadlineMs,
  chorusOperationNames,
  chorusOperationSchema,
  chorusRelayedOperations,
  chorusResourceKind,
  chorusThreadKnowledgeSchema,
  relayedOperationResponseFrameSchema,
  relayedOperationSchema,
  relayedOperations,
} from '../src/contracts';
import { declaredOperationInputSchemas } from '../src/operations/declaredOperationInputSchemas';

const uuid = () => Bun.randomUUIDv7();
const P1 = uuid();
const received: Record<string, unknown>[] = [];
let kingdom: ServerWebSocket<unknown> | null = null;
let server: ReturnType<typeof Bun.serve>;
let url: string;
let keyFile: string;
let socket: InstallationSocket | null = null;

const waitFor = async (predicate: () => boolean, timeoutMs = 3000) => {
  for (const start = Date.now(); !predicate(); await Bun.sleep(5))
    if (Date.now() - start > timeoutMs) throw Error('waitFor timed out');
};
const sendHost = (frame: Record<string, unknown>) => kingdom?.send(JSON.stringify(frame));
const responseTo = async (requestId: string) => {
  await waitFor(() => received.some((frame) => frame.requestId === requestId));
  const found = received.find((frame) => frame.requestId === requestId);
  if (!found) throw Error(`No response for ${requestId}`);
  return found;
};
const chorusRelayed = (overrides: Record<string, unknown> = {}) => ({
  requestId: uuid(),
  signetId: uuid(),
  acceptedRevision: 1,
  projectId: P1,
  ...overrides,
});

beforeAll(async () => {
  keyFile = join(await mkdtemp(join(tmpdir(), 'signet-chorus-')), 'key.json');
  await writePrivateJson(keyFile, generateSignetKey());
  server = Bun.serve({
    port: 0,
    fetch(req, srv) {
      if (req.headers.get('upgrade') === 'websocket')
        return srv.upgrade(req, { data: null }) ? undefined : new Response(null, { status: 426 });
      const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
      return Response.json({ data: { nonce } });
    },
    websocket: {
      open(ws) {
        kingdom = ws;
        ws.send(JSON.stringify({ type: 'connected', connectionId: uuid() }));
      },
      message(ws, raw) {
        const frame = JSON.parse(String(raw)) as Record<string, unknown>;
        if (frame.action === 'authenticateInstallation') {
          ws.send(JSON.stringify({ type: 'installation', installationId: uuid() }));
          return;
        }
        if (frame.action !== 'ping') received.push(frame);
      },
      close(ws) {
        if (kingdom === ws) kingdom = null;
      },
    },
  });
  url = `http://localhost:${server.port}`;
});

afterEach(() => {
  socket?.close();
  socket = null;
  received.length = 0;
});
afterAll(() => server.stop(true));

const connect = async (handlers: RelayedOperationHandlers<typeof chorusRelayedOperations>) => {
  socket = new InstallationSocket({
    url,
    keyFile,
    operations: makeRelayedOperations(chorusRelayedOperations, handlers),
    onSnapshot: () => {},
  });
  socket.start();
  await waitFor(() => socket?.connected === true && kingdom !== null);
  return socket;
};

test('every chorus operation is declared, relayed, named, and bounded by a timeout', () => {
  expect(chorusResourceKind).toBe('chorus');
  for (const op of chorusOperationSchema.options) {
    expect(declaredOperationInputSchemas[op]).toBe(chorusInputSchemas[op]);
    expect(relayedOperationSchema.options).toContain(op);
    expect(chorusOperationNames[op].length).toBeGreaterThan(0);
    expect(relayedOperations[op].timeoutMs).toBeGreaterThanOrEqual(15_000);
  }
});

test('chorus input schemas validate advise and projectActivity payloads', () => {
  const pickedAdvise = chorusInputSchemas['chorus.advise'].safeParse({
    moment: 'Add a distributed lock around token refresh',
    sourceThreadId: 'thread_0199f0aa-0000-7000-8000-000000000001',
    domains: ['concurrency', 'auth'],
    deadlineMs: 45_000,
  });
  expect(pickedAdvise.success).toBe(true);
  if (pickedAdvise.success) {
    expect(pickedAdvise.data.moment).toBe('Add a distributed lock around token refresh');
    expect(pickedAdvise.data.domains).toEqual(['concurrency', 'auth']);
  }

  const pickedActivity = chorusInputSchemas['chorus.projectActivity'].safeParse({
    activity: 'start',
  });
  expect(pickedActivity.success).toBe(true);
  if (pickedActivity.success) expect(pickedActivity.data.activity).toBe('start');
});

test('chorus.checkIn takes a running turn: its moment, the asks before it and its tool activity', () => {
  const picked = chorusInputSchemas['chorus.checkIn'].safeParse({
    moment: 'Writing a retry helper for the refresh call',
    earlier: { messages: ['Add a distributed lock around token refresh'], dropped: 0 },
    observations: [{ callIndex: 0, tool: 'Write', filePath: 'src/retry.ts', summary: 'new file' }],
  });
  expect(picked.success).toBe(true);
  if (picked.success) {
    expect(picked.data.earlier?.messages).toEqual(['Add a distributed lock around token refresh']);
    expect(picked.data.observations).toHaveLength(1);
  }

  const momentOnly = chorusInputSchemas['chorus.checkIn'].safeParse({
    moment: 'About to add a queue',
  });
  expect(momentOnly.success).toBe(true);

  const noMoment = chorusInputSchemas['chorus.checkIn'].safeParse({ observations: [] });
  expect(noMoment.success).toBe(false);
  expect(relayedOperations['chorus.checkIn'].timeoutMs).toBe(180_000);
});

test('chorus schemas bound domain ids, threadKnowledge size, deadlines, and outcomes', () => {
  expect(chorusDomainIdSchema.safeParse('concurrency').success).toBe(true);
  expect(chorusDomainIdSchema.safeParse('../etc').success).toBe(false);
  expect(chorusDomainIdSchema.safeParse('.hidden').success).toBe(false);
  expect(chorusDomainIdSchema.safeParse('a..b').success).toBe(false);
  const canWait = (deadlineMs: number) =>
    chorusInputSchemas['chorus.advise'].safeParse({ moment: 'x', deadlineMs }).success;
  expect(canWait(999)).toBe(false);
  // The host answers within its own limit, so a longer wait than it knows is not a refusal.
  expect(canWait(chorusMaxDeadlineMs * 10)).toBe(true);

  const exactMaxDomains: Record<string, string> = {};
  for (let i = 0; i < 200; i++) exactMaxDomains[`domain-${i}`] = 'note';
  expect(chorusThreadKnowledgeSchema.safeParse(exactMaxDomains).success).toBe(true);

  const tooManyDomains: Record<string, string> = { ...exactMaxDomains, 'domain-200': 'note' };
  expect(chorusThreadKnowledgeSchema.safeParse(tooManyDomains).success).toBe(false);

  const responseSchema = relayedOperationResponseFrameSchema('chorus.advise');
  const validFrame = {
    action: 'operation.response',
    requestId: uuid(),
    outcome: {
      ok: true,
      result: {
        rosterRevision: 'rev-1',
        elapsedMs: 10,
        contributions: [
          {
            callId: uuid(),
            domain: 'concurrency',
            outcome: 'no-comment',
            snippets: [],
            layers: [],
            confidence: 0,
          },
        ],
      },
    },
  };
  expect(responseSchema.safeParse(validFrame).success).toBe(true);

  const badOutcome = responseSchema.safeParse({
    ...validFrame,
    outcome: {
      ok: true,
      result: {
        ...validFrame.outcome.result,
        contributions: [{ ...validFrame.outcome.result.contributions[0], outcome: 'typo-outcome' }],
      },
    },
  });
  expect(badOutcome.success).toBe(false);
});

test('chorus.advise and chorus.projectActivity round-trip over InstallationSocket', async () => {
  const seenProjects: string[] = [];
  await connect({
    'chorus.advise': (frame) => {
      seenProjects.push(frame.projectId);
      return relayedOperationResult({
        rosterRevision: 'rev-1',
        elapsedMs: 42,
        contributions: [
          {
            callId: uuid(),
            domain: 'concurrency',
            outcome: 'spoke',
            snippets: ['Look over here: makeLock in packages/db/src/lock/'],
            layers: ['region:concurrency'],
            confidence: 0.92,
          },
        ],
      });
    },
    'chorus.projectActivity': (frame) => {
      if (frame.input.activity === 'stop') return relayedOperationRefusal('chorus_warming');
      return relayedOperationResult({
        projectId: frame.projectId,
        status: 'serving',
        expectedWardens: 32,
        heldWardens: 32,
        wardensDown: [],
        rosterRevision: 'rev-1',
      });
    },
  });

  const adviseFrame = chorusRelayed();
  sendHost({
    type: 'operation.request',
    ...adviseFrame,
    operation: 'chorus.advise',
    input: { moment: 'Need a mutex for refresh' },
  });
  const adviseResponse = relayedOperationResponseFrameSchema('chorus.advise').parse(
    await responseTo(adviseFrame.requestId),
  );
  expect(adviseResponse.outcome.ok).toBe(true);
  if (adviseResponse.outcome.ok) {
    expect(adviseResponse.outcome.result.contributions).toHaveLength(1);
    expect(adviseResponse.outcome.result.contributions[0]?.domain).toBe('concurrency');
  }
  expect(seenProjects).toEqual([P1]);

  const statusFrame = chorusRelayed();
  sendHost({
    type: 'operation.request',
    ...statusFrame,
    operation: 'chorus.projectActivity',
    input: { activity: 'status' },
  });
  const statusResponse = relayedOperationResponseFrameSchema('chorus.projectActivity').parse(
    await responseTo(statusFrame.requestId),
  );
  expect(statusResponse.outcome).toEqual({
    ok: true,
    result: {
      projectId: P1,
      status: 'serving',
      expectedWardens: 32,
      heldWardens: 32,
      wardensDown: [],
      rosterRevision: 'rev-1',
    },
  });

  const warmingFrame = chorusRelayed();
  sendHost({
    type: 'operation.request',
    ...warmingFrame,
    operation: 'chorus.projectActivity',
    input: { activity: 'stop' },
  });
  const warmingResponse = relayedOperationResponseFrameSchema('chorus.projectActivity').parse(
    await responseTo(warmingFrame.requestId),
  );
  expect(warmingResponse.outcome).toEqual({ ok: false, refusal: 'chorus_warming' });
});

test('chorus.checkIn round-trips over InstallationSocket with the advice result', async () => {
  const seen: { moment: string; calls: number }[] = [];
  await connect({
    'chorus.checkIn': (frame) => {
      seen.push({ moment: frame.input.moment, calls: frame.input.observations?.length ?? 0 });
      return relayedOperationResult({
        rosterRevision: 'rev-1',
        elapsedMs: 31,
        contributions: [
          {
            callId: uuid(),
            domain: 'http',
            outcome: 'spoke',
            snippets: ['Look over here: withRetry in packages/http/src/retry/'],
            layers: ['region:http'],
            confidence: 0.88,
          },
        ],
      });
    },
  });

  const frame = chorusRelayed();
  sendHost({
    type: 'operation.request',
    ...frame,
    operation: 'chorus.checkIn',
    input: {
      moment: 'Writing a retry helper for the refresh call',
      observations: [
        { callIndex: 0, tool: 'Write', filePath: 'src/retry.ts', summary: 'new file' },
      ],
    },
  });
  const response = relayedOperationResponseFrameSchema('chorus.checkIn').parse(
    await responseTo(frame.requestId),
  );
  expect(response.outcome.ok).toBe(true);
  if (response.outcome.ok)
    expect(response.outcome.result.contributions[0]?.snippets[0]).toContain('withRetry');
  expect(seen).toEqual([{ moment: 'Writing a retry helper for the refresh call', calls: 1 }]);

  const unreadable = chorusRelayed();
  sendHost({
    type: 'operation.request',
    ...unreadable,
    operation: 'chorus.checkIn',
    input: { moment: 'x', workSummary: 'not a check-in field' },
  });
  expect((await responseTo(unreadable.requestId)).outcome).toMatchObject({
    ok: false,
    refusal: 'invalid_request',
  });
});

test('guard screens keep pending domains separate from checked and skipped ones', () => {
  const schema = relayedOperationResponseFrameSchema('chorus.guard');
  const result = {
    rosterRevision: 'r1',
    checkedDomains: ['email'],
    pendingDomains: ['concurrency'],
    skippedDomains: ['audit'],
    findings: [],
    elapsedMs: 1,
  };
  const response = (pendingDomains: string[]) => ({
    action: 'operation.response',
    requestId: uuid(),
    outcome: relayedOperationResult({ ...result, pendingDomains }),
  });
  expect(schema.parse(response(result.pendingDomains)).outcome).toMatchObject({ result });
  for (const overlap of ['email', 'audit'])
    expect(schema.safeParse(response([overlap])).success).toBe(false);
});
