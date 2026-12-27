import { describe, expect, it } from 'bun:test';
import { refreshTokenRotates } from '../src/catalog/refreshTokenRotates';

describe('refreshTokenRotates', () => {
  it('knows Google keeps its refresh token and the others rotate theirs', () => {
    expect(refreshTokenRotates({ integrationFamily: 'google' })).toBe(false);
    expect(refreshTokenRotates({ provider: 'gemini' })).toBe(false);
    expect(refreshTokenRotates({ provider: 'grok' })).toBe(true);
    expect(refreshTokenRotates({ integrationFamily: 'github' })).toBe(true);
    expect(refreshTokenRotates({ integrationFamily: 'atlassian' })).toBe(true);
  });

  it('assumes a provider rotates unless its definition says otherwise', () => {
    expect(refreshTokenRotates({ provider: 'slack' })).toBe(true);
  });
});
