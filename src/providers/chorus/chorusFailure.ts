export type ChorusFailure = {
  readonly ok: false;
  readonly failure: 'no-token' | 'timeout' | 'unreachable' | 'rejected' | 'invalid-response';
  readonly message: string;
};
