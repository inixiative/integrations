import { describe, expect, it } from 'bun:test';
import { findProvider } from '../src/catalog/findProvider';
import { integrationFamilyDefinition } from '../src/catalog/integrationFamilyDefinition';
import { consentReasonSchema } from '../src/credentials/consentReasonSchema';
import { exchangeOauthCode } from '../src/credentials/exchangeOauthCode';
import { refreshProviderCredential } from '../src/credentials/refreshProviderCredential';
import type { RenewalOwner } from '../src/credentials/renewalOwner';
import { validateCredentialSecret } from '../src/credentials/validateCredentialSecret';

const secret = {
  token: 'old-access',
  oauth: {
    refreshToken: 'old-refresh',
    clientId: 'client-id',
    clientSecret: 'client-secret',
    tenantId: Bun.randomUUIDv7(),
  },
};

describe('OAuth refresh transports', () => {
  it('uses fixed endpoints and correct encodings for every refreshing provider', async () => {
    const owners: [RenewalOwner, string, 'form' | 'json'][] = [
      [{ provider: 'slack' }, 'slack.com', 'form'],
      [{ provider: 'teams' }, 'login.microsoftonline.com', 'form'],
      [{ provider: 'linear' }, 'api.linear.app', 'form'],
      [{ provider: 'notion' }, 'api.notion.com', 'json'],
      [{ provider: 'jira' }, 'auth.atlassian.com', 'json'],
      [{ provider: 'confluence' }, 'auth.atlassian.com', 'json'],
      [{ integrationFamily: 'google' }, 'oauth2.googleapis.com', 'form'],
      [{ integrationFamily: 'github' }, 'github.com', 'form'],
      [{ integrationFamily: 'atlassian' }, 'auth.atlassian.com', 'json'],
    ];
    for (const [owner, host, encoding] of owners) {
      const key = 'provider' in owner ? owner.provider : owner.integrationFamily;
      const result = await refreshProviderCredential(
        {
          send: async (request) => {
            expect(new URL(request.url).hostname).toBe(host);
            expect(request.method).toBe('POST');
            expect(request.redirect).toBe('error');
            expect(request.url).not.toContain('old-refresh');
            expect(request.url).not.toContain('client-secret');
            const body =
              encoding === 'json'
                ? await request.json()
                : Object.fromEntries(new URLSearchParams(await request.text()));
            expect(body).toMatchObject({
              grant_type: 'refresh_token',
              refresh_token: 'old-refresh',
            });
            expect(body).not.toHaveProperty('scope');
            if (key === 'notion') {
              expect(request.headers.get('authorization')).toBe(
                `Basic ${btoa('client-id:client-secret')}`,
              );
              expect(request.headers.get('notion-version')).toBe('2026-03-11');
            } else {
              expect(body).toMatchObject({
                client_id: 'client-id',
                client_secret: 'client-secret',
              });
            }
            return Response.json({
              ok: true,
              access_token: 'new-access',
              refresh_token: 'new-refresh',
              expires_in: 3600,
              token_type: key === 'slack' ? 'bot' : 'Bearer',
            });
          },
        },
        { ...owner, secret },
      );
      expect(result.secret.token).toBe('new-access');
      expect(result.secret.oauth?.refreshToken).toBe('new-refresh');
      expect(result.expiresIn).toBe(3600);
    }
  });
  it('retains omitted nonrotating refresh tokens and preserves unknown Notion expiry', async () => {
    for (const owner of [
      { integrationFamily: 'google' },
      { provider: 'teams' },
    ] satisfies RenewalOwner[]) {
      const result = await refreshProviderCredential(
        { send: async () => Response.json({ access_token: 'new', expires_in: 1800 }) },
        { ...owner, secret },
      );
      expect(result.secret.oauth?.refreshToken).toBe('old-refresh');
    }
    const notion = await refreshProviderCredential(
      { send: async () => Response.json({ access_token: 'new', refresh_token: 'new-refresh' }) },
      { provider: 'notion', secret },
    );
    expect(notion.expiresIn).toBeNull();
  });
  it('refreshes a Google family grant with the AuthProvider client and never stores that client', async () => {
    const family = { token: 'old-access', oauth: { refreshToken: 'family-refresh' } };
    const tokenUrl = integrationFamilyDefinition('google')?.oauth?.tokenUrl;
    const result = await refreshProviderCredential(
      {
        app: { clientId: 'app-client', clientSecret: 'app-secret' },
        send: async (request) => {
          expect(request.url).toBe(String(tokenUrl));
          expect(Object.fromEntries(new URLSearchParams(await request.text()))).toMatchObject({
            grant_type: 'refresh_token',
            refresh_token: 'family-refresh',
            client_id: 'app-client',
            client_secret: 'app-secret',
          });
          return Response.json({ access_token: 'fresh', expires_in: 3599 });
        },
      },
      { integrationFamily: 'google', secret: family },
    );
    expect(result.secret).toEqual({ token: 'fresh', oauth: { refreshToken: 'family-refresh' } });
    expect(result.expiresIn).toBe(3599);
    await expect(
      refreshProviderCredential(
        {
          send: async () => {
            throw new Error('must not dispatch');
          },
        },
        { integrationFamily: 'google', secret: family },
      ),
    ).rejects.toThrow('renewal_unsupported');
    for (const key of ['drive', 'gmail', 'githubUser'] as const)
      await expect(
        refreshProviderCredential(
          {
            send: async () => {
              throw new Error('must not dispatch');
            },
          },
          { provider: key, secret },
        ),
      ).rejects.toThrow('renewal_unsupported');
  });
  it("renews a Grok login as its own CLI does: a form with the CLI's public client and no secret", async () => {
    const clientId = findProvider('grok')?.publicClientId;
    const grok = { token: 'old-access', oauth: { refreshToken: 'old-refresh', clientId } };
    expect(validateCredentialSecret('oauth2', grok, 'grok')).toEqual(grok);
    expect(() =>
      validateCredentialSecret(
        'oauth2',
        { token: 'old-access', oauth: { refreshToken: 'old-refresh' } },
        'grok',
      ),
    ).toThrow('OAuth requires the application client ID');
    const answer = { access_token: 'new-access', refresh_token: 'new-refresh', expires_in: 21600 };
    const renewed = await refreshProviderCredential(
      {
        send: async (request) => {
          expect(request.url).toBe('https://auth.x.ai/oauth2/token');
          expect(Object.fromEntries(new URLSearchParams(await request.text()))).toEqual({
            grant_type: 'refresh_token',
            refresh_token: 'old-refresh',
            client_id: String(clientId),
          });
          return Response.json({ ...answer, token_type: 'Bearer' });
        },
      },
      { provider: 'grok', secret: grok },
    );
    expect(renewed).toEqual({
      secret: { token: 'new-access', oauth: { refreshToken: 'new-refresh', clientId } },
      expiresIn: 21600,
    });
    await expect(
      refreshProviderCredential(
        { send: async () => Response.json({ ...answer, refresh_token: undefined }) },
        { provider: 'grok', secret: grok },
      ),
    ).rejects.toThrow('renewal_answer_unreadable');
    await expect(
      refreshProviderCredential(
        { send: async () => Response.json({ error: 'invalid_grant' }, { status: 400 }) },
        { provider: 'grok', secret: grok },
      ),
    ).rejects.toThrow('renewal_rejected');
  });
  it('rejects incomplete rotating responses, unexpected expiry and invalid authentication schemas', async () => {
    await expect(
      refreshProviderCredential(
        { send: async () => Response.json({ ok: true, access_token: 'new', expires_in: 3600 }) },
        { provider: 'slack', secret },
      ),
    ).rejects.toThrow('renewal_answer_unreadable');
    await expect(
      refreshProviderCredential(
        { send: async () => Response.json({ access_token: 'new', expires_in: 3600 }) },
        { integrationFamily: 'github', secret },
      ),
    ).rejects.toThrow('renewal_answer_unreadable');
    await expect(
      refreshProviderCredential(
        { send: async () => Response.json({ access_token: 'new', expires_in: -1 }) },
        { integrationFamily: 'google', secret },
      ),
    ).rejects.toThrow('renewal_answer_unreadable');
    expect(() => validateCredentialSecret('bearer', secret, 'slack')).toThrow();
    expect(() => validateCredentialSecret('oauth2', { token: 'only-access' }, 'slack')).toThrow();
    expect(() =>
      validateCredentialSecret(
        'oauth2',
        { token: 'access', oauth: { refreshToken: 'refresh' } },
        'slack',
      ),
    ).toThrow('OAuth requires the application client ID and secret');
    // Antigravity's own program renews its login; nobody else holds that program's client.
    const antigravity = { token: 'access', oauth: { refreshToken: 'refresh' } };
    expect(validateCredentialSecret('oauth2', antigravity, 'gemini')).toEqual(antigravity);
    expect(() => validateCredentialSecret('oauth2', { token: 'access' }, 'gemini')).toThrow();
    await expect(
      refreshProviderCredential(
        {
          send: async () => {
            throw new Error('must not dispatch');
          },
        },
        { provider: 'gemini', secret: antigravity },
      ),
    ).rejects.toThrow('renewal_unsupported');
    const renewedByProgram = await refreshProviderCredential(
      {
        send: async () => {
          throw new Error('must not dispatch');
        },
        refreshWithOwnProgram: async (given) => {
          expect(given).toEqual({ provider: 'gemini', secret: antigravity });
          return {
            secret: { token: 'fresh', oauth: { refreshToken: 'refresh' } },
            expiresIn: 3600,
          };
        },
      },
      { provider: 'gemini', secret: antigravity },
    );
    expect(renewedByProgram).toEqual({
      secret: { token: 'fresh', oauth: { refreshToken: 'refresh' } },
      expiresIn: 3600,
    });
    expect(() =>
      validateCredentialSecret(
        'oauth2',
        { ...secret, oauth: { ...secret.oauth, tenantId: undefined } },
        'teams',
      ),
    ).toThrow();
    await expect(
      refreshProviderCredential(
        {
          send: async () => {
            throw new Error('must not dispatch');
          },
        },
        {
          provider: 'teams',
          secret: { ...secret, oauth: { ...secret.oauth, tenantId: 'evil.example/token' } },
        },
      ),
    ).rejects.toThrow();
  });
  it('normalizes provider errors and bounds response reads without revealing authentication material', async () => {
    for (const status of [400, 401, 403])
      await expect(
        refreshProviderCredential(
          { send: async () => new Response('client-secret', { status }) },
          { integrationFamily: 'google', secret },
        ),
      ).rejects.toThrow('renewal_rejected');
    for (const status of [429, 500])
      await expect(
        refreshProviderCredential(
          { send: async () => new Response('client-secret', { status }) },
          { integrationFamily: 'google', secret },
        ),
      ).rejects.toThrow('renewal_temporarily_unavailable');
    await expect(
      refreshProviderCredential(
        { send: async () => Response.json({ ok: false, error: 'invalid_refresh_token' }) },
        { provider: 'slack', secret },
      ),
    ).rejects.toThrow('renewal_rejected');
    await expect(
      refreshProviderCredential(
        {
          send: async () => {
            throw new Error('client-secret');
          },
        },
        { integrationFamily: 'google', secret },
      ),
    ).rejects.toThrow('renewal_outcome_unknown');
    await expect(
      refreshProviderCredential(
        {
          send: async (request) =>
            new Promise((_, reject) =>
              request.signal.addEventListener('abort', () => reject(request.signal.reason)),
            ),
        },
        { integrationFamily: 'google', secret },
        { timeoutMs: 25 },
      ),
    ).rejects.toThrow('renewal_outcome_unknown');
    await expect(
      exchangeOauthCode(
        {
          app: { clientId: 'app-client', clientSecret: 'app-secret' },
          send: async (request) =>
            new Promise((_, reject) =>
              request.signal.addEventListener('abort', () => reject(request.signal.reason)),
            ),
        },
        { integrationFamily: 'google', code: 'oauth-code' },
        { timeoutMs: 25 },
      ),
    ).rejects.toMatchObject({ code: 'provider_timeout', status: 502 });
    expect(consentReasonSchema.safeParse('provider_timeout').success).toBe(true);
    await expect(
      refreshProviderCredential(
        { send: async () => new Response('x'.repeat(128 * 1024 + 1)) },
        { integrationFamily: 'google', secret },
      ),
    ).rejects.toThrow('renewal_answer_unreadable');
    await expect(
      refreshProviderCredential(
        {
          send: async () =>
            Response.json({ access_token: 'new', expires_in: 60, padding: 'x'.repeat(128 * 1024) }),
        },
        { integrationFamily: 'google', secret },
      ),
    ).rejects.toThrow('renewal_answer_unreadable');
  });
});
