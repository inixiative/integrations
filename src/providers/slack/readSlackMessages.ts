import { z } from 'zod';
import { cursorPage } from '../../operations/cursorPage';
import { objectSchema } from '../../utils/objectSchema';
import { select } from '../../utils/select';
import { readSlackBody } from './readSlackBody';

/** Slack caps non-Marketplace `conversations.history` and `conversations.replies` at 15 messages. */
export const SLACK_MESSAGE_LIMIT = 15;

export const readSlackMessages = (body: unknown) => {
  const data = readSlackBody(body);
  const meta = objectSchema.safeParse(data.response_metadata);
  const rawCursor =
    meta.success && typeof meta.data.next_cursor === 'string' ? meta.data.next_cursor : null;
  return {
    messages: z
      .array(z.unknown())
      .parse(data.messages)
      .map((item) => select(item, ['ts', 'thread_ts', 'text', 'user', 'type'])),
    ...cursorPage(data.has_more === true, rawCursor),
  };
};
