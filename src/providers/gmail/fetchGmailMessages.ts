import type { ApiClient } from '@inixiative/api-client';
import { apiResponseLimit, readApiJson, sendApiRequest } from '@inixiative/api-client/http';
import { z } from 'zod';
import type { ProviderContext } from '../../contracts';
import { buildGmailMessageRequest } from './buildGmailMessageRequest';

const gmailConcurrency = 10;
const listSchema = z.object({
  messages: z.array(z.object({ id: z.string() })).default([]),
  nextPageToken: z.string().optional(),
});
const messageSchema = z.object({
  id: z.string(),
  threadId: z.string(),
  snippet: z.string().default(''),
  payload: z
    .object({ headers: z.array(z.object({ name: z.string(), value: z.string() })).default([]) })
    .default({ headers: [] }),
});

const projectMessage = (value: unknown) => {
  const message = messageSchema.parse(value);
  const header = (name: string) =>
    message.payload.headers.find((item) => item.name.toLowerCase() === name.toLowerCase())?.value ??
    null;
  return {
    id: message.id,
    threadId: message.threadId,
    from: header('From'),
    to: header('To'),
    subject: header('Subject'),
    date: header('Date'),
    snippet: message.snippet,
  };
};

export const fetchGmailMessages = async (
  client: Pick<ApiClient, 'send' | 'logger'>,
  { listRequest, context }: { listRequest: Request; context: ProviderContext },
) => {
  const budget = { remainingBytes: apiResponseLimit };
  const list = listSchema.parse(
    await readApiJson(await sendApiRequest(client, listRequest), budget),
  );
  const ids = list.messages.slice(0, context.limit).map((item) => item.id);
  const batch = new AbortController();
  const signal = AbortSignal.any([listRequest.signal, batch.signal]);
  const fetchGmailMessage = async (id: string) => {
    const response = await sendApiRequest(
      client,
      buildGmailMessageRequest(listRequest, id, signal),
      // why: a message deleted between the list and the fetch is skipped, not a failure.
      { readableStatuses: [404] },
    );
    if (response.status === 404) {
      await response.body?.cancel();
      return [];
    }
    return [projectMessage(await readApiJson(response, budget))];
  };
  const messages: ReturnType<typeof projectMessage>[] = [];
  for (let start = 0; start < ids.length; start += gmailConcurrency)
    messages.push(
      ...(
        await Promise.all(ids.slice(start, start + gmailConcurrency).map(fetchGmailMessage)).catch(
          (error: unknown) => {
            batch.abort();
            throw error;
          },
        )
      ).flat(),
    );
  return { messages, hasMore: Boolean(list.nextPageToken) || list.messages.length > ids.length };
};
