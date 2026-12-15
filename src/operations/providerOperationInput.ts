export type ProviderOperationInput = {
  resource: { kind: string; externalId: string; metadata: unknown };
  configuration: unknown;
  subjectId?: string;
  limit: number;
  input: Record<string, unknown>;
};
