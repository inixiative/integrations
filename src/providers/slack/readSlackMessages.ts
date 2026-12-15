import { z } from 'zod';
import { select } from '../../utils/select';
import { readSlackBody } from './readSlackBody';

/** Slack caps non-Marketplace `conversations.history` and `conversations.replies` at 15 messages. */
export const SLACK_MESSAGE_LIMIT = 15;

export const readSlackMessages = (body: unknown) => {
  const data = readSlackBody(body);
  return {
    messages: z
      .array(z.unknown())
      .parse(data.messages)
      .map((item) => select(item, ['ts', 'thread_ts', 'text', 'user', 'type'])),
    hasMore: data.has_more === true,
  };
};
