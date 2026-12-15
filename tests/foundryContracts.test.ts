import { describe, expect, test } from 'bun:test';
import {
  narrowsOperations,
  operationResponseEnvelopeSchema,
  relayedOperationCommonRefusals,
  relayedOperationRefusal,
  resolveOperationPicks,
} from '@inixiative/signet/contracts';
import {
  accessThreadStreamName,
  conversationActLevel,
  conversationPermissionSchema,
  parseAccessThreadStreamName,
  relayedOperationRequestFrameSchema,
  relayedOperationResponseFrameSchema,
  relayedOperationSchema,
  relayedOperations,
  threadEntrySchema,
  threadFloorActionSchema,
  threadHostFrameSchema,
  threadIdSchema,
  threadInputSchemas,
  threadOperationSchema,
  threadRow,
} from '../src/contracts';
import { declaredOperationInputSchemas } from '../src/operations/declaredOperationInputSchemas';

const T1 = 'thread_0199f0aa-0000-7000-8000-000000000001';
const uuid = () => Bun.randomUUIDv7();

describe('conversation permissions and entries', () => {
  test('take is a floor action, and member.take is the permission a host admits it by', () => {
    expect(conversationPermissionSchema.safeParse('member.take').success).toBe(true);
    expect(threadFloorActionSchema.safeParse({ action: 'take' }).success).toBe(true);
  });

  test('permissions are picked and narrowed like operations, and act level is the highest held', () => {
    const held = (...permissions: string[]) =>
      conversationPermissionSchema.array().parse(permissions);
    const leaves = [...threadOperationSchema.options, ...conversationPermissionSchema.options];
    const asked = resolveOperationPicks(leaves, { picks: ['thread.read', 'thread.prompt'] });
    const wider = resolveOperationPicks(leaves, {
      picks: ['thread.read', 'thread.prompt', 'member.take'],
    });
    expect(narrowsOperations(asked, wider)).toBe(true);
    expect(narrowsOperations(wider, asked)).toBe(false);
    expect(resolveOperationPicks(leaves, { picks: ['agent.*'] })).toEqual({
      full: false,
      operations: ['agent.instruct', 'agent.read', 'agent.act'],
    });
    expect(conversationActLevel(held())).toBe('ask');
    expect(conversationActLevel(held('agent.read'))).toBe('read');
    expect(conversationActLevel(held('agent.act'))).toBe('full');
    expect(conversationActLevel(held('agent.read', 'agent.act'))).toBe('full');
    expect(threadRow('thread_1')).toEqual({ id: 'thread_1' });
    expect(() => threadRow('a:b')).toThrow();
  });

  test('an entry may be an aside to one person, or a send carrying a commission', () => {
    const at = new Date().toISOString();
    const member = { kind: 'signet' as const, id: uuid() };
    expect(
      threadEntrySchema.safeParse({
        journalSeq: 3,
        at,
        kind: 'aside',
        member,
        to: { kind: 'owner', id: 'owner' },
        text: 'between us',
      }).success,
    ).toBe(true);
    expect(
      threadEntrySchema.safeParse({
        journalSeq: 4,
        at,
        kind: 'send',
        member,
        commission: { report: 'notify', expiresAt: at },
        text: 'look into the retry path and report back',
      }).success,
    ).toBe(true);
    expect(
      threadEntrySchema.safeParse({
        journalSeq: 5,
        at,
        kind: 'send',
        member,
        commission: { report: 'shout', expiresAt: at },
        text: 'x',
      }).success,
    ).toBe(false);
  });

  test('thread ids are Foundry ids with no colon or slash', () => {
    expect(threadIdSchema.safeParse(T1).success).toBe(true);
    for (const bad of ['thread:aux', 'a/b', ''])
      expect(threadIdSchema.safeParse(bad).success).toBe(false);
  });
});

