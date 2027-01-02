# @inixiative/integrations Reference

Catalog and API reference for `@inixiative/integrations` (`v0.9.2`). Files are importable at `@inixiative/integrations/<path under src without .ts>`; most export one symbol, while the `contracts.ts` files and `providers/relayedContracts`, `providers/models/projectRun`, `providers/foundry/threadHostExtension`, `providers/foundry/attachThreadStreams`, and `providers/slack/readSlackMessages` export several. The root barrel `@inixiative/integrations` (`src/index.ts`) re-exports `providers` and everything in `src/contracts.ts`.

## Provider and operation catalog

`providers` (`@inixiative/integrations` or `@inixiative/integrations/catalog/providers`) exports 25 `ProviderDefinition` entries and 4 integration families (`google`, `github`, `atlassian`, `inixiative`). Every callable operation in `providerOperations` (`@inixiative/integrations/operations/providerOperations`) generates its catalog entry from its `meta` field (`catalogOperations`).

### Integration families

| Family | Name | Auth methods | Authorize URL | Token URL | Rotates refresh token |
| --- | --- | --- | --- | --- | --- |
| `google` | Google | `oauth2` | `https://accounts.google.com/o/oauth2/v2/auth` | `https://oauth2.googleapis.com/token` | `false` |
| `github` | GitHub | `oauth2` | `https://github.com/login/oauth/authorize` | `https://github.com/login/oauth/access_token` | `true` |
| `atlassian` | Atlassian | `oauth2` | `https://auth.atlassian.com/authorize` | `https://auth.atlassian.com/oauth/token` | `true` |
| `inixiative` | inixiative | none | none | none | n/a |

### Callable SaaS providers (11 providers, 41 operations, 18 event leaves)

| Provider | Accepted credential methods | Family | Base URL | Resource kinds | Operations (`providerOperations`) | Event leaves (`events.*`) |
| --- | --- | --- | --- | --- | --- | --- |
| `slack` | `bearer`, `oauth2` | none | `https://slack.com/api/` | `channel`, `account` | `conversations.read`, `messages.read`, `messages.replies.read` | `events.message.channels`, `events.app_mention`, `events.message.im` |
| `discord` | `apiKey` | none | `https://discord.com/api/v10/` | `channel` | `channels.read`, `messages.read` | none |
| `teams` | `bearer`, `oauth2` | none | `https://graph.microsoft.com/v1.0/` | `channel` | `messages.read` | none |
| `linear` | `apiKey`, `bearer`, `oauth2` | none | `https://api.linear.app/graphql` | `team` | `issues.read`, `issues.history.read` | `events.Issue.create`, `events.Issue.update`, `events.Comment.create` |
| `notion` | `bearer`, `oauth2` | none | `https://api.notion.com/v1/` | `page` | `pages.read`, `blocks.read` | none |
| `jira` | `bearer`, `oauth2` | `atlassian` | `https://api.atlassian.com/ex/jira/` | `issue` | `issues.read` | none |
| `gmail` | `oauth2` | `google` | `https://gmail.googleapis.com/` | `label`, `message` | `messages.list`, `messages.read`, `messages.readBatch` | none |
| `drive` | `oauth2` | `google` | `https://www.googleapis.com/drive/v3/` | `file` | `files.read` | none |
| `confluence` | `bearer`, `oauth2` | `atlassian` | `https://api.atlassian.com/ex/confluence/` | `page` | `pages.read` | none |
| `githubOrganization` | `clientCredentials` | `github` | `https://api.github.com/` | `repository` | `commits.read`, `trees.read`, `blobs.read`, `checks.read`, `pulls.read`, `pulls.commits.read`, `pulls.reviews.read`, `pulls.reviewThreads.read`, `issues.read`, `issues.comments.read`, `refs.create`, `commits.create`, `branches.update`, `branches.merge`, `pulls.create`, `git.fetchToken.create` | `events.pull_request.opened`, `events.pull_request.review_requested`, `events.pull_request.assigned`, `events.pull_request.closed`, `events.issue_comment.created`, `events.issues.opened`, `events.issues.assigned`, `events.pull_request_review.submitted`, `events.pull_request_review_comment.created` |
| `githubUser` | `bearer`, `oauth2` | `github` | `https://api.github.com/` | `repository`, `account` | Same 14 repository operations as `githubOrganization` (without `git.fetchToken.create`) | `events.notifications.mention`, `events.notifications.review_requested`, `events.notifications.assign` |

