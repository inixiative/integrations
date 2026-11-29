import { z } from 'zod';

const messageSchema = z.object({
  id: z.string(),
  threadId: z.string(),
  snippet: z.string().default(''),
  payload: z
    .object({ headers: z.array(z.object({ name: z.string(), value: z.string() })).default([]) })
    .default({ headers: [] }),
});

export const readGmailMessage = (value: unknown) => {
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
