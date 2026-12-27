# Using @inixiative/integrations

```bash
bun add @inixiative/integrations zod
```

The package ships TypeScript source. Every file under `src/` holds one export and is importable by its path: `@inixiative/integrations/<path under src, without .ts>`. The root import gives the catalog list and the contract types. The client, the operations, the auth strategies and the error come from `@inixiative/api-client`.

## Read the catalog

```ts
import { providers } from '@inixiative/integrations/catalog/providers';
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import { operationLeaves } from '@inixiative/integrations/catalog/operationLeaves';
import { eventLeaves } from '@inixiative/integrations/catalog/eventLeaves';

findProvider('slack')?.operations;                 // every operation and event Slack declares
operationLeaves('githubOrganization', 'repository'); // keys that act on a repository
eventLeaves('linear', 'team');                       // only the event keys
```

A `ProviderDefinition` carries `key`, `name`, `documentationUrl`, `authMethods`, `apiBaseUrl` (for a provider this package calls) and `operations`. Each operation has a `key`, a `name`, the `resourceKind` it acts on and its `requiredScopes`. A key starting `events.` is an event (`isEventLeaf`).

## Integration families and auth methods

An integration family (`google`, `github`, `atlassian`, `inixiative`) is one consent shared by several providers. Families are their own catalog entries (`integrationFamilies`, `integrationFamilyDefinition`), never providers, and carry their own `authMethods` and OAuth endpoints. A provider names its family in `integrationFamily`; `providersInIntegrationFamily('google')` lists Gmail and Drive.

`authMethods` lists the ways something can authenticate. On a provider it may include `integrationFamily`, meaning "through the family's auth", beside methods of its own: `githubUser` is `['integrationFamily', 'bearer']`. A stored credential's method is always a real one, so `authMethods` is a superset of `CredentialMethod`.

```ts
import { acceptedCredentialMethods } from '@inixiative/integrations/catalog/acceptedCredentialMethods';

acceptedCredentialMethods('drive');      // ['oauth2'], from the google family
acceptedCredentialMethods('githubUser'); // ['bearer', 'oauth2']
```

Check a credential against `acceptedCredentialMethods`, not `authMethods`. A credential entered on an integration belongs to that integration; one obtained through the family belongs to the family, and any provider listing `integrationFamily` may use it.

## Check a resource before storing it

```ts
import { resourceExternalIdSchemas } from '@inixiative/integrations/resources/resourceExternalIdSchemas';
import { resourceMetadataSchemas } from '@inixiative/integrations/resources/resourceMetadataSchemas';

resourceExternalIdSchemas.githubOrganization.parse('123456');
resourceMetadataSchemas.teams.parse({ teamId });
```

## Call a provider

Every provider call is an atomic operation (`makeApiOperation` in `@inixiative/api-client`), called `(client, input, options?)`.

```ts
import { bearerAuth } from '@inixiative/api-client/operation';
import { credentialAuth } from '@inixiative/integrations/credentials/credentialAuth';
import { fetchGithubUser } from '@inixiative/integrations/providers/github/auth/fetchGithubUser';
import { githubApiBaseUrl } from '@inixiative/integrations/providers/github/githubApiBaseUrl';
import { listSlackChannels } from '@inixiative/integrations/providers/slack/services/listSlackChannels';
import { slackApiBaseUrl } from '@inixiative/integrations/providers/slack/slackApiBaseUrl';

await fetchGithubUser({ baseUrl: githubApiBaseUrl, auth: bearerAuth(token) }, {});
await listSlackChannels({ baseUrl: slackApiBaseUrl, auth: bearerAuth(token) }); // { channels, truncated }
```