### Inference, subscription, hosting, and inbound providers

| Provider | Category | Accepted credential methods | Resource kind | Declared operations | Notes |
| --- | --- | --- | --- | --- | --- |
| `anthropic` | Inference | `apiKey`, `bearer` | `model` | `inference.create` | `inferenceProtocols: ['messages']` |
| `openai` | Inference | `apiKey`, `bearer` | `model` | `inference.create` | `inferenceProtocols: ['responses']` |
| `geminiApi` | Inference | `apiKey` | `model` | `inference.create` | `inferenceProtocols: ['generateContent']` |
| `xai` | Inference | `apiKey`, `bearer` | `model` | `inference.create` | `inferenceProtocols: ['responses']` |
| `litellm` | Inference | `apiKey` | `model` | `inference.create` | `inferenceProtocols: ['messages', 'responses', 'generateContent']`; configured `{ url }` |
| `claude` | Subscription | `bearer` | `subscription` | `subscription.use` | `subscription: true`, scope `user:inference` |
| `codex` | Subscription | `oauth2` | `subscription` | `subscription.use` | `subscription: true`, `publicClientId`, scopes `openid`, `offline_access` |
| `gemini` | Subscription | `oauth2` | `subscription` | `subscription.use` | `subscription: true`, `refreshTokenRotates: false`, `renewedByOwnProgram: true` |
| `grok` | Subscription | `oauth2` | `subscription` | `subscription.use` | `subscription: true`, `publicClientId`, scopes `offline_access`, `grok-cli:access` |
| `muse` | Subscription | `bearer` | `subscription` | `subscription.use` | `subscription: true` |
| `railway` | Hosting | `bearer` | none | none | Deployment platform bearer credential |
| `render` | Hosting | `bearer` | none | none | Deployment platform bearer credential |
| `archive` | Inbound app | `bearer` | `archiveLibrary` | `documents.read`, `documents.entries.read`, `documents.search`, `sessions.write`, `sessions.delete` | `inbound: true`; configured `{ url }` |
| `foundry` | Inbound app | none | `conversation` | `thread.read`, `thread.prompt`, `thread.floor`, `prompt.resolve`, plus 7 held conversation permissions (`member.*`, `agent.*`) | `inbound: true`, `delivery: 'installationSocket'` |
| `oracle` | Inbound app | none | `oracle` | `appraisal.read`, `progress.read`, `jobs.create` | `inbound: true`, `delivery: 'kingdom'`, `integrationFamily: 'inixiative'` |

`src/catalog/providers.ts` exports 27 definitions total (the 26 public definitions above plus one additional `installationSocket` relayed provider in the `inixiative` family).

### Catalog lookup helpers (`src/catalog/`)

