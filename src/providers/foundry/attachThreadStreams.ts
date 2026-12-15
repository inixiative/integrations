import type {
  DataStreamCloseReason,
  DataStreamFamily,
  DataStreams,
  InstallationSocket,
  SignetSocket,
} from '@inixiative/signet';
import { z } from 'zod';
import {
  accessThreadAppendType,
  accessThreadStreamName,
  parseAccessThreadStreamName,
  parseThreadView,
  type ThreadEntry,
  type ThreadViewResult,
  threadEntrySchema,
} from './contracts';

export type ThreadStreamKey = { signetId: string; threadId: string };

/** What a member does with its live views. `reason` is null when Kingdom gave none. */
export type ThreadStreamHandlers = {
  /** A fresh view: on open, and again after every resync. Replace what was held for the thread. */
  onSnapshot: (stream: ThreadStreamKey, view: ThreadViewResult) => void | Promise<void>;
  onEntry: (stream: ThreadStreamKey, entry: ThreadEntry) => void | Promise<void>;
  /** Kingdom ended the stream for good, or refused to open it (`rejected`); it is not reopened. */
  onClosed?: (stream: ThreadStreamKey, reason: DataStreamCloseReason) => void;
  /** A frame that didn't parse, or entries dropped from one (the rest are kept). */
  onError?: (error: unknown) => void;
};

const threadStreamFamily: DataStreamFamily<ThreadStreamKey, ThreadViewResult, ThreadEntry> = {
  name: accessThreadStreamName,
  owns: (stream) => parseAccessThreadStreamName(stream) !== null,
  snapshot: (payload) => {
    const view = parseThreadView(z.object({ data: z.unknown() }).safeParse(payload).data?.data);
    if (!view) return null;
    const { dropped, ...snapshot } = view;
    return { snapshot, ...(dropped ? { problem: `dropped ${dropped} entries` } : {}) };
  },
  append: (type, payload) => {
    const entry = threadEntrySchema.safeParse(payload);
    return type === accessThreadAppendType && entry.success ? entry.data : null;
  },
  gap: 'resync',
};

/** Attach `accessThread` streams to a `SignetSocket` or `InstallationSocket`. */
export const attachThreadStreams = (
  socket: Pick<SignetSocket | InstallationSocket, 'attachDataStreams'>,
  handlers: ThreadStreamHandlers,
): DataStreams<ThreadStreamKey, ThreadViewResult, ThreadEntry> =>
  socket.attachDataStreams(threadStreamFamily, {
    onSnapshot: handlers.onSnapshot,
    onAppend: handlers.onEntry,
    ...(handlers.onClosed ? { onClosed: handlers.onClosed } : {}),
    ...(handlers.onError ? { onError: handlers.onError } : {}),
  });