- **Client:** `{ baseUrl, auth?, send? }`. `baseUrl` is the provider's `apiBaseUrl` (or its exported constant), or the integration's configured `url` for a provider with none (Archive, LiteLLM). `send` is any `fetch`-shaped function and defaults to `fetch`.
- **Auth:** an `ApiAuth` changes the request so it carries the credential. Build one from a stored credential with `credentialAuth({ provider, method, token })`: `Bearer` for bearer, OAuth and client-credentials tokens, and for an API key the provider's own header (Discord `Bot`, Anthropic `x-api-key`, Gemini `x-goog-api-key`, OpenAI, xAI and LiteLLM `Bearer`, the raw `Authorization` otherwise). `token` is `() => Promise<string>`, so you decide where the secret lives and how long it is cached. A GitHub App calls with `githubAppAuth(app)`, which signs a fresh App JWT.
- **Options:** `auth` (replaces the client's for one call), `logger`, `retry`, `signal`, `timeoutMs`.

Services (`providers/<provider>/services/`) compose operations: `listSlackChannels`, `listLinearWebhooks`, `listGithubNotifications`, `listInstallationRepositories`, `listUserRepositories`, `fetchGithubUserInstallation` walk a list one page operation at a time. They take the same client and options.

### Testing and recording

Pass your own `send`:

```ts
await listSlackChannels({
  baseUrl: slackApiBaseUrl,
  send: async () => Response.json({ ok: true, channels: [] }),
});
```

A recording fetch such as `@inixiative/vcr`'s `createVcrFetch` fits `send` as it is.

## Run a catalog operation

`providerOperations` holds every catalog operation, keyed by provider and then by operation key; a provider this package does not call has `{}`. `providerOperation(provider, key)` returns one, or throws `ApiError('unsupported_operation', 400)`. Its input is the stored, authorized resource, never ids from the caller:

```ts
import { acceptedCredentialMethods } from '@inixiative/integrations/catalog/acceptedCredentialMethods';
import { isUncalledLeaf } from '@inixiative/integrations/catalog/isUncalledLeaf';
import { providerOperation } from '@inixiative/integrations/operations/providerOperation';

const operation = providerOperation('slack', 'messages.read');
await operation(
  { baseUrl: slackApiBaseUrl, auth: credentialAuth({ provider: 'slack', method, token }), send },
  {
    resource: { kind: 'channel', externalId: 'C123', metadata: {} },
    configuration: {},
    limit: 15,
    input: {},
  },
);
```

The input (`ProviderOperationInput`) is checked by the operation against the provider's identifier, metadata and configuration schemas and against its resource kind; a mismatch is `invalid_request`. A batch operation (`definition.batch` is set, Gmail's `messages.readBatch`) takes an array of inputs, one per resource, and answers `{ item, status, data? }` per item. Whether the caller may reach those resources is the caller's check; `credentialAuth` refuses a method `acceptedCredentialMethods` does not list (`unsupported_authentication`); `isUncalledLeaf` names the events and held permissions, which are never called.

Gmail's operations: `messages.list` on a `label` (the newest message ids in it, with `pageToken` in `input` for the next page), `messages.read` on one `message`, and `messages.readBatch` on up to 100 `message` resources in one multipart call.

## Call a Chorus

A project's Chorus is one remote, `ChorusRemote`, over a transport you choose. Why one remote: Foundry and Oracle both call `chorus.*` operations, and each used to carry its own copy of the outcome types.

```ts
import { createChorusRemote } from '@inixiative/integrations/providers/chorus/services/createChorusRemote';
import { makeDirectChorusTransport } from '@inixiative/integrations/providers/chorus/services/makeDirectChorusTransport';
import { makeKingdomChorusTransport } from '@inixiative/integrations/providers/chorus/services/makeKingdomChorusTransport';

const direct = makeDirectChorusTransport({ baseUrl: chorusUrl }, fetchChorusToken);
const { transport, invalidate } = makeKingdomChorusTransport({ endpoint, fetchSignets });

const chorus = createChorusRemote({ projectId, endpoint: chorusUrl, transport: direct });
const outcome = await chorus.call('chorus.advise', { moment, deadlineMs: 10_000 });
```

