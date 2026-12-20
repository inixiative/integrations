export type ChorusFailure = {
  readonly ok: false;
  readonly failure: 'no_token' | 'timeout' | 'unreachable' | 'rejected' | 'invalid_response';
  readonly message: string;
};