- `findProvider(key)`: returns the matching `ProviderDefinition` or `undefined`.
- `operationLeaves(provider, kind)`: returns all operation and event keys declared for `kind`.
- `eventLeaves(provider, kind)`: filters `operationLeaves` with `isEventLeaf` (`key.startsWith('events.')`).
- `isUncalledLeaf(key)`: returns `true` for event leaves (`events.*`) and Foundry held conversation permissions (`member.*`, `agent.*`) that are picked on grants but never called as operations.
- `acceptedCredentialMethods(provider)`: expands `integrationFamily` through the family definition into real `CredentialMethod` values.
- `providersInIntegrationFamily(family)` and `providerAuthenticatesThroughIntegrationFamily(provider)`: inspect family membership and delegated OAuth usage.
- `providerHasEvents(provider)` and `isAccountSuppliedByHost(provider)`: indicate whether a provider emits events or binds accounts from the host.
- `eventResourceKey(provider, event)` (`catalog/integrationEventResource`): maps a normalized `ProviderEvent` back to `{ kind, externalId }` using `isIntegrationKeyedKind` (`account`, `archiveLibrary`, which map to `externalId: event.integrationId`), `eventResourceExternalId` (`githubOrganization` repository ID), or `event.scope`.
- `providerServesInferenceProtocol(provider, protocol)`: checks `inferenceProtocols` for `'messages' | 'responses' | 'generateContent'`.
- `refreshTokenRotates(owner)`: returns `false` for `{ integrationFamily: 'google' }` (pass the family, not `gmail` or `drive`) and `{ provider: 'gemini' }`, and `true` by default for every other refreshing provider or family.

## Resource and configuration schemas

Before saving a resource or integration configuration, parse it through the per-provider registries under `src/resources/`:

```ts
import { integrationBaseUrlSchema } from '@inixiative/integrations/resources/integrationBaseUrlSchema';
import { integrationConfigurationSchemas } from '@inixiative/integrations/resources/integrationConfigurationSchemas';
import { resourceExternalIdSchemas } from '@inixiative/integrations/resources/resourceExternalIdSchemas';
import { resourceMetadataSchemas } from '@inixiative/integrations/resources/resourceMetadataSchemas';

resourceExternalIdSchemas.githubOrganization.parse('1296269'); // numeric string, 1-19 digits
resourceMetadataSchemas.githubOrganization.parse({ fullName: 'acme/payments' });
resourceMetadataSchemas.teams.parse({ teamId: '0195a000-0000-7000-8000-000000000001' });
integrationConfigurationSchemas.jira.parse({ cloudId: '0195a000-0000-7000-8000-000000000002' });
integrationBaseUrlSchema.parse('https://archive.example.com/api');
// 'https://archive.example.com/api/' (normalized with trailing slash; rejects credentials, query, fragment)
```

| Schema registry | Default for other providers | Provider-specific overrides |
| --- | --- | --- |
| `resourceExternalIdSchemas` | `^[a-zA-Z0-9_:@.-]+$` (1-250 chars, refusing `.` and `..`) | `githubOrganization` / `githubUser`: numeric string (`^[1-9][0-9]{0,18}$`); `foundry`: `threadIdSchema` (`^[A-Za-z0-9_-]{1,128}$`); `anthropic`, `openai`, `geminiApi`, `xai`, `litellm`: `modelIdSchema` (`^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$`) |
| `resourceMetadataSchemas` | `z.strictObject({})` | `teams`: `{ teamId: z.uuid() }`; `githubOrganization` / `githubUser`: `{ fullName: githubRepositoryNameSchema }` |
| `integrationConfigurationSchemas` | `z.strictObject({})` | `jira` / `confluence`: `{ cloudId: z.uuid() }`; `archive`: `archiveConfigurationSchema` (`{ url: integrationBaseUrlSchema }`); `litellm`: `{ url: integrationBaseUrlSchema }` |

## Operation input envelope and Gmail batch operations

Every callable non-batch operation accepts `ProviderOperationInput` (`providerOperationInputSchema`):

```ts
type ProviderOperationInput = {
  resource: { kind: string; externalId: string; metadata: unknown };
  configuration: unknown;
  subjectId?: string;
  limit: number; // integer 1..50
  input: Record<string, unknown>;
};
```

- `providerOperation(provider, key)` returns the callable operation or throws `ApiError('unsupported_operation', 400)`.
- `findProviderOperation(provider, key)` returns the operation or `undefined`.
- `operationInputSchemaOf(operation)` extracts the inner `input` Zod object schema from a non-batch catalog operation (or `null` for batch operations).
- `subjectId` is used by `githubOrganization` `git.fetchToken.create` to pass the GitHub App `installationId`.

