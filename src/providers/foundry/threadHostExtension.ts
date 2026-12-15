import type {
  BoundRelayedOperations,
  InstallationSocketExtension,
  InstallationSocketExtensionContext,
  OperationRequestFrame,
  RelayedOperationHandlers,
  RelayedOperationOutcome,
} from '@inixiative/signet';
import { makeRelayedOperations, relayedOperationRefusal } from '@inixiative/signet';
import {
  type ConversationPermission,
  type ThreadAppendFrame,
  type ThreadEntry,
  type ThreadOperationContext,
  threadAppendFrameSchema,
  threadLeaseFrameSchema,
  threadRelayedOperations,
  threadSubscriptionLeaseMs,
  threadUnsubscribeFrameSchema,
} from './contracts';

/** A member's live view this host is pushing, from the moment its snapshot was taken. */
export type ThreadSubscription = {
  subscriptionId: string;
  signetId: string;
  threadId: string;
  acceptedRevision: number;
  member: ThreadOperationContext['member'];
  permissions: ConversationPermission[];
};

/** `overflow`: too many entries arrived while the snapshot was taken; the subscribe is refused and retried. */
export type ThreadSubscriptionEnd = 'unsubscribed' | 'lease' | 'disconnected' | 'overflow';

type HeldSubscription = ThreadSubscription & {
  leaseUntil: number;
  sentSeq: number | null;
  seq: number;
  held: ThreadEntry[];
};

const maxHeldEntries = 1_000;

export type ThreadHostExtensionOptions = {
  handlers: RelayedOperationHandlers<typeof threadRelayedOperations>;
  onSubscriptionEnded?: (subscription: ThreadSubscription, reason: ThreadSubscriptionEnd) => void;
  leaseMs?: number;
};

/**
 * Host-side Foundry conversation extension for `InstallationSocket`: serves relayed thread
 * operations (including `thread.subscribe` with pre-snapshot append buffering), tracks live
 * `thread.lease` / `thread.unsubscribe` subscriptions, and pushes `thread.append` frames.
 */
export class ThreadHostExtension implements InstallationSocketExtension {
  private readonly subscriptions = new Map<string, HeldSubscription>();
  private leaseTimer: ReturnType<typeof setInterval> | null = null;
  private context: InstallationSocketExtensionContext | null = null;
  readonly operations: BoundRelayedOperations;

  constructor(private readonly options: ThreadHostExtensionOptions) {
    const { 'thread.subscribe': subscribeHandler, ...otherHandlers } = options.handlers;
    const base = makeRelayedOperations(threadRelayedOperations, otherHandlers);
    const subscribeBound = base['thread.subscribe'];
    if (!subscribeBound) throw Error('thread.subscribe missing from threadRelayedOperations');
    this.operations = {
      ...base,
      'thread.subscribe': {
        ...subscribeBound,
        ...(subscribeHandler
          ? {
              handle: async (rawFrame, respond) => {
                const frame = rawFrame as OperationRequestFrame<
                  'thread.subscribe',
                  (typeof threadRelayedOperations)['thread.subscribe']
                >;
                const now = this.context?.now() ?? Date.now();
                const subscription: HeldSubscription = {
                  subscriptionId: frame.requestId,
                  signetId: frame.signetId,
                  threadId: frame.threadId,
                  acceptedRevision: frame.acceptedRevision,
                  member: frame.member,
                  permissions: frame.permissions,
                  leaseUntil: now + this.leaseMs(),
                  sentSeq: null,
                  seq: 0,
                  held: [],
                };
                this.subscriptions.set(subscription.subscriptionId, subscription);
                let outcome: RelayedOperationOutcome<
                  (typeof threadRelayedOperations)['thread.subscribe']
                >;
                try {
                  outcome = await subscribeHandler(frame);
                } catch (error) {
                  this.context?.onError(error);
                  outcome = relayedOperationRefusal('failed');
                }
                if (this.subscriptions.get(subscription.subscriptionId) !== subscription) {
                  respond(
                    relayedOperationRefusal(
                      'failed',
                      'The subscription ended while its view was taken',
                    ),
                  );
                  return;
                }
                const answered = respond(outcome);
                if (!answered || !outcome.ok) {
                  this.subscriptions.delete(subscription.subscriptionId);
                  return;
                }
                subscription.sentSeq = outcome.result.journalSeq;
                const held = subscription.held.sort((a, b) => a.journalSeq - b.journalSeq);
                subscription.held = [];
                for (const entry of held) this.appendThread(subscription.subscriptionId, entry);
              },
            }
          : {}),
      },
    };
  }

