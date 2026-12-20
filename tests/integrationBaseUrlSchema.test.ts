import { describe, expect, it } from 'bun:test';
import { archiveConfigurationSchema } from '../src/providers/archive/archiveConfigurationSchema';
import { integrationBaseUrlSchema } from '../src/resources/integrationBaseUrlSchema';

describe('integrationBaseUrlSchema', () => {
  it('parses to the URL as the parser writes it, ending in one slash', () => {
    for (const [raw, stored] of [
      ['https://litellm.example.com', 'https://litellm.example.com/'],
      ['  https://LiteLLM.Example.com:443/tenant/a///  ', 'https://litellm.example.com/tenant/a/'],
      ['http://127.0.0.1:4000', 'http://127.0.0.1:4000/'],
      ['https://litellm.example.com/a/../b', 'https://litellm.example.com/b/'],
      ['https://litellm.example.com/a/%2E%2E/b/./c', 'https://litellm.example.com/b/c/'],
      ['https://litellm.example.com/a\\..\\b', 'https://litellm.example.com/b/'],
    ]) {
      expect(integrationBaseUrlSchema.parse(raw)).toBe(stored);
      expect(integrationBaseUrlSchema.parse(stored)).toBe(stored);
    }
  });

  it('keeps its path when a relative path is joined to it', () => {
    const stored = integrationBaseUrlSchema.parse('https://proxy.example.com/tenant');
    expect(new URL('api/v1/archive/search', stored).href).toBe(
      'https://proxy.example.com/tenant/api/v1/archive/search',
    );
  });

  it('refuses credentials, queries, fragments, other schemes, bad ports and oversized input', () => {
    for (const refused of [
      'ftp://litellm.example.com',
      'litellm.example.com',
      'https://user:pass@litellm.example.com',
      'https://user@litellm.example.com',
      'https://litellm.example.com/?',
      'https://litellm.example.com/?key=value',
      'https://litellm.example.com/#fragment',
      'https://litellm.example.com:99999',
      `https://litellm.example.com/${'a'.repeat(2048)}`,
    ]) {
      expect(integrationBaseUrlSchema.safeParse(refused).success, refused).toBe(false);
    }
  });

  it('parses the Archive configuration url', () => {
    expect(archiveConfigurationSchema.parse({ url: 'https://Archive.example.com/team' })).toEqual({
      url: 'https://archive.example.com/team/',
    });
    expect(archiveConfigurationSchema.safeParse({}).success).toBe(false);
  });
});
