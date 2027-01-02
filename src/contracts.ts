import { type IntegrationEvent, operationKeySchema } from '@inixiative/signet/contracts';
import { z } from 'zod';

export const providerResourceLimit = 1000;

export const inferenceProtocolSchema = z.enum(['messages', 'responses', 'generateContent']);
export type InferenceProtocol = z.infer<typeof inferenceProtocolSchema>;

export const subscriptionRuntimeSchema = z.enum(['claude', 'codex', 'muse', 'gemini', 'grok']);
export type SubscriptionRuntime = z.infer<typeof subscriptionRuntimeSchema>;

const secretValue = z
  .string()
  .min(1)
  .max(16000)
  .regex(/^[^\r\n]+$/);
export const credentialSecretSchema = z.strictObject({
  token: secretValue,
  oauth: z
    .strictObject({
      refreshToken: secretValue,
      clientId: secretValue.optional(),
      clientSecret: secretValue.optional(),
      tenantId: z.uuid().optional(),
      idToken: secretValue.optional(),
    })
    .optional(),
  clientCredentials: z
    .strictObject({
      clientId: secretValue.optional(),
      clientSecret: secretValue.optional(),
      subjectId: secretValue.optional(),
    })
    .optional(),
});
export type CredentialSecret = z.infer<typeof credentialSecretSchema>;
export const credentialMethodSchema = z.enum(['bearer', 'apiKey', 'oauth2', 'clientCredentials']);
export type CredentialMethod = z.infer<typeof credentialMethodSchema>;
export const renewableCredentialMethods: string[] = credentialMethodSchema.extract([
  'oauth2',
  'clientCredentials',
]).options;
export const isRenewableMethod = (method: string) => renewableCredentialMethods.includes(method);
export const authMethodSchema = z.enum([...credentialMethodSchema.options, 'integrationFamily']);
export type AuthMethod = z.infer<typeof authMethodSchema>;

export const catalogOperationSchema = z.object({
  key: operationKeySchema,
  name: z.string(),
  resourceKind: z.string(),
  requiredScopes: z.array(z.string()),
});
export const providerSchema = z.enum([
  'slack',
  'discord',
  'teams',
  'linear',
  'notion',
  'jira',
  'gmail',
  'drive',
  'confluence',
  'anthropic',
  'openai',
  'geminiApi',
  'xai',
  'litellm',
  'archive',
  'githubOrganization',
  'githubUser',
  'foundry',
  'kcp',
  'oracle',
  'chorus',
  'railway',
  'render',
  'claude',
  'codex',
  'gemini',
  'grok',
  'muse',
]);
export const integrationFamilySchema = z.enum(['google', 'github', 'atlassian', 'inixiative']);
export type IntegrationFamily = z.infer<typeof integrationFamilySchema>;
export const oauthEndpointsSchema = z.object({
  authorizeUrl: z.url(),
  tokenUrl: z.url(),
  refreshTokenRotates: z.boolean(),
  scopeSeparator: z.enum([' ', ',']).optional(),
});
export type OAuthEndpoints = z.infer<typeof oauthEndpointsSchema>;

export const integrationFamilyDefinitionSchema = z
  .object({
    key: integrationFamilySchema,
    name: z.string(),
    documentationUrl: z.url(),
    authMethods: z.array(credentialMethodSchema),
    oauth: oauthEndpointsSchema.optional(),
  })
  .refine((definition) => !definition.authMethods.includes('oauth2') || definition.oauth, {
    message: 'an integration family with oauth2 auth needs its OAuth endpoints',
  });
export type IntegrationFamilyDefinition = z.infer<typeof integrationFamilyDefinitionSchema>;
export const providerDeliverySchema = z.enum(['installationSocket', 'kingdom']);
export type ProviderDelivery = z.infer<typeof providerDeliverySchema>;

export const providerDefinitionSchema = z
  .object({
    key: providerSchema,
    name: z.string(),
    documentationUrl: z.url(),
    authMethods: z.array(authMethodSchema),
    apiBaseUrl: z.url({ protocol: /^https$/ }).optional(),
    operations: z.array(catalogOperationSchema),
    inbound: z.boolean().optional(),
    delivery: providerDeliverySchema.optional(),
    subscription: z.boolean().optional(),
    inferenceProtocols: z.array(inferenceProtocolSchema).min(1).optional(),
    integrationFamily: integrationFamilySchema.optional(),
    oauth: oauthEndpointsSchema.optional(),
    oauthScopes: z.array(z.string()).optional(),
    refreshTokenRotates: z.boolean().optional(),
    renewedByOwnProgram: z.boolean().optional(),
    /** The provider's own CLI's OAuth client, which has no secret: a renewal is the one that CLI would make. */
    publicClientId: z.string().optional(),
  })
  .refine(
    (definition) =>
      !definition.authMethods.includes('integrationFamily') || definition.integrationFamily,
    { message: 'integrationFamily auth needs the provider to name its integrationFamily' },
  )
  .refine(
    (definition) =>
      Boolean(definition.inferenceProtocols) ===
      definition.operations.some((operation) => operation.key === 'inference.create'),
    {
      message: 'a provider names its inferenceProtocols exactly when it declares inference.create',
    },
  );
export type Provider = z.infer<typeof providerSchema>;
export type OAuthClient = { clientId: string; clientSecret: string };
export type SigningClient = OAuthClient & { appId: string; privateKey: string };
export * from './providers/archive/contracts';
export * from './providers/chorus/contracts';
export * from './providers/foundry/contracts';
export * from './providers/github/contracts';
export * from './providers/kcp/contracts';
export * from './providers/models/contracts';
export * from './providers/oracle/contracts';
export * from './providers/relayedContracts';

export type ProviderDefinition = z.infer<typeof providerDefinitionSchema> & {
  eventResourceExternalId?: (event: Pick<IntegrationEvent, 'scope' | 'payload'>) => string | null;
  syncedResourceKinds?: string[];
  holderHandleKinds?: string[];
};