### Gmail batch operations

`gmail` declares three operations:

- `messages.list` (`resourceKind: 'label'`): lists message IDs in a label with optional `input: { pageToken }` and `limit` up to 50.
- `messages.read` (`resourceKind: 'message'`): reads one message by `resource.externalId`.
- `messages.readBatch` (`resourceKind: 'message'`, exported directly as `fetchGmailMessageBatch`): built with `makeApiBatchOperation` (`batch: { over: 'multipart', path: 'batch/gmail/v1', maxItems: 100 }`). Pass an array of up to 100 `ProviderOperationInput` items; the response returns `{ item, status, data? }` per message so one deleted message answers `404` without failing the rest of the batch.

## Credentials, OAuth exchange, and renewal

### `credentialAuth` header mapping

For `bearer`, `oauth2`, and `clientCredentials`, `credentialAuth({ provider, method, token })` sends `Authorization: Bearer <token>`. For `apiKey`:

| Provider | Header | Prefix |
| --- | --- | --- |
| `discord` | `Authorization` | `Bot ` |
| `anthropic` | `x-api-key` | none |
| `geminiApi` | `x-goog-api-key` | none |
| `openai`, `xai`, `litellm` | `Authorization` | `Bearer ` |
| `linear` (and fallback) | `Authorization` | none |

Tokens are checked against `credentialSecretSchema.shape.token` (1-16,000 chars, no `\r` or `\n`) on every invocation.

### `refreshProviderCredential` and `mintProviderCredential`

- **OAuth refresh endpoints:** `slack` (form), `google` family (form, non-rotating), `github` family (form, rotating), `linear` (form, rotating), `teams` (form to `login.microsoftonline.com/<tenantId>/oauth2/v2.0/token`), `atlassian` family (JSON, rotating), `notion` (JSON with HTTP Basic auth and `Notion-Version` header, rotating, nullable `expiresIn`), `codex` (JSON public client without `clientSecret`, rotating, JWT `exp` fallback for `expiresIn`), and `grok` (form public client without `clientSecret`, rotating). A public client is a provider with a `publicClientId`: its CLI's own OAuth client, stored with the login as `oauth.clientId`. Providers marked `renewedByOwnProgram: true` (`gemini`) delegate to `client.refreshWithOwnProgram({ provider, secret })` (throwing `renewal_unsupported` when omitted).
- **GitHub App installation tokens:** when `secret.clientCredentials` is set (or calling `mintProviderCredential` directly), `providerAppAuth` signs a fresh GitHub App JWT with `githubAppAuth({ appId, privateKey })` and calls `createGithubInstallationToken` for `clientCredentials.subjectId`.
- **Google OAuth helpers (`src/providers/google/auth/`):** `buildGoogleAuthorizationUrl` builds a PKCE (`S256`) offline consent URL merging `oauthScopes` for the requested Google products (`gmail`, `drive`) plus `openid email`; `verifyGoogleIdToken(idToken, clientId)` validates `iss`, `aud`, `sub`, `email`, and `email_verified === true`.

## Pagination and list services

Provider pagination configs live beside each provider (`githubPagination`, `slackPagination`, `linearPagination`) and pair with `@inixiative/api-client/http/pagination` (`fetchAllApiPages`, `iterateApiPages`) or `@inixiative/api-client/graphql`.

Each multi-page list walk is exported as a service under `src/providers/<provider>/services/`:

