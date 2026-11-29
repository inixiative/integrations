import { describe, expect, it } from 'bun:test';
import type { ApiSend } from '@inixiative/api-client';
import { findProvider } from '../src/catalog/findProvider';
import { credentialAuth } from '../src/credentials/credentialAuth';
import type { ProviderOperationInput } from '../src/operations/providerOperationInput';
import { providerOperationOrThrow } from '../src/operations/providerOperationOrThrow';

const label = (limit = 3, input = {}): ProviderOperationInput => ({
  configuration: {},
  resource: { kind: 'label', externalId: 'INBOX', metadata: {} },
  input,
  limit,
});
const message = (id: string): ProviderOperationInput => ({
  configuration: {},
  resource: { kind: 'message', externalId: id, metadata: {} },
  input: {},
  limit: 20,
});
const metadata = (id: string) => ({
  id,
  threadId: `thread-${id}`,
  snippet: `Snippet ${id}`,
  labelIds: ['INBOX'],
  payload: {
    mimeType: 'text/plain',
    headers: [
      { name: 'From', value: 'Ada <ada@example.com>' },
      { name: 'to', value: 'aron@example.com' },
      { name: 'Subject', value: `Subject ${id}` },
      { name: 'Date', value: 'Tue, 6 Oct 2026 10:00:00 +0000' },
      { name: 'X-Hidden', value: 'not requested' },
    ],
    body: { data: 'aGlkZGVuIGJvZHk=' },
  },
});
const projected = (id: string) => ({
  id,
  threadId: `thread-${id}`,
  from: 'Ada <ada@example.com>',
  to: 'aron@example.com',
  subject: `Subject ${id}`,
  date: 'Tue, 6 Oct 2026 10:00:00 +0000',
  snippet: `Snippet ${id}`,
});
const run = (
  operation: string,
  input: ProviderOperationInput | ProviderOperationInput[],
  send: ApiSend,
) =>
  providerOperationOrThrow('gmail', operation)(
    {
      baseUrl: findProvider('gmail')?.apiBaseUrl ?? '',
      auth: credentialAuth({
        provider: 'gmail',
        method: 'oauth2',
        token: async () => 'gmail-access',
      }),
      send,
    },
    input,
  );
const multipart = (parts: { status: string; body: string }[]) => {
  const boundary = 'batch_answer';
  return new Response(
    `${parts
      .map(
        ({ status, body }, index) =>
          `--${boundary}\r\nContent-Type: application/http\r\nContent-ID: <response-item-${index}>\r\n\r\nHTTP/1.1 ${status}\r\nContent-Type: application/json\r\n\r\n${body}\r\n`,
      )
      .join('')}--${boundary}--`,
    { headers: { 'Content-Type': `multipart/mixed; boundary=${boundary}` } },
  );
};

describe('Gmail operations', () => {
  it('lists a label as message ids only, with one bearer token', async () => {
    const requests: Request[] = [];
    const result = await run('messages.list', label(), async (request) => {
      requests.push(request);
      return Response.json({
        messages: [
          { id: 'm1', threadId: 't1' },
          { id: 'm2', threadId: 't2' },
        ],
        nextPageToken: 'next',
      });
    });
    const list = new URL(String(requests[0]?.url));
    expect(list.origin + list.pathname).toBe(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages',
    );
    expect(list.searchParams.get('labelIds')).toBe('INBOX');
    expect(list.searchParams.get('maxResults')).toBe('3');
    expect(requests[0]?.headers.get('authorization')).toBe('Bearer gmail-access');
    expect(result).toEqual({
      messages: [
        { id: 'm1', threadId: 't1' },
        { id: 'm2', threadId: 't2' },
      ],
      hasMore: true,
      nextPageToken: 'next',
    });
  });
  it('pages a label with the token Gmail gave and refuses a limit past 50', async () => {
    const requests: Request[] = [];
    await run('messages.list', label(3, { pageToken: 'next' }), async (request) => {
      requests.push(request);
      return Response.json({});
    });
    expect(new URL(String(requests[0]?.url)).searchParams.get('pageToken')).toBe('next');
    await expect(run('messages.list', label(51), async () => Response.json({}))).rejects.toThrow(
      'invalid_request',
    );
  });
  it('reads one message as metadata and a snippet, never its body or unrequested headers', async () => {
    const requests: Request[] = [];
    const result = await run('messages.read', message('m1'), async (request) => {
      requests.push(request);
      return Response.json(metadata('m1'));
    });
    const url = new URL(String(requests[0]?.url));
    expect(url.pathname).toBe('/gmail/v1/users/me/messages/m1');
    expect(url.searchParams.get('format')).toBe('metadata');
    expect(url.searchParams.getAll('metadataHeaders')).toEqual(['From', 'To', 'Subject', 'Date']);
    expect(requests[0]?.redirect).toBe('error');
    expect(result).toEqual(projected('m1'));
    expect(JSON.stringify(result)).not.toContain('aGlkZGVuIGJvZHk=');
    expect(JSON.stringify(result)).not.toContain('not requested');
  });
  it('reads a batch in one multipart call, a deleted message answered as its own 404', async () => {
    const requests: Request[] = [];
    const result = await run(
      'messages.readBatch',
      [message('gone'), message('kept')],
      async (request) => {
        requests.push(request);
        return multipart([
          { status: '404 Not Found', body: '{}' },
          { status: '200 OK', body: JSON.stringify(metadata('kept')) },
        ]);
      },
    );
    expect(requests).toHaveLength(1);
    expect(requests[0]?.url).toBe('https://gmail.googleapis.com/batch/gmail/v1');
    expect(requests[0]?.headers.get('authorization')).toBe('Bearer gmail-access');
    const body = await requests[0]?.text();
    expect(body).toContain(
      'GET /gmail/v1/users/me/messages/gone?format=metadata&metadataHeaders=From',
    );
    expect(body).not.toContain('gmail-access');
    expect(result).toEqual([
      { item: message('gone'), status: 404 },
      { item: message('kept'), status: 200, data: projected('kept') },
    ]);
  });
  it('refuses a batch past 100 messages, one of another kind, or an empty one', async () => {
    const send: ApiSend = async () => multipart([]);
    await expect(
      run(
        'messages.readBatch',
        Array.from({ length: 101 }, (_, index) => message(`m${index}`)),
        send,
      ),
    ).rejects.toThrow('invalid_request');
    await expect(run('messages.readBatch', [label()], send)).rejects.toThrow('invalid_request');
    await expect(run('messages.readBatch', [], send)).rejects.toThrow('invalid_request');
  });
  it('maps Gmail authentication expiry and rejects unsafe message ids', async () => {
    await expect(
      run('messages.list', label(), async () => new Response('gmail-access', { status: 401 })),
    ).rejects.toThrow('provider_authentication_expired');
    await expect(
      run('messages.list', label(), async () =>
        Response.json({ messages: [{ id: '../../evil', threadId: 't' }] }),
      ),
    ).rejects.toThrow('provider_invalid_response');
    await expect(
      run('messages.read', message('../evil'), async () => Response.json({})),
    ).rejects.toThrow('invalid_request');
  });
});
