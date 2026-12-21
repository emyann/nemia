import { test } from 'vitest';
import assert from 'node:assert/strict';
import { APPLY_AT, CHANGE_VERBS, PROPOSABLE_KINDS, PROPOSAL_TITLE_MOST, proposalTitleRefusal } from 'objects';
import { APPLY_AT_WORDS, CHANGE_VERB_WORDS, PROPOSABLE_KIND_WORDS, TITLE_MOST, titleRefusal } from './proposal-words.ts';

test('the words a definition item is checked against are the ones objects holds', () => {
  assert.deepEqual([...APPLY_AT_WORDS], [...APPLY_AT]);
  assert.deepEqual([...CHANGE_VERB_WORDS], [...CHANGE_VERBS]);
  assert.deepEqual([...PROPOSABLE_KIND_WORDS], [...PROPOSABLE_KINDS]);
  assert.equal(TITLE_MOST, PROPOSAL_TITLE_MOST);
  for (const title of ['', '  ', 'two\nlines', 'one\rline', 'x'.repeat(PROPOSAL_TITLE_MOST + 1), 'fine'])
    assert.equal(titleRefusal(title), proposalTitleRefusal(title, PROPOSAL_TITLE_MOST));
});
