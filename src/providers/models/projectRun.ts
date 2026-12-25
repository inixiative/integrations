import { type SignetClient, SignetHttpError } from '@inixiative/signet';
import { z } from 'zod';
import type { SubscriptionRuntime } from '../../contracts';
import type { modelPreferenceSchema } from './contracts';
import { subscriptionEndpoints } from './subscriptionEndpoints';

export class InvalidProjectRun extends Error {
  constructor() {
    super('Kingdom did not authorize this project run');
  }
}

export type ProjectRunPreference = z.infer<typeof modelPreferenceSchema> & {
  resources?: readonly { id: string; integrationId: string }[];
};

const RELEASE_PATH = '/api/v1/access/releaseSubscription';
const gatewayPath = (id: string, runtime: SubscriptionRuntime) =>
  `/api/v1/access/gateway/${id}${runtime === 'codex' ? '/v1' : ''}`;

/** Where Kingdom sends a run: through its gateway, except on a subscription that can't go through a proxy yet. */
export const runGatewayPath = (
  id: string,
  runtime: SubscriptionRuntime,
  authentication: 'subscription' | 'api-key',
) =>
  authentication === 'subscription' && !subscriptionEndpoints[runtime]
    ? RELEASE_PATH
    : gatewayPath(id, runtime);

/** Resolve once per operation. Only a confirmed refusal before dispatch can advance a preference. */
export async function resolveProjectRun(
  client: Pick<SignetClient, 'post' | 'url'>,
  {
    projectId,
    enrollmentId,
    preferences,
    minRemainingMs = 0,
  }: {
    projectId: string;
    enrollmentId: string;
    preferences: readonly ProjectRunPreference[];
    minRemainingMs?: number;
  },
) {
  for (const [index, { resources, ...choice }] of preferences.entries()) {
    const runId = Bun.randomUUIDv7();
    const selection = {
      projectId,
      ...choice,
      ...(resources ? { capacityIds: resources.map((r) => r.id) } : {}),
    };
    let envelope: unknown;
    try {
      envelope = await client.post('resolveRun', { runId, selection });
    } catch (error) {
      if (
        index + 1 < preferences.length &&
        error instanceof SignetHttpError &&
        error.status === 503 &&
        error.refusal === 'capacity_unavailable'
      )
        continue;
      throw error;
    }
    // Only revoke a binding that belongs to this request and enrollment.
    const identity = z
      .object({
        id: z.uuid(),
        signetEnrollmentId: z.literal(enrollmentId),
        runId: z.literal(runId),
      })
      .safeParse(envelope);
    if (!identity.success) throw new InvalidProjectRun();
    const { id } = identity.data;
    const revoke = async () => {
      await client.post('revokeRun', { bindingId: id });
    };
    const { model, runtime, effort, authentication, integrationIds } = choice;
    const future = z.iso.datetime().refine((v) => Date.parse(v) > Date.now() + minRemainingMs);
    const parsed = z
      .object({
        integrationId: z.uuid().refine((v) => integrationIds.includes(v)),
        capacityId: z.uuid(),
        model: z.literal(model),
        runtime: z.literal(runtime),
        effort: z.literal(effort),
        authentication: z.literal(authentication),
        expiresAt: future,
        // why: Kingdom decides, so a login that moves to the proxy needs no new host
        gatewayPath: z.enum([
          gatewayPath(id, runtime),
          ...(authentication === 'subscription' && runtime === 'gemini' ? [RELEASE_PATH] : []),
        ]),
      })
      .refine(
        (b) =>
          !resources ||
          resources.some((r) => r.id === b.capacityId && r.integrationId === b.integrationId),
      )
      .safeParse(envelope);
    if (!parsed.success) {
      await revoke();
      throw new InvalidProjectRun();
    }
    const binding = parsed.data;
    const isLoginReleased = binding.gatewayPath === RELEASE_PATH;
    const deadline = (expiresAt: string | null) =>
      Math.min(Date.parse(binding.expiresAt), expiresAt ? Date.parse(expiresAt) : Infinity);
    const releasedLogin = async () => {
      const { accessToken, expiresAt } = z
        .object({
          bindingId: z.literal(id),
          runtime: z.literal('gemini'),
          integrationId: z.literal(binding.integrationId),
          capacityId: z.literal(binding.capacityId),
          accessToken: z.string().regex(/^[^\s\0]{1,16000}$/),
          expiresAt: future.nullable(),
        })
        .parse(await client.post('releaseSubscription', { bindingId: id }));
      // why: the Antigravity CLI renews from the refresh token on the host; that is the stored token.
      return {
        access: { runtime: 'gemini' as const, refreshToken: accessToken },
        expiresAt: deadline(expiresAt),
      };
    };
    const gatewayToken = async () => {
      const { secret, expiresAt } = z
        .object({ secret: z.string().regex(/^kingdom_run_[\w-]{43}$/), expiresAt: future })
        .parse(await client.post('renewRun', { bindingId: id }));
      const gateway = { url: client.url + binding.gatewayPath, token: secret };
      return { access: { runtime, authentication, gateway }, expiresAt: deadline(expiresAt) };
    };
    /** What the run's agent signs in with. Asking again ends the token it had. */
    const signIn = () =>
      (isLoginReleased ? releasedLogin() : gatewayToken()).catch((error: unknown) => {
        throw error instanceof z.ZodError ? new InvalidProjectRun() : error;
      });
    /** Whether Kingdom has ended the run: it was revoked, or its login or Signet left the project. After any other failure to ask, no. */
    const hasEnded = () =>
      client.post('resolveRun', { runId, selection }).then(
        () => false,
        (error: unknown) => error instanceof SignetHttpError && [401, 403].includes(error.status),
      );
    return { id, runId, choice, binding, isLoginReleased, revoke, signIn, hasEnded };
  }
  throw Error('Missing project model preferences');
}

/** What `signIn` answers: `@inixiative/agent-session` starts an agent on its `access`. */
export type ProjectRunSignIn = Awaited<
  ReturnType<Awaited<ReturnType<typeof resolveProjectRun>>['signIn']>
>;
