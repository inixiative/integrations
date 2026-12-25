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
  client: Pick<SignetClient, 'post'>,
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
    const renew = async () => {
      if (isLoginReleased) throw new InvalidProjectRun();
      const token = z
        .object({ secret: z.string().regex(/^kingdom_run_[\w-]{43}$/), expiresAt: future })
        .safeParse(await client.post('renewRun', { bindingId: id }));
      if (!token.success) throw new InvalidProjectRun();
      return { secret: token.data.secret, expiresAt: deadline(token.data.expiresAt) };
    };
    const releaseSubscription = async () => {
      if (!isLoginReleased) throw new InvalidProjectRun();
      const result = z
        .object({
          bindingId: z.literal(id),
          runtime: z.literal(runtime),
          integrationId: z.literal(binding.integrationId),
          capacityId: z.literal(binding.capacityId),
          accessToken: z.string().regex(/^[^\s\0]{1,16000}$/),
          expiresAt: future.nullable(),
        })
        .safeParse(await client.post('releaseSubscription', { bindingId: id }));
      if (!result.success) throw new InvalidProjectRun();
      // why: the Antigravity CLI renews from the refresh token on the host; that is the stored token.
      return {
        runtime: 'gemini',
        refreshToken: result.data.accessToken,
        expiresAt: deadline(result.data.expiresAt),
      } as const;
    };
    return { id, runId, choice, binding, isLoginReleased, revoke, renew, releaseSubscription };
  }
  throw Error('Missing project model preferences');
}
