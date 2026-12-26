import { expect, test } from 'bun:test';
import { readAntigravityWindows } from '../src/utils/readAntigravityWindows';

const weekly = {
  bucketId: 'gemini-weekly',
  displayName: 'Weekly Limit Remaining',
  window: 'weekly',
  resetTime: '2026-12-27T17:24:51Z',
  remainingFraction: 0.6358548,
};
const fiveHour = {
  bucketId: 'gemini-5h',
  displayName: 'Five Hour Limit Remaining',
  window: '5h',
  remainingFraction: 1,
};
const otherModels = { ...weekly, bucketId: '3p-weekly', remainingFraction: 0.42992997 };

test("Google's own limits are read under the ids agents report them with", () => {
  const summary = {
    groups: [
      { buckets: [weekly, fiveHour], displayName: 'Gemini Models' },
      { buckets: [otherModels], displayName: 'Claude and GPT models' },
    ],
  };
  expect(readAntigravityWindows(summary)).toEqual([
    {
      id: 'weekly',
      windowMinutes: 10_080,
      usedPercent: 36.41452,
      resetsAt: Date.parse('2026-12-27T17:24:51Z'),
    },
    { id: 'five_hour', windowMinutes: 300, usedPercent: 0, resetsAt: null },
  ]);
});

test('an answer in another shape says nothing and does not throw', () => {
  expect(readAntigravityWindows({})).toEqual([]);
  expect(readAntigravityWindows('unavailable')).toEqual([]);
});
