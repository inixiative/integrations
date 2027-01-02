# @inixiative/integrations

> One of the [inixiative](https://www.inixiative.com) building blocks. Stop rediscovering what you need to build. See [all the projects](https://github.com/inixiative).

**Typed provider catalog for third-party APIs and model services: single-request atomic operations built on `@inixiative/api-client`, shared OAuth integration families, strict resource schemas, credential renewal, constant-time webhook verification, and event normalizers.**

This package declares what an integration can do and runs the HTTP or GraphQL calls that reach it. It decides nothing about who may call a resource: authorization policy lives on your server, for example with [`@inixiative/permissions`](https://github.com/inixiative/permissions) and [`@inixiative/signet`](https://github.com/inixiative/signet). MIT licensed.

[Full catalog and reference](./docs/REFERENCE.md) | [Adding a provider](./docs/ADDING-A-PROVIDER.md)

## Four layers in one package

Ad-hoc provider wrappers tend to mix caller-supplied IDs into URL templates, scatter `Authorization` headers across files, leak raw upstream metadata, and diverge on OAuth refresh rotation or webhook replay windows. `@inixiative/integrations` separates each responsibility into one typed layer:

| Layer | What it provides |
| --- | --- |
| Provider catalog and families | 25 `ProviderDefinition` entries and 4 `IntegrationFamilyDefinition` records (3 shared OAuth consents: `google`, `github`, `atlassian`; plus `inixiative` for first-party apps); callable operations' catalog entries are generated from each operation's `meta`, while events and other flat dotted keys (leaves, such as `events.app_mention` or `inference.create`) reached outside the package stay declared. |
| Atomic catalog operations | 41 single-request operations (`makeApiOperation` and `makeApiBatchOperation`) across 11 SaaS providers, each validating a stored `{ resource, configuration, limit, input }` envelope against a fixed HTTPS base URL. |
| Credentials and renewal | Provider-specific header mapping (`credentialAuth`), OAuth code exchange (`exchangeOauthCode`), rotating and non-rotating refresh (`refreshProviderCredential`), and GitHub App installation token minting (`mintProviderCredential`). |
| Webhooks, events, and limits | Constant-time HMAC-SHA256 signature verification, normalized `ProviderEvent` mappers for GitHub, Slack, and Linear, and inference rate-limit / cooldown readers (`readProviderLimits`, `providerCooldown`). |

## Install

```bash
bun add @inixiative/integrations @inixiative/api-client @inixiative/json-rules zod
# or
npm install @inixiative/integrations @inixiative/api-client @inixiative/json-rules zod
```

- **Peer dependencies:** `@inixiative/json-rules` (`^4.2.0`) and `zod` (`^4.3.6`).
- **Direct dependencies (installed automatically):** `@inixiative/api-client` (`^0.2.8`, added to the install command above because the examples import `ApiError` and `ApiSend` directly), `@inixiative/signet` (`^0.37.0`), and `jose` (`^6.2.3`).
- **Runtime and subpath exports:** ships TypeScript source targeting Bun (`>=1.4.4`). Import `@inixiative/integrations` (`src/index.ts`) for the ordered `providers` array and wire contract schemas, or import any module directly by subpath (`@inixiative/integrations/<path under src without .ts>`; most files export one symbol, while `contracts.ts` files and a few runtime helpers export several).

## Catalog and integration families

Vendors like Google and Atlassian group multiple products under one OAuth family (for example, `gmail` and `drive` under `google`, or `jira` and `confluence` under `atlassian`), while `githubUser` accepts both its own `bearer` token and the `github` family's `oauth2` consent. Listing raw `authMethods` on each provider blurs the line between a stored credential method (`bearer`, `apiKey`, `oauth2`, `clientCredentials`) and a delegated family consent (`integrationFamily`).

In `@inixiative/integrations`, integration families (`google`, `github`, `atlassian`, `inixiative`) are catalog records of their own, never providers. Query the catalog helpers to inspect a provider's operations, event leaves, family membership, and real accepted credential methods:

```ts
import { acceptedCredentialMethods } from '@inixiative/integrations/catalog/acceptedCredentialMethods';
import { eventLeaves } from '@inixiative/integrations/catalog/eventLeaves';
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import { operationLeaves } from '@inixiative/integrations/catalog/operationLeaves';
import { providersInIntegrationFamily } from '@inixiative/integrations/catalog/providersInIntegrationFamily';

findProvider('githubOrganization')?.apiBaseUrl;
// 'https://api.github.com/'

operationLeaves('slack', 'channel');
// [
//   'conversations.read',
//   'messages.read',
//   'messages.replies.read',
//   'events.message.channels',
//   'events.app_mention',
// ]

eventLeaves('slack', 'channel');
// ['events.message.channels', 'events.app_mention']

providersInIntegrationFamily('google').map((provider) => provider.key);
// ['gmail', 'drive']

acceptedCredentialMethods('gmail');
// ['oauth2'] (resolved from the 'google' family)

acceptedCredentialMethods('githubUser');
// ['bearer', 'oauth2'] (own 'bearer' plus 'oauth2' from the 'github' family)
```

- **`findProvider(key)`:** returns the provider's `ProviderDefinition` (`key`, `name`, `documentationUrl`, `authMethods`, `operations`, plus optional fields such as `apiBaseUrl`, `integrationFamily`, `inferenceProtocols`, `oauthScopes`, `subscription`, `inbound`, `delivery`, `refreshTokenRotates`, `eventResourceExternalId`, `syncedResourceKinds`, and `holderHandleKinds`).
- **`operationLeaves(provider, kind)` and `eventLeaves(provider, kind)`:** return the flat dotted keys declared for one `resourceKind` (`channel`, `repository`, `team`, `message`, `model`, and so on). Event keys always start with `events.` (`isEventLeaf`).
- **`acceptedCredentialMethods(provider)`:** resolves `integrationFamily` through the family's own `authMethods` and returns only real `CredentialMethod` values. Check stored credentials against `acceptedCredentialMethods`, never raw `authMethods`.

### Provider coverage

| Group | Providers | Operations and role |
| --- | --- | --- |
| Code hosting (2) | `githubOrganization`, `githubUser` | 13 / 12 called repository operations (hash-verified Git objects, GraphQL PR/issue reads, branch/commit/PR writes, single-repo read-only fetch token) plus 9 / 3 event leaves. |
| Messaging and workspaces (9) | `slack`, `discord`, `teams`, `linear`, `notion`, `jira`, `gmail`, `drive`, `confluence` | 16 called operations across REST, GraphQL (`linear`), and multipart batch (`gmail` `messages.readBatch`), plus 3 Slack and 3 Linear event leaves. |
| Model inference APIs (5) | `anthropic`, `openai`, `geminiApi`, `xai`, `litellm` | Declared `inference.create` on `model` resources with typed `inferenceProtocols` (`messages`, `responses`, `generateContent`) and shared `modelIdSchema`. |
| Agent subscriptions (5) | `claude`, `codex`, `gemini`, `grok`, `muse` | Declared `subscription.use` on `subscription` resources with `subscription: true`. |
| Hosting platforms (2) | `railway`, `render` | Bearer credential catalog definitions for deployment targets. |
| First-party inbound apps | `archive`, `foundry`, `oracle` | `inbound: true` apps call into your server (this package makes no outbound calls to them): `archive` uses bearer credentials; `foundry` relays conversation contracts over an outbound WebSocket (`installationSocket`); `oracle` is an `inixiative` family entry with `delivery: 'kingdom'` (`appraisal.read`, `progress.read`, `jobs.create`). |

`src/catalog/providers.ts` exports 27 definitions total (the 26 listed above plus one additional `installationSocket` relayed provider). See [Provider and operation catalog](./docs/REFERENCE.md#provider-and-operation-catalog) for operation keys, resource kinds, and required scopes.

## Atomic catalog operations

When caller-supplied parameters flow directly into path templates or raw API responses are forwarded unchanged, one traversal segment (`../other`) can redirect a token to another resource and extra upstream fields leak private transport URLs or internal metadata.

Every callable operation in `@inixiative/integrations` is a single HTTP or GraphQL request built with `makeApiOperation` (or `makeApiBatchOperation` for Gmail's `messages.readBatch`). Its input is a `ProviderOperationInput` envelope whose `resource` (`kind`, `externalId`, `metadata`) and `configuration` come from your stored, authorized record rather than caller arguments.

Consider an engineering team reading messages from its stored Slack channel (`C04PAYMENTS`) with a stubbed `send` transport:

```ts
import { ApiError, type ApiSend } from '@inixiative/api-client';
import { credentialAuth } from '@inixiative/integrations/credentials/credentialAuth';
import { providerOperation } from '@inixiative/integrations/operations/providerOperation';
import { slackApiBaseUrl } from '@inixiative/integrations/providers/slack/slackApiBaseUrl';

const send: ApiSend = async () =>
  Response.json({
    ok: true,
    messages: [
      {
        ts: '1700000000.000100',
        text: 'Deploy v2.4 complete',
        user: 'U01ALICE',
        type: 'message',
        client_msg_id: 'internal-only-field',
      },
    ],
    has_more: false,
  });

const client = {
  baseUrl: slackApiBaseUrl,
  auth: credentialAuth({
    provider: 'slack',
    method: 'oauth2',
    token: async () => 'xoxb-payments-token',
  }),
  send,
};

const readMessages = providerOperation('slack', 'messages.read');
const page = await readMessages(client, {
  resource: { kind: 'channel', externalId: 'C04PAYMENTS', metadata: {} },
  configuration: {},
  limit: 15,
  input: {},
});
// {
//   messages: [{ ts: '1700000000.000100', text: 'Deploy v2.4 complete', user: 'U01ALICE', type: 'message' }],
//   hasMore: false,
//   nextCursor: null,
// }

// Path traversal or a mismatched resource kind throws `invalid_request` before `send` runs:
try {
  await readMessages(client, {
    resource: { kind: 'channel', externalId: '../secret', metadata: {} },
    configuration: {},
    limit: 15,
    input: {},
  });
} catch (error) {
  error instanceof ApiError && error.code === 'invalid_request'; // true
}
```

- **Fixed base URL and encoded `:params`:** every callable provider pins its own `https://` `apiBaseUrl` and disables redirects (`redirect: 'error'`); each resource and configuration field is parsed by its provider's schema before any request leaves (the default `externalId` allows only `[a-zA-Z0-9_:@.-]` and never `.` or `..`), and `@inixiative/api-client` percent-encodes every `:param` while refusing empty, `.`, and `..` values.
- **Explicit output selection and bounded reads:** each operation returns only its declared fields (here dropping `client_msg_id`), converts provider-specific 200 error bodies (such as Slack's `{ ok: false }` or GraphQL `errors`) into `ApiError` codes, and caps response reads at 1 MiB (128 KiB on token endpoints).
- **Drop-in `send` transport:** `client.send` accepts any `fetch`-compatible function, so tests stub responses in memory and production callers omit `send` to use global `fetch`.

### Typed direct imports and immutable GitHub object checks

You can also import any individual operation file directly for exact TypeScript input and return types. On GitHub repositories (`acme/payments`, numeric `externalId: '1296269'`), object reads (`commits.read`, `trees.read`, `blobs.read`) require lowercase 40-character SHA-1 IDs and verify the returned object's identity (and SHA-1 content digest for blobs) before returning:

```ts
import type { ApiSend } from '@inixiative/api-client';
import { credentialAuth } from '@inixiative/integrations/credentials/credentialAuth';
import { githubApiBaseUrl } from '@inixiative/integrations/providers/github/githubApiBaseUrl';
import { fetchGithubCommit } from '@inixiative/integrations/providers/github/models/repository/fetchGithubCommit';

const commitSha = 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2';
const treeSha = '1111111111111111111111111111111111111111';

const githubSend: ApiSend = async () =>
  Response.json({
    sha: commitSha,
    tree: { sha: treeSha, url: 'https://api.github.com/internal-url-stripped' },
    url: 'https://api.github.com/internal-commit-url',
  });

const commit = await fetchGithubCommit(
  {
    baseUrl: githubApiBaseUrl,
    auth: credentialAuth({
      provider: 'githubOrganization',
      method: 'clientCredentials',
      token: async () => 'ghs_installation_token',
    }),
    send: githubSend,
  },
  {
    resource: {
      kind: 'repository',
      externalId: '1296269',
      metadata: { fullName: 'acme/payments' },
    },
    configuration: {},
    limit: 1,
    input: { objectId: commitSha },
  },
);
// { sha: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2', tree: { sha: '1111111111111111111111111111111111111111' } }
```

GitHub write operations (`refs.create`, `commits.create`, `branches.update`, `branches.merge`, `pulls.create`) follow the same single-request rule: `commits.create` runs GraphQL `createCommitOnBranch` with structural path checks (rejecting `.git`, `.gitmodules`, `.github/workflows`, `CODEOWNERS`, and file changes over 512,000 characters of total content, with paths up to 512 characters and at most 50 changes), `branches.merge` moves the base forward to the last commit of another branch and never merges the two: it names both branches and the commit, so a Signet lens can limit what may be merged and into what, which a pull request number cannot, and GitHub refuses it if the base has moved since. Its input does not say which files that would change, so it declares `meta.changes`: `fetch` reads them, and the caller holds each to the lens as if it were a `commits.create` on that branch before it sends the merge. `fetch` refuses a branch that does not hold everything on its base (`branch_behind_base`), since Git would then change files the comparison never names; bring it up to date first with `branches.update`, which also answers which commit it was made on, since someone may have pushed. It also refuses a branch that is no longer at that commit (`branch_moved`), a path `commits.create` refuses (`path_not_allowed`), and a comparison GitHub cut short at 300 files or 250 commits (`comparison_incomplete`). `git.fetchToken.create` on `githubOrganization` mints a single-repository `contents:read` installation token verified against `repository_selection === 'selected'`.

## Credentials and token renewal

Every provider expects a different API-key header (`x-api-key` for Anthropic, `x-goog-api-key` for Gemini API, `Authorization: Bot <token>` for Discord, `Authorization: Bearer <token>` for OpenAI, xAI, and LiteLLM, raw `Authorization` for Linear) and follows different OAuth refresh rules (Google omits `refresh_token` on refresh because its token does not rotate; Slack, GitHub, Linear, Atlassian, Notion, Codex, and Grok reject responses missing a new `refresh_token`).

`credentialAuth` builds the exact `ApiAuth` header strategy for any accepted `(provider, method)` pair and rejects tokens containing CR/LF characters or unaccepted methods with `unsupported_authentication`. `validateCredentialSecret` validates stored secrets before persistence, and `refreshProviderCredential` handles both OAuth refreshes and GitHub App `clientCredentials` minting under one renewal owner (`{ integrationFamily }` for family consent, `{ provider }` for direct integration auth):

```ts
import type { ApiSend } from '@inixiative/api-client';
import { refreshTokenRotates } from '@inixiative/integrations/catalog/refreshTokenRotates';
import { refreshProviderCredential } from '@inixiative/integrations/credentials/refreshProviderCredential';
import { validateCredentialSecret } from '@inixiative/integrations/credentials/validateCredentialSecret';

const storedSecret = validateCredentialSecret(
  'oauth2',
  {
    token: 'ya29.expired-access-token',
    oauth: {
      refreshToken: '1//stored-google-refresh-token',
      clientId: 'google-oauth-client-id',
      clientSecret: 'google-oauth-client-secret',
    },
  },
  'gmail',
);

const oauthSend: ApiSend = async () =>
  Response.json({
    access_token: 'ya29.fresh-access-token',
    expires_in: 3600,
  });

const renewed = await refreshProviderCredential(
  {
    app: { clientId: 'google-oauth-client-id', clientSecret: 'google-oauth-client-secret' },
    send: oauthSend,
  },
  { integrationFamily: 'google', secret: storedSecret },
);
// renewed.secret.token === 'ya29.fresh-access-token'
// renewed.secret.oauth?.refreshToken === '1//stored-google-refresh-token' (retained)
// renewed.expiresIn === 3600

refreshTokenRotates({ integrationFamily: 'google' }); // false
refreshTokenRotates({ provider: 'slack' }); // true
```

- **`refreshTokenRotates(owner)`:** defaults to `true` unless the provider or family declares `refreshTokenRotates: false` (Google). When `refreshProviderCredential` throws `renewal_outcome_unknown` (network failure), only non-rotating tokens are safe to retry blindly because a rotating token may already have been spent upstream.
- **`exchangeOauthCode` and `mintProviderCredential`:** `exchangeOauthCode` swaps authorization codes against the family's fixed `tokenUrl` (with optional PKCE `codeVerifier`), and `mintProviderCredential` signs a fresh GitHub App JWT via `githubAppAuth` to mint an installation token for `clientCredentials.subjectId`.

## Webhooks and normalized events

GitHub, Slack, and Linear each sign webhook payloads with different headers, timestamp replay windows, and event payload shapes. Verify the raw request bytes first with the provider's constant-time HMAC-SHA256 helper, normalize the parsed JSON into a common `ProviderEvent`, and map it back to the catalog resource with `eventResourceKey`:

```ts
import { createHmac } from 'node:crypto';
import { eventResourceKey } from '@inixiative/integrations/catalog/integrationEventResource';
import { normalizeGithubEvent } from '@inixiative/integrations/providers/github/events/normalizeGithubEvent';
import { verifyGithubSignature } from '@inixiative/integrations/providers/github/events/verifyGithubSignature';

const webhookSecret = 'whsec_acme_payments';
const payload = {
  action: 'opened',
  repository: { id: 1296269, full_name: 'acme/payments' },
  sender: { id: 7, login: 'Alice' },
  pull_request: {
    id: 501,
    number: 42,
    title: 'Retry failed webhook deliveries',
    html_url: 'https://github.com/acme/payments/pull/42',
    body: 'Reviews requested from @bob',
    updated_at: '2026-12-20T12:00:00Z',
    assignees: [{ login: 'Alice' }],
    requested_reviewers: [{ login: 'Bob' }],
  },
};

const rawBody = new TextEncoder().encode(JSON.stringify(payload));
const signature = `sha256=${createHmac('sha256', webhookSecret).update(rawBody).digest('hex')}`;

verifyGithubSignature(rawBody, signature, webhookSecret); // true

const event = normalizeGithubEvent({
  integrationId: '0195a000-0000-7000-8000-000000000001',
  provider: 'githubOrganization',
  event: 'pull_request',
  deliveryId: 'delivery-42',
  payload,
});
// event?.type: 'pull_request.opened'
// event?.scope: 'acme/payments'
// event?.mentions: ['bob']
// event?.requestedReviewers: ['bob']

if (event) {
  eventResourceKey('githubOrganization', event);
  // { kind: 'repository', externalId: '1296269' }
}
```

- **Replay windows:** `verifySlackSignature` enforces a 5-minute window on `x-slack-request-timestamp` (`v0:<timestamp>:<body>`), `verifyLinearSignature` enforces a 60-second window on `webhookTimestamp` in the signed body, and `verifyGithubSignature` checks `sha256=<hex>` in constant time via `matchesHmacSha256`.
- **Uniform `ProviderEvent` output:** `normalizeGithubEvent`, `normalizeSlackEvent`, and `normalizeLinearEvent` return `null` for unsupported event types or non-message Slack subtypes, cap `excerpt` at 500 characters, and extract `mentions` and `assignees`. GitHub and Linear lowercase handles; Slack keeps user IDs as sent, and `requestedReviewers` is populated only from GitHub.

## Additional modules

The remaining helpers and provider services follow the same subpath layout and are documented in [`docs/REFERENCE.md`](./docs/REFERENCE.md):

| Area | Exports | Guide |
| --- | --- | --- |
| Paginated list services | `listSlackChannels`, `listInstallationRepositories`, `listUserRepositories`, `listGithubNotifications`, `listLinearWebhooks`, plus `githubPagination`, `slackPagination`, and `linearPagination` | [Pagination and list services](./docs/REFERENCE.md#pagination-and-list-services) |
| Multipart batch operations | `fetchGmailMessageBatch` (`gmail` `messages.readBatch`, up to 100 messages per multipart call) | [Gmail batch operations](./docs/REFERENCE.md#gmail-batch-operations) |
| Resource and config schemas | `resourceExternalIdSchemas`, `resourceMetadataSchemas`, `integrationConfigurationSchemas`, `integrationBaseUrlSchema` | [Resource and configuration schemas](./docs/REFERENCE.md#resource-and-configuration-schemas) |
| Inference limits and cooldowns | `readProviderLimits`, `providerCooldown`, `providerServesInferenceProtocol`, `modelIdSchema`, `modelPreferencesSchema` | [Inference rate limits and cooldowns](./docs/REFERENCE.md#inference-rate-limits-and-cooldowns) |
| Grant lens and relayed contracts | `validateRepositoryGrantLens`, `validateArchiveGrantLens`, `conditionOverArchiveCallFilters`, `narrowToArchiveCallFields`, `threadRelayedOperations`, `relayedOperations` (validate that a stored caller permission, or grant, carries a `@inixiative/json-rules` row filter, or lens, referencing only fields each operation exposes, and type the relayed request/response frames) | [Provider contracts and lens validators](./docs/REFERENCE.md#provider-contracts-and-lens-validators) |

## How it composes

For one authorized `commits.create` call against `acme/payments`, four packages split the work in order:

1. Your server, using [`@inixiative/signet`](https://github.com/inixiative/signet), verifies the caller's per-request proof of key possession (DPoP, RFC 9449) and checks that the caller's grant includes `commits.create` against `operationLeaves('githubOrganization', 'repository')`.
2. When the grant is written, `@inixiative/integrations` (`validateRepositoryGrantLens`) refuses any [`@inixiative/json-rules`](https://github.com/inixiative/json-rules) lens that references fields other than `branch` and `path`; at call time, your server builds rows with `repositoryCallRowDefinitions['commits.create'].rows(input)` and evaluates the lens before dispatch.
3. `@inixiative/integrations` (`providerOperation('githubOrganization', 'commits.create')`) validates the stored repository envelope, rejects unsafe Git paths (`.github/workflows`, `CODEOWNERS`, `.git`), and sends one GraphQL `createCommitOnBranch` request through [`@inixiative/api-client`](https://www.npmjs.com/package/@inixiative/api-client) using the client's `auth` built by `credentialAuth`.
4. `@inixiative/api-client` enforces the HTTPS base URL, `redirect: 'error'`, response size cap, and error-code mapping so the caller receives `{ sha, treeSha, url }` or a typed `ApiError`.

## Footprint

**`v0.9.2`:** 7,214 lines (274 KB) of production TypeScript across 266 files in `src/`; 5,385 lines (198 KB) across 24 files in `tests/` (23 test suites, 174 tests, 1,766 assertions); 25 provider definitions and 4 integration families, 41 callable catalog operations, and 18 event leaves.

## Contributing

Contributions are welcome. Read the [contributing guide](https://github.com/inixiative/.github/blob/main/CONTRIBUTING.md) before you open a pull request. Aron Greenspan and the inixiative project own inixiative. You keep ownership of what you contribute and give them full rights to use it under the contributor agreement.

## License

MIT