| Service and signature | Provider | Strategy | Cap behavior |
| --- | --- | --- | --- |
| `listSlackChannels(client, options?)` | `slack` | Cursor (`pageSize: 200`) | Caps at 20 pages and returns `{ channels, truncated }`. |
| `listInstallationRepositories(client, options?)` | `githubOrganization` | Page (`pageSize: 100`) | Throws `ApiError('too_many_repositories', 409)` when `total_count > providerResourceLimit` (1,000). |
| `listUserRepositories(client, options?)` | `githubUser` | Page (`pageSize: 100`) | Walks every installation the user sees and throws `ApiError('too_many_repositories', 409)` past 1,000 combined repositories. |
| `listGithubNotifications(client, { since }, options?)` | `githubUser` | Page (`pageSize: 50`) | Requires `since: Date`, caps at 10 pages, and returns `{ notifications, truncated }`. |
| `fetchGithubUserInstallation(client, { installationId }, options?)` | `githubUser` | Page (`pageSize: 100`) | Requires `installationId: string`, stops early on match, and caps at 10 pages. |
| `listLinearWebhooks(client, options?)` | `linear` | GraphQL cursor (`pageSize: 250`) | Walks the webhook connection up to 40 pages and throws `ApiError('provider_invalid_response')` if capped. |

## Inference rate limits and cooldowns

