import type {
  AccessRequestInput,
  ParsedSignetDescription,
  SignetRequestOptions,
} from '@inixiative/signet';

export type SignetAccessHandle = {
  readonly signetId: string;
  describe(options?: SignetRequestOptions): Promise<ParsedSignetDescription>;
  execute(
    request: Omit<AccessRequestInput, 'requestId' | 'signetId'>,
    options?: SignetRequestOptions,
  ): Promise<{ executionId: string; result: unknown }>;
};
