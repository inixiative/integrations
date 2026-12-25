import { describe, expect, test } from 'bun:test';
import { readProviderLimits } from '../src/utils/readProviderLimits';

const now = Date.parse('2026-10-08T12:00:00Z');

describe('readProviderLimits', () => {
  test('Anthropic headers become used percentages with absolute resets', () => {
    const observation = readProviderLimits(
      'messages',
      new Headers({
        'anthropic-ratelimit-requests-limit': '1000',
        'anthropic-ratelimit-requests-remaining': '250',
        'anthropic-ratelimit-requests-reset': '2026-10-08T12:05:00Z',
        'anthropic-ratelimit-tokens-limit': '80000',
        'anthropic-ratelimit-tokens-remaining': '80000',
      }),
      200,
      now,
    );
    expect(observation).toEqual({
      rateLimited: false,
      retryAfterMs: null,
      windows: [
        { id: 'requests', usedPercent: 75, resetsAt: Date.parse('2026-10-08T12:05:00Z') },
        { id: 'tokens', usedPercent: 0, resetsAt: null },
      ],
    });
  });

  test('OpenAI headers become used percentages with durations resolved against now', () => {
    const observation = readProviderLimits(
      'responses',
      new Headers({
        'x-ratelimit-limit-requests': '500',
        'x-ratelimit-remaining-requests': '100',
        'x-ratelimit-reset-requests': '6m0s',
        'x-ratelimit-limit-tokens': '10000',
        'x-ratelimit-remaining-tokens': '9000',
        'x-ratelimit-reset-tokens': '120ms',
      }),
      200,
      now,
    );
    expect(observation).toEqual({
      rateLimited: false,
      retryAfterMs: null,
      windows: [
        { id: 'requests', usedPercent: 80, resetsAt: now + 360_000 },
        { id: 'tokens', usedPercent: 10, resetsAt: now + 120 },
      ],
    });
  });

  test("a subscription's windows are read under the ids agents report them with", () => {
    const claude = readProviderLimits(
      'messages',
      new Headers({
        'anthropic-ratelimit-unified-status': 'allowed',
        'anthropic-ratelimit-unified-5h-utilization': '0.25',
        'anthropic-ratelimit-unified-5h-reset': '1791468000',
        'anthropic-ratelimit-unified-7d-utilization': '1.04',
        'anthropic-ratelimit-unified-7d-reset': 'soon',
      }),
      200,
      now,
    );
    expect(claude?.windows).toEqual([
      { id: 'five_hour', usedPercent: 25, resetsAt: 1791468000000, windowMinutes: 300 },
      { id: 'seven_day', usedPercent: 100, resetsAt: null, windowMinutes: 10_080 },
    ]);
    const codex = readProviderLimits(
      'responses',
      new Headers({
        'x-codex-primary-used-percent': '12.5',
        'x-codex-primary-reset-at': '1791468000',
        'x-codex-secondary-used-percent': '-1',
      }),
      200,
      now,
    );
    expect(codex?.windows).toEqual([{ id: 'primary', usedPercent: 12.5, resetsAt: 1791468000000 }]);
  });

  test('a ChatGPT plan with only a weekly limit sends it first, and an empty second window', () => {
    const reading = readProviderLimits(
      'responses',
      new Headers({
        'x-codex-primary-used-percent': '41',
        'x-codex-primary-reset-at': '1798321815',
        'x-codex-primary-window-minutes': '10080',
        'x-codex-secondary-used-percent': '0',
        'x-codex-secondary-reset-at': '',
        'x-codex-secondary-window-minutes': '0',
      }),
      200,
      now,
    );
    expect(reading?.windows).toEqual([
      { id: 'primary', usedPercent: 41, resetsAt: 1798321815000, windowMinutes: 10_080 },
    ]);
  });

  test('429 is rate-limited even with no usable limit headers', () => {
    expect(readProviderLimits('messages', new Headers(), 429, now)).toEqual({
      rateLimited: true,
      retryAfterMs: null,
      windows: [],
    });
    expect(readProviderLimits('messages', new Headers(), 200, now)).toBeNull();
  });

  test('unusable or hostile header values are dropped rather than guessed', () => {
    const unusable: Record<string, string>[] = [
      { 'anthropic-ratelimit-requests-limit': '0', 'anthropic-ratelimit-requests-remaining': '0' },
      {
        'anthropic-ratelimit-requests-limit': 'lots',
        'anthropic-ratelimit-requests-remaining': '1',
      },
      { 'anthropic-ratelimit-requests-limit': '10' },
      {
        'anthropic-ratelimit-requests-limit': '10',
        'anthropic-ratelimit-requests-remaining': '-5',
      },
      { 'anthropic-ratelimit-requests-limit': '10', 'anthropic-ratelimit-requests-remaining': '' },
    ];
    for (const headers of unusable)
      expect(readProviderLimits('messages', new Headers(headers), 200, now)).toBeNull();
  });

  test('remaining above the limit clamps rather than reporting negative use', () => {
    expect(
      readProviderLimits(
        'messages',
        new Headers({
          'anthropic-ratelimit-requests-limit': '10',
          'anthropic-ratelimit-requests-remaining': '99',
        }),
        200,
        now,
      )?.windows[0],
    ).toEqual({ id: 'requests', usedPercent: 0, resetsAt: null });
  });

  test('an unparseable reset leaves the window usable with no reset', () => {
    expect(
      readProviderLimits(
        'responses',
        new Headers({
          'x-ratelimit-limit-requests': '10',
          'x-ratelimit-remaining-requests': '5',
          'x-ratelimit-reset-requests': 'soon',
        }),
        200,
        now,
      )?.windows[0],
    ).toEqual({ id: 'requests', usedPercent: 50, resetsAt: null });
  });

  test('retry-after becomes a floor on the wait, in seconds or as an instant', () => {
    const seconds = readProviderLimits('messages', new Headers({ 'retry-after': '30' }), 429, now);
    expect(seconds).toEqual({ rateLimited: true, retryAfterMs: 30_000, windows: [] });
    const instant = readProviderLimits(
      'messages',
      new Headers({ 'retry-after': new Date(now + 45_000).toUTCString() }),
      429,
      now,
    );
    expect(instant?.retryAfterMs).toBe(45_000);
    const past = readProviderLimits('messages', new Headers({ 'retry-after': '-5' }), 429, now);
    expect(past?.retryAfterMs).toBe(0);
    const nonsense = readProviderLimits(
      'messages',
      new Headers({ 'retry-after': 'tomorrow' }),
      429,
      now,
    );
    expect(nonsense?.retryAfterMs).toBeNull();
  });

  test('a fractional reset rounds rather than throwing out of the schema', () => {
    expect(
      readProviderLimits(
        'responses',
        new Headers({
          'x-ratelimit-limit-requests': '10',
          'x-ratelimit-remaining-requests': '5',
          'x-ratelimit-reset-requests': '1.5005s',
        }),
        200,
        now,
      )?.windows[0]?.resetsAt,
    ).toBe(Math.round(now + 1500.5));
  });

  test('retry-after is ignored when the response is not rate limited', () => {
    expect(
      readProviderLimits(
        'messages',
        new Headers({
          'retry-after': '30',
          'anthropic-ratelimit-requests-limit': '10',
          'anthropic-ratelimit-requests-remaining': '5',
        }),
        200,
        now,
      )?.retryAfterMs,
    ).toBeNull();
  });

  test('generateContent reports 429 and retry-after without reading other provider window headers', () => {
    expect(
      readProviderLimits('generateContent', new Headers({ 'retry-after': '15' }), 429, now),
    ).toEqual({
      rateLimited: true,
      retryAfterMs: 15_000,
      windows: [],
    });
    expect(readProviderLimits('generateContent', new Headers(), 429, now)).toEqual({
      rateLimited: true,
      retryAfterMs: null,
      windows: [],
    });
    expect(
      readProviderLimits(
        'generateContent',
        new Headers({
          'x-ratelimit-limit-requests': '100',
          'x-ratelimit-remaining-requests': '10',
        }),
        200,
        now,
      ),
    ).toBeNull();
  });
});