describe('thread relayed operations', () => {
  test('thread inputs validate strictly per operation', () => {
    const postId = uuid();
    expect(threadInputSchemas['thread.prompt'].parse({ postId, text: 'Watching for X' })).toEqual({
      postId,
      text: 'Watching for X',
    });
    expect(
      threadInputSchemas['thread.prompt'].safeParse({ postId, text: 'x'.repeat(16_001) }).success,
    ).toBe(false);
    expect(threadInputSchemas['thread.read'].safeParse({ threadId: T1 }).success).toBe(false);
    expect(threadInputSchemas['thread.floor'].parse({ floor: { action: 'request' } })).toEqual({
      floor: { action: 'request' },
    });
    expect(Object.keys(threadInputSchemas['thread.prompt'].shape)).toEqual([
      'postId',
      'text',
      'inReplyTo',
      'aside',
    ]);
    expect(Object.keys(threadInputSchemas['thread.read'].shape)).toEqual(['afterSeq']);
  });

  test('a request frame is typed by its operation, flat, with its context fields', () => {
    const base = {
      type: 'operation.request',
      requestId: uuid(),
      signetId: uuid(),
      acceptedRevision: 2,
      member: { signetId: uuid(), displayName: 'JobCo' },
      threadId: T1,
      permissions: ['member.wake'],
    };
    const prompt = relayedOperationRequestFrameSchema('thread.prompt').parse({
      ...base,
      operation: 'thread.prompt',
      input: { postId: uuid(), text: 'hi' },
    });
    expect(prompt.input.text).toBe('hi');
    expect(prompt.permissions).toEqual(['member.wake']);
    expect(
      relayedOperationRequestFrameSchema('thread.prompt').safeParse({
        ...prompt,
        permissions: ['thread.read'],
      }).success,
    ).toBe(false);
    expect(
      relayedOperationRequestFrameSchema('thread.read').safeParse({
        ...base,
        operation: 'thread.read',
        input: { postId: uuid(), text: 'hi' },
      }).success,
    ).toBe(false);
    expect(
      relayedOperationRequestFrameSchema('thread.subscribe').safeParse({
        ...base,
        operation: 'thread.subscribe',
        input: {},
      }).success,
    ).toBe(true);
    for (const frame of [
      { type: 'thread.unsubscribe', subscriptionId: uuid() },
      { type: 'thread.lease', subscriptionIds: [uuid()] },
    ])
      expect(threadHostFrameSchema.safeParse(frame).success).toBe(true);
  });

  test('a response is read by what was asked', () => {
    const requestId = uuid();
    const accepted = {
      action: 'operation.response',
      requestId,
      outcome: { ok: true, result: { accepted: true, journalSeq: 4, duplicate: false } },
    };
    expect(operationResponseEnvelopeSchema.safeParse(accepted).success).toBe(true);
    expect(relayedOperationResponseFrameSchema('thread.prompt').safeParse(accepted).success).toBe(
      true,
    );
    expect(relayedOperationResponseFrameSchema('thread.read').safeParse(accepted).success).toBe(
      false,
    );
    const refused = {
      action: 'operation.response',
      requestId,
      outcome: { ok: false, refusal: 'floor_denied' },
    };
    expect(relayedOperationResponseFrameSchema('thread.read').safeParse(refused).success).toBe(
      true,
    );
    expect(
      relayedOperationResponseFrameSchema('thread.read').safeParse({
        ...refused,
        outcome: { ok: false, refusal: 'nope' },
      }).success,
    ).toBe(false);
    expect(
      operationResponseEnvelopeSchema.safeParse({
        ...refused,
        outcome: relayedOperationRefusal('nope', 'x'.repeat(600)),
      }).success,
    ).toBe(true);
  });

  test('every relayed operation has a whole contract', () => {
    const threadRelayed = [
      'thread.read',
      'thread.prompt',
      'thread.floor',
      'prompt.resolve',
      'thread.subscribe',
    ] as const;
    for (const op of threadRelayed) expect(relayedOperationSchema.options).toContain(op);
    for (const operation of relayedOperationSchema.options) {
      const definition = relayedOperations[operation];
      expect(declaredOperationInputSchemas[operation]).toBe(definition.input);
      for (const common of relayedOperationCommonRefusals)
        expect(definition.refusals.options).toContain(common);
      for (const denied of definition.deniedRefusals) {
        expect(definition.refusals.options).toContain(denied);
        expect(relayedOperationCommonRefusals as readonly string[]).not.toContain(denied);
      }
      expect(definition.timeoutMs).toBeGreaterThanOrEqual(15_000);
    }
    for (const op of threadRelayed) expect(relayedOperations[op].timeoutMs).toBe(15_000);
  });
});

describe('the accessThread stream name', () => {
  test('is the snapshot route’s channel key, and inverts', () => {
    const signetId = uuid();
    const name = accessThreadStreamName({ signetId, threadId: T1 });
    expect(name).toBe(`accessThread:signetId:${signetId}:threadId:${T1}`);
    expect(parseAccessThreadStreamName(name)).toEqual({ signetId, threadId: T1 });
    expect(parseAccessThreadStreamName(`${name}:extra:1`)).toBeNull();
    expect(parseAccessThreadStreamName(`organizationReadManyContacts:id:${signetId}`)).toBeNull();
    expect(() => accessThreadStreamName({ signetId, threadId: 'a:b' })).toThrow();
  });
});
