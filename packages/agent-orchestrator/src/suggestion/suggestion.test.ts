/** What a workflow's page may suggest starts it, and each suggestion refused, by the field it names. */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { WorkflowError } from '../step/step.ts';
import { suggestionsOf } from './suggestion.ts';

const TIME = { kind: 'time', cron: '0 16 * * 5', brief: 'Write the notes.' };
const CARDS = { kind: 'cards', labelSelector: 'kind in (release, hotfix)' };

/** Whether an error is the refusal of one cause, at `field`. */
const at = (field: string) => (err: unknown) =>
  err instanceof WorkflowError && err.causes.length === 1 && err.causes[0]?.field === field && err.causes[0].reason === 'FieldValueInvalid';

test('a time, a card, both, and none are read as written', () => {
  assert.deepEqual(suggestionsOf(undefined), []);
  assert.deepEqual(suggestionsOf([{ ...TIME, tz: 'America/Montreal' }, CARDS]), [{ ...TIME, tz: 'America/Montreal' }, CARDS]);
});

describe('REFUSED: a suggestion that does not read, by its place', () => {
  test.each([
    ['no list', TIME, 'page.suggests'],
    ['no map', ['friday'], 'page.suggests[0]'],
    ['another kind', [{ kind: 'push' }], 'page.suggests[0]'],
    ['no brief', [{ ...TIME, brief: ' ' }], 'page.suggests[0]'],
    ['a cron of four fields', [{ ...TIME, cron: '0 16 * *' }], 'page.suggests[0]'],
    ['a key of no suggestion', [{ ...CARDS, every: 'day' }], 'page.suggests[0]'],
    ['a selector that does not read', [{ ...CARDS, labelSelector: 'kind in (' }], 'page.suggests[0]'],
    ['a second of one kind', [TIME, TIME], 'page.suggests[1]'],
  ])('%s', (_, suggests, field) => {
    assert.throws(() => suggestionsOf(suggests), at(field));
  });
});
