export type ProviderOperationInput = {
  resource: { kind: string; externalId: string; metadata: unknown };
  configuration: unknown;
  limit: number;
  input: Record<string, unknown>;
};
