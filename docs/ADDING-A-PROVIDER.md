# Adding or changing a provider

Start from the provider's own API documentation, and write down its models first: which resources it has, what can be read on each, which events it emits for each, and the scopes each one needs. The folder layout follows that list.

## 1. Declare it

1. Add the key to `providerSchema` in `src/contracts.ts`. The compiler now points at every exhaustive record that needs an entry.
2. Add `src/providers/<provider>/<provider>Provider.ts` exporting a `ProviderDefinition`, and list it in `src/catalog/providers.ts`. The catalog's order is the order consumers render.
3. Add an entry to `providerOperations` (`src/operations/providerOperations.ts`): the provider's `<provider>Operations`, or `{}` when this package calls none of its catalog operations.

If the provider shares one consent with others from the same vendor, name its family (`integrationFamily: 'atlassian'`) and list `integrationFamily` in its `authMethods` when it can authenticate through that family. A new family goes in `integrationFamilySchema` and `catalog/integrationFamilies.ts`, as `src/integrationFamilies/<family>IntegrationFamily.ts` with the family's own `authMethods` and OAuth endpoints. A family is never a provider.

A catalog entry is `{ key, name, resourceKind, requiredScopes }`. For an operation this package calls, it is generated: the definition lists `...catalogOperations(<provider>Operations)`. Events (keys starting `events.`) and leaves reached elsewhere (first-party apps' operations, inference, subscriptions) stay declared, with `declaredOperations(names, resourceKind, requiredScopes)` for several on one kind.

For first-party apps (such as Archive and Foundry), operation names and resource kinds live in `providers/<provider>/contracts.ts` beside the provider; reference them rather than restating them.

A provider that runs model inference declares `inference.create` and names the inference protocols it serves in `inferenceProtocols` (`messages`, `responses`, `generateContent`); the definition schema refuses one without the other, and `providerServesInferenceProtocol` reads it. Its model resources are identified by `modelIdSchema` (`resources/resourceExternalIdSchemas.ts`), the same id a model preference names.

A provider reached at a base URL its owner supplies (Archive, LiteLLM) takes `{ url: integrationBaseUrlSchema }` as its configuration in `resources/integrationConfigurationSchemas.ts`. The schema parses to the URL as the parser writes it, ending in one slash, with no credentials, query or fragment, so a path joins to it with `new URL('v1/messages', url)` and keeps the base URL's own path. A consumer stores the parsed value, not what was typed. Whether that URL may be called is the consumer's check.

## 2. Give each model a folder

`src/providers/<provider>/models/<model>/` holds one resource kind: its model object (events, schemas) and its operations. When several definitions share a kind (GitHub's organization and user providers both act on repositories), describe the model once as a `ProviderModel`:

```ts
export const githubRepository = {
  kind: repositoryResourceKind,
  externalIdSchema: githubRepositoryIdSchema,
  metadataSchema: githubRepositoryMetadataSchema,
  events: [...],
  externalIdOfEvent: githubEventRepositoryId,
} satisfies ProviderModel;
```

If the kind's identifier or metadata has its own shape, register it in `resourceExternalIdSchemas` and `resourceMetadataSchemas`.

## 3. One operation per request

Each request the provider answers is one operation, in its own file beside its model:

```ts
export const fetchSlackChannelMessages = makeApiOperation({
  key: 'messages.read',
  idempotent: true,
  response: 'json',
  meta: {
    name: 'Read channel messages',
    resourceKind: slackChannel.kind,
    requiredScopes: ['channels:history or groups:history'],
  },
  input: providerOperationInputSchema(
    ['slack'],
    slackChannel.kind,
    z.strictObject({ cursor: cursorSchema.optional() }),
  ),
  toRequest: ({ resource, limit, input }) => ({
    path: 'conversations.history',
    headers: acceptJsonHeaders,
    query: {
      channel: resource.externalId,
      limit: Math.min(limit, SLACK_MESSAGE_LIMIT),
      ...(input.cursor ? { cursor: input.cursor } : {}),
    },
  }),
  parse: ({ body }) => readSlackMessages(body),
});
```

- **`key`** is the catalog key; when a provider declares wire contracts in `providers/<provider>/contracts.ts`, import the key from there (`githubOperationSchema.enum['commits.read']`).
- **`meta`** is the catalog entry's `name`, `resourceKind` and `requiredScopes`. Only a catalog operation has `meta`; an operation for auth, webhooks or a page of a list leaves it out and stays out of `<provider>Operations`.
- **`input`** for a catalog operation is `providerOperationInputSchema([provider, ...], kind, inputSchema?)` (every provider the operation serves; they must read the resource alike): the stored resource, the configuration and the limit, each checked by the provider's schemas, and the operation's own input. Build the path from those (`params` fill `:name` segments, encoded), never from a raw id.
- **`toRequest`** names a path relative to the provider's `apiBaseUrl` and the headers the provider requires besides auth (`acceptJsonHeaders`, GitHub's `githubRequestHeaders`). A query value may be a list, sent as the key repeated (Gmail's `metadataHeaders`). An operation whose answer has a known size sets `responseLimitBytes` (token endpoints: 128 KiB); the default is 1 MiB. Never set `Authorization`: the client's `auth` does.
- **`parse`** sees `{ status, headers, body }` and the parsed input. Return only the fields the package promises; a provider's own error shape inside a 200 (Slack's `ok: false`) is thrown here as an `ApiError`. A status the operation reads itself (GitHub's 404 as "none") goes in `readableStatuses`.
- **A batch** is `makeApiBatchOperation`: merged over a query or body key, or `multipart` (Gmail's `messages.readBatch`). Each item is one resource's input, and the answer is `{ item, status, data? }` per item.
- A GraphQL provider declares `response: 'graphql'` and its `errorCode` (the shared `graphqlErrorCode`).

List the catalog operations in `<provider>Operations.ts` with `defineApiOperations`, and set `apiBaseUrl` on the definition from `<provider>ApiBaseUrl.ts`.

## 4. Pagination

Declare the provider's pagination once:

```ts
export const githubPagination = {
  strategy: 'page',
  keys: { page: 'page', pageSize: 'per_page', data: '', total: 'total_count' },
  pageSize: 100,
} satisfies ApiPagination;
```

- `strategy` is `page` or `cursor`.
- `keys` maps the reader's names to the provider's: request parameter names, and dotted paths into the response. `data: ''` means the response is the list.
- `pageSize` is the default sent when a call names none.

A list is one page operation whose input takes the page keys (`query: pageQuerySchema(githubPagination)`, or `variables` for GraphQL), and a service in `services/` that walks it, handing `fetchAllApiPages` (or `iterateApiPages`, to stop early) a `fetchPage` that calls the operation:

```ts
await fetchAllApiPages(slackPagination, {
  keys: { data: 'channels' },
  maxPages: 20,
  onCapped: () => { truncated = true; },
  fetchPage: (query) => listSlackUserConversations(client, { query }, options),
});
```

Decide what a capped walk means for each list and keep it: return a `truncated` flag, or throw from `onCapped`. A list with no array where the keys say, or a cursor that repeats, answers `provider_invalid_response`.

How a walk ends:
- **page:** on `totalPages` when the key is set; otherwise when rows read reach `total`; otherwise on a page shorter than the page size.
- **cursor:** when the next cursor is empty, or when `hasMore` is set and false.

Validate the items after the walk with a Zod array schema.

## 5. Auth and events

- `auth/`: the caller's identity (`fetch<Provider>Identity`), authorize or install URLs, and the operations that mint a token. An auth header the provider needs for an API key goes in `credentialAuth`, never in an operation.
- `events/`: `verify<Provider>Signature` over the raw bytes in constant time (`matchesHmacSha256`), `normalize<Provider>Event` returning a `ProviderEvent`, and the operations that manage the provider's webhooks.

If a credential renews, add its case to `refreshProviderCredential` (a token endpoint through `requestOauthToken`) or `mintProviderCredential`.

## 6. Tests

One test file per concern under `tests/`, driving the real functions with a `send` double. Assert the request (URL, query, headers, body) and the mapped result, and cover: the provider's error shape, a multi-page list, a capped list, and a response missing its list.

## Checklist

- [ ] Key in `providerSchema`, definition listed in `catalog/providers.ts`, entry in `providerOperations`
- [ ] One operation per request, catalog ones with `meta` in `<provider>Operations`; `apiBaseUrl` on the definition
- [ ] If it lists anything, one pagination config, one page operation and a service that walks it
- [ ] No hand-built `Authorization` header; `credentialAuth` covers the provider's credential methods
- [ ] If it runs inference: `inference.create`, `inferenceProtocols`, and `modelIdSchema` for its model resources
- [ ] One export per file, no comments, no product names
- [ ] Tests stub `send`; `bun run check:all` passes
- [ ] The PR says what changed in the serialized catalog
