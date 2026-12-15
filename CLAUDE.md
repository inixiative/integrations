# Working in @inixiative/integrations

This package says what each integration can do and holds the code that reaches it. It decides nothing about who may use an integration: that is Kingdom's permission system. It is public and MIT, so nothing private to a product goes in it.

Read [docs/ADDING-A-PROVIDER.md](docs/ADDING-A-PROVIDER.md) before adding or changing a provider, and [docs/USING.md](docs/USING.md) for how consumers call it.

## Rules

- **One named export per file**, and the file is named after it (`fetchSlackIdentity.ts`, type `LinearClient` in `linearClient.ts`). `src/contracts.ts` (and each provider's `src/providers/<provider>/contracts.ts`) holds wire contracts and `src/index.ts` is the one barrel. Private helpers stay unexported in the file that uses them; a helper two files need gets its own file.
- **The code for calling an API is `@inixiative/api-client`.** Operations, batches, auth strategies, the request, send, read, error, rate-limit, pagination and GraphQL code live there, shared with `@inixiative/infra`. Nothing here rebuilds it; a gap is fixed there, as a pull request for Aron.
- **Every provider call is an atomic operation** (R-2026-11-29-02): one request, made with `makeApiOperation` (or `makeApiBatchOperation`), called `(client, input, options?)`.
  - `client` is `{ baseUrl, auth?, send? }`. `baseUrl` is the provider's `apiBaseUrl`, one constant per provider (`<provider>ApiBaseUrl.ts`); `auth` is an `ApiAuth`, built from a stored credential by `credentialAuth` (`credentials/credentialAuth.ts`) or, for a GitHub App, by `githubAppAuth`; `send` is the transport (fetch, a recorder, a test double).
  - `input` is parsed by the operation's own schema. A catalog operation's input is the `ProviderOperationInput` envelope (`{ resource, configuration, limit, input }`), built by `providerOperationInputSchema` from the per-provider resource and configuration schemas, so the request comes from the stored resource, never from ids a caller supplies. An operation that serves several providers (GitHub's organization and user) names them all. Every non-GitHub operation sends `acceptJsonHeaders`.
  - `options` are api-client's (`auth`, `logger`, `retry`, `signal`, `timeoutMs`). No hand-built `Authorization` header anywhere: auth is the strategy, and a provider's other required headers (GitHub's `Accept` and API version, `Notion-Version`) are in that operation's `toRequest`.
- **Compositions are services.** Walking a list, or running several operations in order, is a plain function in `providers/<provider>/services/`, over one list operation per page and api-client's walkers. A service is never in the catalog or the registry.
- **A request never leaves its provider's base URL.** Operations name relative paths with `:params`, which api-client encodes and checks.
- **Errors a consumer handles are `ApiError`** (from `@inixiative/api-client`) with one of the existing codes. Do not invent a code without a consumer that maps it.
- **The catalog is generated from the operations.** `providerSchema` in `contracts.ts` lists every provider, and `providerOperations` (`operations/providerOperations.ts`) is exhaustive over it, so a new provider without an entry fails to compile. A provider's catalog `operations` are `catalogOperations(<provider>Operations)` (each operation's `key` and its public `meta`: `name`, `resourceKind`, `requiredScopes`), plus the events and the leaves reached outside this package (our own apps' operations, inference, subscriptions). Operation keys and resource kinds for our own apps live in their `providers/<provider>/contracts.ts` beside the provider; reference them, do not restate them.
- **No permissions here.** Which resource a caller may reach is Kingdom's decision; the package only checks that the input is well formed for the operation.
- **No comments** except a rare one-line `// why:` where the code cannot show a constraint.
- **Flat control flow:** early returns, no nested `if`/`else`.
- **Relative imports**, no `any`, no backwards-compatibility aliases.
- **No product names in behaviour.** A label, user agent or webhook name a consumer cares about is an argument.

## Layout

```
src/
  contracts.ts            provider enum, definition and credential types
  catalog/                providers.ts (the ordered list), catalogOperations and the helpers that read it
  operations/             providerOperations (the registry), providerOperationOrThrow, providerOperationInputSchema, ProviderOperationInput, ProviderOperationSet
  credentials/            credentialAuth, code exchange, renewal, minting, credential checks
  resources/              identifier, metadata and configuration schemas per provider
  integrationFamilies/    <family>IntegrationFamily.ts: one consent shared by several providers, never a provider itself
  providers/<provider>/
    <provider>Provider.ts       the definition the catalog lists
    <provider>Operations.ts     its catalog operations, keyed by key (defineApiOperations)
    <provider>Pagination.ts     strategy and key names, if it has lists
    auth/                       identity, installs, authorize URLs, token operations
    events/                     signature checks, normalizers, webhook operations
    models/<model>/             one resource kind: its model object and its operations
    services/                   compositions over the operations: list walks, several calls in order
  utils/                  what only a provider catalog needs: inference limits, cooldown, signature and schema helpers
```

Only `contracts.ts` and `index.ts` sit at the top of `src/`. A provider definition is composed from its operations and model objects (`slackChannel`, `linearTeam`, `githubRepository`).

## Checks

```bash
bun run check:all   # typecheck, lint, tests
```

Tests stub the provider through `send`; nothing in the suite reaches the network. After changing a definition, the serialized `providers` list is the contract Kingdom renders, so say in the PR what changed in it.

## Releases

Published to npm as source (`exports` maps every file under `src/` to a subpath). Moving or renaming a file is a breaking change for consumers that import that path: Kingdom and template import by subpath.