`readProviderLimits` parses Anthropic (`messages`) and OpenAI (`responses`) rate-limit headers alongside standard HTTP `429` / `Retry-After` responses (`generateContent` reads `429` and `Retry-After` without misreading other providers' window headers). A subscription's own windows are read too: Claude's as `five_hour` and `seven_day`, ChatGPT's as `primary` and `secondary`. Go by `windowMinutes` to tell a weekly window from a short one: on some ChatGPT plans `primary` is the weekly limit and there is no other. Google puts an Antigravity login's limits on no answer, so `readAntigravityWindows` reads them, as `five_hour` and `weekly`, from the answer to its program's own `retrieveUserQuotaSummary` call. `providerCooldown` computes exponential backoff starting at 60 s (capped at 10 min for backoff and 60 min for provider `retryAfterMs`, reset on any non-rate-limited reading):

```ts
import { providerCooldown } from '@inixiative/integrations/utils/providerCooldown';
import { readProviderLimits } from '@inixiative/integrations/utils/readProviderLimits';

const now = Date.UTC(2026, 11, 20, 12, 0, 0);
const headers = new Headers({
  'anthropic-ratelimit-requests-limit': '100',
  'anthropic-ratelimit-requests-remaining': '0',
  'anthropic-ratelimit-requests-reset': '2026-12-20T12:01:00Z',
  'retry-after': '90',
});

const reading = readProviderLimits('messages', headers, 429, now);
// {
//   rateLimited: true,
//   retryAfterMs: 90000,
//   windows: [{ id: 'requests', usedPercent: 100, resetsAt: 1797768060000 }],
// }

if (reading) {
  providerCooldown({ consecutiveFailures: 0 }, reading, now);
  // { unavailableUntil: now + 90_000, consecutiveFailures: 1 }
}
```

Unusable or hostile headers never throw: `readProviderLimits` drops malformed window entries and returns `null` when nothing usable is present on a non-429 response.

## Provider contracts and lens validators

Public provider wire contract modules re-exported from `@inixiative/integrations` (`src/contracts.ts`):

- **GitHub (`src/providers/github/contracts.ts`):** `githubOperationSchema`, `githubInputSchemas`, `gitObjectIdSchema`, `gitBranchNameSchema`, `repositoryCallRowDefinitions` (`commits.read` -> `{ sha }`, `refs.create` -> `{ branch }`, `commits.create` -> `{ branch, path }`, `branches.update`, `branches.merge` and `pulls.create` -> `{ head, base }`), `validateRepositoryOperationLens`, and `validateRepositoryGrantLens`.
- **Archive (`src/providers/archive/contracts.ts`):** `archiveOperationSchema`, `archiveFieldSchema`, `archiveInputSchemas`, `archiveSourceOperations`, `validateArchiveOperationLens`, `validateArchiveGrantLens`, `conditionOverArchiveCallFilters`, and `narrowToArchiveCallFields`.
- **Foundry (`src/providers/foundry/contracts.ts`):** `conversationPermissionSchema`, `conversationActLevel`, `threadOperationSchema`, `threadInputSchemas`, `threadResultSchemas`, `threadRelayedOperations`, `parseThreadView`, and `accessThreadStreamName`.
- **Oracle (`src/providers/oracle/contracts.ts`):** `oracleResourceKind`, `oracleOperationSchema`, `oracleOperationNames`, `oracleInputSchemas`, `oracleResultSchemas` (`appraisal.read`, `progress.read`, `jobs.create`), and their result schemas. Executed directly by Kingdom (`delivery: 'kingdom'`, as opposed to `delivery: 'installationSocket'` relayed over a host WebSocket).
- **Models (`src/providers/models/contracts.ts`):** `modelIdSchema`, `modelPreferenceSchema`, and `modelPreferencesSchema`.
- **Relayed operations (`src/providers/relayedContracts.ts`):** unified `relayedOperations`, `relayedOperationSchema`, and request/response frame schemas.

Subpath-only runtime helpers (not re-exported from the root barrel):

- `ThreadHostExtension` (`@inixiative/integrations/providers/foundry/threadHostExtension`) and `attachThreadStreams` (`@inixiative/integrations/providers/foundry/attachThreadStreams`) for `InstallationSocket` hosts serving Foundry conversation threads.
- `resolveProjectRun(client, { projectId, enrollmentId, preferences, minRemainingMs })`, `runGatewayPath`, `InvalidProjectRun`, `ProjectRunPreference` and `ProjectRunSignIn` (`@inixiative/integrations/providers/models/projectRun`): takes a `@inixiative/signet` `SignetClient` (`Pick<SignetClient, 'post' | 'url'>`), posts `resolveRun` to the Signet server once per preference, advances to the next preference only on a `503` `capacity_unavailable` refusal, and returns bound `revoke`, `signIn` and `hasEnded` handles. `hasEnded` asks the server for the same run again: true when it refuses, so a long-lived host knows to stop and start again; a server that can't be reached is not a refusal. `signIn` answers what the run's agent runs on — Kingdom's gateway with a token that lasts as long as the run, as `access` in the shape `@inixiative/agent-session` takes — and when that ends. Proxied subscriptions (`claude`, `codex`, `gemini`, `grok`) and all API-key runs go through the gateway; a run offered a released login is refused.
- `subscriptionEndpoints` (`@inixiative/integrations/providers/models/subscriptionEndpoints`): the protocol and address a provider's own program uses on a subscription, for a proxy that puts your own login on your own calls. A runtime with no entry (`muse`) can't go through a proxy yet.
- `runtimeForProvider` (`@inixiative/integrations/providers/models/runtimeForProvider`) and `apiKeyProviderForRuntime` (`@inixiative/integrations/providers/models/apiKeyProviderForRuntime`): map between a model provider (`anthropic`/`claude`, `openai`/`codex`, `geminiApi`/`gemini`, `xai`/`grok`, plus protocol fallback for `litellm`) and its agent runtime without conflating providers that share an inference protocol.

## `ApiError` codes

Consumer-handled failures throw `ApiError` from `@inixiative/api-client` with one of these `code` values:

| Category | Codes |
| --- | --- |
| Request and auth validation | `unsupported_operation`, `invalid_request`, `unsupported_authentication` |
| Upstream provider responses | `provider_authentication_expired`, `provider_access_denied`, `provider_not_found`, `provider_rate_limited`, `provider_failed`, `provider_empty_response`, `provider_invalid_response`, `provider_response_too_large`, `provider_unreachable`, `provider_timeout` |
| OAuth exchange and renewal | `code_exchange_failed`, `id_token_invalid`, `renewal_rejected`, `renewal_temporarily_unavailable`, `renewal_outcome_unknown`, `renewal_answer_unreadable`, `renewal_unsupported` |
| Service limits | `too_many_repositories` |

`validateCredentialSecret` is an exception to the snake-case code table above: it throws a `ZodError` when `secret` fails `credentialSecretSchema`, or a status `400` `ApiError` whose `code` is a human-readable sentence when the credential bundle does not match its method or provider requirements.
