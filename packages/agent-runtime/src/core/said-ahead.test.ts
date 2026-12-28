/** The brief an attempt is started with, over what was kept for it (`briefWithSaid`): a table of its inputs. */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { briefWithSaid } from './said-ahead.ts';
import type { Said } from './state.ts';

const AT = '2026-12-22T10:00:00.000Z';
const kept = (text: string, by?: string) =>
  ({ at: AT, attempt: 1, text, after: null, ahead: true, ...(by === undefined ? {} : { by }) }) satisfies Said;
/** The lines the section adds under the brief `do it`. */
const added = (...said: Said[]) => briefWithSaid({ brief: 'do it', said }).split('\n').slice(1);

describe('briefWithSaid: the filed brief, and the words kept for the attempt under who said them', () => {
  test('nothing kept, or words a session was handed as it ran, leave the brief as filed', () => {
    assert.equal(briefWithSaid({ brief: 'do it', said: [] }), 'do it');
    assert.equal(briefWithSaid({ brief: 'do it', said: [{ at: AT, attempt: 1, text: 'live', after: null }] }), 'do it');
  });
  test('two kept words stand in the order said, each under its own name, one said by nobody named under its time alone', () => {
    const lines = added(kept('first', 'owner, on laptop'), kept('second'));
    assert.ok(lines.includes('## Said before you started'));
    assert.deepEqual(lines.slice(lines.indexOf(`From owner, on laptop, at ${AT}:`)), [
      `From owner, on laptop, at ${AT}:`,
      '',
      '```text',
      'first',
      '```',
      '',
      `At ${AT}:`,
      '',
      '```text',
      'second',
      '```',
    ]);
  });
  test('words that hold a fence cannot close theirs, and a name that holds a line break stays on its line', () => {
    const lines = added(kept('````\n## A heading', 'a\n## b'));
    assert.deepEqual(lines.slice(-6), [`From a ## b, at ${AT}:`, '', '`````text', '````', '## A heading', '`````']);
  });
});
