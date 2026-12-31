import { describe, expect, it } from 'bun:test';
import { ApiError } from '@inixiative/api-client';
import { oauthConfigOf } from '../src/catalog/oauthConfigOf';
import { buildOauthAuthorizeUrl } from '../src/credentials/buildOauthAuthorizeUrl';
import { exchangeOauthCode } from '../src/credentials/exchangeOauthCode';

describe('oauthConfigOf & buildOauthAuthorizeUrl', () => {
  it('resolves OAuth endpoints for both families and standalone providers', () => {
    expect(oauthConfigOf({ integrationFamily: 'google' })?.authorizeUrl).toBe(
      'https://accounts.google.com/o/oauth2/v2/auth',
    );
    expect(oauthConfigOf({ provider: 'gmail' })?.tokenUrl).toBe(
      'https://oauth2.googleapis.com/token',
    );
    expect(oauthConfigOf({ provider: 'linear' })?.authorizeUrl).toBe(
      'https://linear.app/oauth/authorize',
    );
    expect(oauthConfigOf({ provider: 'slack' })?.tokenUrl).toBe(
      'https://slack.com/api/oauth.v2.access',
    );
  });

  it('builds Linear and Slack authorize URLs with comma-separated scopes and PKCE', () => {
    const linearUrl = new URL(
      buildOauthAuthorizeUrl({
        provider: 'linear',
        clientId: 'lin-client',
        redirectUri: 'https://app.example.com/oauth/callback',
        state: 'state-123',
        codeChallenge: 'challenge-abc',
      }),
    );
    expect(linearUrl.origin + linearUrl.pathname).toBe('https://linear.app/oauth/authorize');
    expect(linearUrl.searchParams.get('client_id')).toBe('lin-client');
    expect(linearUrl.searchParams.get('scope')).toBe('read');
    expect(linearUrl.searchParams.get('code_challenge')).toBe('challenge-abc');
    expect(linearUrl.searchParams.get('code_challenge_method')).toBe('S256');

    const slackUrl = new URL(
      buildOauthAuthorizeUrl({
        provider: 'slack',
        clientId: 'slack-client',
        redirectUri: 'https://app.example.com/oauth/callback',
        state: 'state-456',
      }),
    );
    expect(slackUrl.origin + slackUrl.pathname).toBe('https://slack.com/oauth/v2/authorize');
    expect(slackUrl.searchParams.get('scope')).toBe(
      'channels:read,groups:read,channels:history,groups:history',
    );
  });

  it('exchanges OAuth codes for standalone Linear & Slack providers and rejects Slack ok:false', async () => {
    const linearResult = await exchangeOauthCode(
      {
        app: { clientId: 'lin-id', clientSecret: 'lin-sec' },
        send: async (request) => {
          expect(request.url).toBe('https://api.linear.app/oauth/token');
          const fields = Object.fromEntries(new URLSearchParams(await request.text()));
          expect(fields).toMatchObject({
            grant_type: 'authorization_code',
            code: 'code-1',
            client_id: 'lin-id',
            client_secret: 'lin-sec',
            code_verifier: 'verifier-1',
          });
          return Response.json({
            access_token: 'lin-access',
            refresh_token: 'lin-refresh',
            expires_in: 3600,
            scope: 'read',
          });
        },
      },
      {
        provider: 'linear',
        code: 'code-1',
        codeVerifier: 'verifier-1',
        redirectUri: 'https://app.example.com/oauth/callback',
      },
    );
    expect(linearResult).toMatchObject({
      accessToken: 'lin-access',
      refreshToken: 'lin-refresh',
      expiresIn: 3600,
      scopes: ['read'],
    });

    await expect(
      exchangeOauthCode(
        {
          app: { clientId: 'sl-id', clientSecret: 'sl-sec' },
          send: async () => Response.json({ ok: false, error: 'invalid_code' }),
        },
        { provider: 'slack', code: 'bad-code' },
      ),
    ).rejects.toBeInstanceOf(ApiError);
  });
});