- **`createChorusRemote({ projectId, endpoint, transport })`** checks each input against the operation's schema before it leaves (a bad one comes back as the refusal `invalid_request` and is never sent). A call waits its own `deadlineMs` plus five seconds, or the operation's `chorusOperationTimeoutMs` when it has none. `endpoint` names where this Chorus is reached; it appears in messages and the remote never dials it.
- **`makeDirectChorusTransport(client, fetchToken)`** reaches a Chorus host at `client.baseUrl` with a bearer token, one `callChorusOperation` request per call (`POST operations/<operation>` with `{ projectId, input }`). `fetchToken` is called on every call; when it answers nothing the outcome is the failure `no_token` and no request is sent. `client.send` replaces fetch (a recorder or a test double).
- **`makeKingdomChorusTransport({ endpoint, resourceId?, fetchSignets })`** runs the same operations through Kingdom's `access/execute`. `fetchSignets` answers the Signets you hold (a `SignetClient` is one); the transport finds the Signet whose description grants the operation on the project's Chorus resource and executes through it. A project can have several Choruses (a shared one and a person's own): `resourceId` names the one to ask, and without it the first granted answers. Descriptions are kept until you call `invalidate()` (do so when Kingdom tells you grants changed) or until none of them grants a call: that call ends in `no_grant`, and the next one describes again. An unstructured `401` or `403`, or the refusal `access_changed`, describes again and is asked once more when its deadline leaves time (`401`/`403` tries your other Signets first; `access_changed` keeps the held Signet order). A call lost to a Kingdom restart (a dropped connection, or a `502` or `503` with no refusal) is asked once more after three seconds, when its deadline leaves time. No other refusal is asked again.

Every call ends in a `ChorusCallOutcome`, never a throw: `{ ok: true, result }`, the host's refusal `{ ok: false, refusal, message? }` (`chorus_warming`, `unknown_project`, ...), or a `ChorusFailure` `{ ok: false, failure, message }` when no outcome came back: `no_token`, `no_grant` (no Signet you hold is granted the operation on that Chorus), `timeout`, `unreachable` (nothing answered, or a `502` or `503` with no refusal through Kingdom), `rejected` (the server turned the request away) or `invalid_response` (the answer was off the contract).

## Credentials

```ts
import { exchangeOauthCode } from '@inixiative/integrations/credentials/exchangeOauthCode';
import { refreshProviderCredential } from '@inixiative/integrations/credentials/refreshProviderCredential';

await exchangeOauthCode({ app }, { integrationFamily: 'google', code, codeVerifier, redirectUri });
await refreshProviderCredential({ app }, { provider: 'githubOrganization', secret });
await refreshProviderCredential({ app }, { integrationFamily: 'google', secret });
```

Renew a credential under whoever owns it: `{ integrationFamily }` for one obtained through the family's consent, `{ provider }` for one entered on the integration.

`app` is your OAuth client (`{ clientId, clientSecret }`), or for a GitHub App the signing client (`appId` and `privateKey` as well). Each is a service over operations: `requestOauthToken` (a token endpoint) and GitHub's `createGithubInstallationToken` (which runs with `githubAppAuth` and accepts optional `repositoryIds` and `permissions` for down-scoped tokens via `mintGithubRepositoryFetchToken`).

## Webhooks

Each provider with events has a signature check and a normalizer under `providers/<provider>/events/`: `verifyGithubSignature`, `verifySlackSignature`, `verifyLinearSignature`, and `normalizeGithubEvent`, `normalizeSlackEvent`, `normalizeLinearEvent`. Verify over the raw request bytes, then normalize. Calls that manage webhooks are operations there too (`createLinearWebhook`, `repairLinearWebhook`, `deleteLinearWebhook`, `listGithubNotificationPage`).

## Pagination readers on their own

The readers live in `@inixiative/api-client`, which this package is built on.

```ts
import { fetchAllByCursor, fetchAllByPage } from '@inixiative/api-client/http/pagination';

await fetchAllByPage({
  keys: { page: 'page', pageSize: 'pageSize', data: 'data', totalPages: 'pagination.totalPages' },
  pageSize: 100,
  fetchPage: (request) => api.list(request),
});
await fetchAllByCursor({
  keys: { cursor: 'cursor', pageSize: 'limit', data: 'data', nextCursor: 'pagination.nextCursor' },
  fetchPage: (request) => api.list(request),
});
```

`keys` maps the reader's names to yours: request parameter names (`page`, `cursor`, `pageSize`) and dotted paths into the response (`data`, `total`, `totalPages`, `nextCursor`, `hasMore`). An empty `data` path means the response is the list. `iterateByPage` and `iterateByCursor` yield a page at a time for a search that can stop early.

## Errors

A failure the caller should handle is an `ApiError` (`@inixiative/api-client`) whose message is a code: `provider_authentication_expired`, `provider_access_denied`, `provider_rate_limited`, `provider_invalid_response`, `provider_unreachable`, `provider_timeout`, `unsupported_operation`, `invalid_request` (an input its operation's schema refuses), `unsupported_authentication` (a token that cannot be a header value), and the renewal codes `renewal_rejected`, `renewal_temporarily_unavailable`, `renewal_outcome_unknown` (the provider could not be reached or timed out, so the refresh may or may not have happened), `renewal_answer_unreadable` (the provider answered with something unusable; a rotating token may already be spent, a non-rotating one is not worth retrying), `renewal_unsupported`.
