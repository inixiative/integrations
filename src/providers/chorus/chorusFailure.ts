export type ChorusFailure = {
  readonly ok: false;
  readonly failure:
    | 'no_token'
    | 'no_grant'
    | 'timeout'
    | 'unreachable'
    | 'rejected'
    | 'invalid_response';
  readonly message: string;
};
