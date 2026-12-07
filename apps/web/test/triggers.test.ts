/** What a workflow is started by, in words (src/lib/triggers.ts): a cron said and never shown, and the triggers that target it. */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { cronWords, startsOf } from '../src/lib/triggers.ts';

const cards = (name: string, labelSelector: string) => ({
  spec: { target: { kind: 'Workflow' as const, name }, when: { kind: 'cards' as const, labelSelector } },
});
const time = (name: string, cron: string, tz?: string) => ({
  spec: { target: { kind: 'Workflow' as const, name }, when: { kind: 'time' as const, cron, brief: 'go', ...(tz ? { tz } : {}) } },
});

describe('cronWords', () => {
  test('a cron is said in words, with its zone, and never as the cron', () => {
    const words = cronWords('0 9 * * 1', 'Europe/Paris');
    assert.ok(!words.includes('*'));
    assert.match(words, /Monday/);
    assert.match(words, /Europe\/Paris/);
  });
  test('a cron the describer cannot read comes back as written', () => {
    assert.equal(cronWords('not a cron'), 'not a cron');
  });
});

describe('startsOf', () => {
  test('keeps only the triggers that target the workflow, cards and time alike, in the order served', () => {
    const got = startsOf('build', [cards('build', 'a=b'), cards('other', 'c=d'), time('build', '0 9 * * 1')]);
    assert.deepEqual(
      got.map((one) => one.kind),
      ['cards', 'time'],
    );
    assert.equal(got[0]?.words, 'a=b');
  });
  test('a workflow nothing targets has none', () => {
    assert.deepEqual(startsOf('lonely', [cards('build', 'a=b')]), []);
  });
});
