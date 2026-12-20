import { describe, expect, it } from 'bun:test';
import { integrationConfigurationSchemas } from '../src/resources/integrationConfigurationSchemas';

describe('litellm', () => {
  it('is configured with its base URL', () => {
    const { litellm } = integrationConfigurationSchemas;
    expect(litellm.parse({ url: 'https://LiteLLM.example.com/team' })).toEqual({
      url: 'https://litellm.example.com/team/',
    });
    for (const refused of [{}, { url: 'https://litellm.example.com', extra: true }])
      expect(litellm.safeParse(refused).success, JSON.stringify(refused)).toBe(false);
  });
});