  onAuthenticated(context: InstallationSocketExtensionContext) {
    this.context = context;
    if (this.leaseTimer) clearInterval(this.leaseTimer);
    this.leaseTimer = setInterval(() => this.expireLeases(), Math.min(this.leaseMs() / 3, 5_000));
  }

  onFrame(frame: Record<string, unknown>, context: InstallationSocketExtensionContext): boolean {
    this.context = context;
    switch (frame.type) {
      case 'thread.unsubscribe': {
        const { subscriptionId } = threadUnsubscribeFrameSchema.parse(frame);
        this.endSubscription(subscriptionId, 'unsubscribed');
        return true;
      }
      case 'thread.lease': {
        const { subscriptionIds } = threadLeaseFrameSchema.parse(frame);
        const leaseUntil = context.now() + this.leaseMs();
        for (const id of subscriptionIds) {
          const subscription = this.subscriptions.get(id);
          if (subscription) subscription.leaseUntil = leaseUntil;
        }
        return true;
      }
      default:
        return false;
    }
  }

  onDisconnected() {
    if (this.leaseTimer) clearInterval(this.leaseTimer);
    this.leaseTimer = null;
    this.endSubscriptions('disconnected');
  }

  /** The members' views this host is pushing now. */
  threadSubscriptions(): ThreadSubscription[] {
    return [...this.subscriptions.values()].map(
      ({ leaseUntil: _lease, sentSeq: _sent, seq: _seq, held: _held, ...subscription }) =>
        subscription,
    );
  }

  /**
   * Push one journal entry to one subscription, already filtered to that member's view. Entries at
   * or below what was covered are skipped; while the snapshot is being taken they are held.
   */
  appendThread(subscriptionId: string, entry: ThreadEntry) {
    const subscription = this.subscriptions.get(subscriptionId);
    if (!subscription) return false;
    if (subscription.sentSeq === null) {
      if (subscription.held.length >= maxHeldEntries) {
        this.endSubscription(subscriptionId, 'overflow');
        return false;
      }
      subscription.held.push(entry);
      return true;
    }
    if (entry.journalSeq <= subscription.sentSeq) return true;
    subscription.sentSeq = entry.journalSeq;
    subscription.seq += 1;
    const frame = threadAppendFrameSchema.safeParse({
      action: 'thread.append',
      subscriptionId,
      signetId: subscription.signetId,
      threadId: subscription.threadId,
      seq: subscription.seq,
      journalSeq: entry.journalSeq,
      entry,
    } satisfies ThreadAppendFrame);
    if (!frame.success) {
      this.context?.onError(frame.error);
      return true;
    }
    this.context?.send(frame.data);
    return true;
  }

  private leaseMs() {
    return this.options.leaseMs ?? threadSubscriptionLeaseMs;
  }

  private expireLeases() {
    const now = this.context?.now() ?? Date.now();
    for (const subscription of [...this.subscriptions.values()])
      if (subscription.leaseUntil <= now)
        this.endSubscription(subscription.subscriptionId, 'lease');
  }

  private endSubscription(subscriptionId: string, reason: ThreadSubscriptionEnd) {
    const subscription = this.subscriptions.get(subscriptionId);
    if (!subscription) return;
    this.subscriptions.delete(subscriptionId);
    const { leaseUntil: _lease, sentSeq: _sent, seq: _seq, held: _held, ...ended } = subscription;
    this.options.onSubscriptionEnded?.(ended, reason);
  }

  private endSubscriptions(reason: ThreadSubscriptionEnd) {
    for (const id of [...this.subscriptions.keys()]) this.endSubscription(id, reason);
  }
}
