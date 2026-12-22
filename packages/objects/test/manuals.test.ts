/**
 * The long help of each verb a person types on an object or a proposal (`manual`) says every flag its spec takes, so an option added to
 * the spec alone is refused until its help says it.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  APPLY_WORDS,
  type CommandWords,
  COPY_WORDS,
  DECIDE_WORDS,
  DELETE_WORDS,
  EDIT_WORDS,
  EXPLAIN_WORDS,
  GET_WORDS,
  LABEL_WORDS,
  PROPOSE_WORDS,
} from '../src/index.ts';

type Manual = Pick<CommandWords, 'name' | 'spec'> & { readonly manual: string };

const GENERAL: readonly Manual[] = [
  GET_WORDS,
  APPLY_WORDS,
  DELETE_WORDS,
  LABEL_WORDS,
  COPY_WORDS,
  EDIT_WORDS,
  PROPOSE_WORDS,
  DECIDE_WORDS,
  EXPLAIN_WORDS,
];

/** The flags of `words`' spec its manual does not say as a word of its own. */
const unsaid = ({ manual, spec }: Manual) =>
  spec.flags.map(({ flag }) => flag).filter((flag) => !new RegExp(`(?<![\\w-])${flag}(?![\\w-])`).test(manual));

test("each general verb's manual says every flag of its spec", () => {
  for (const words of GENERAL) assert.deepEqual(unsaid(words), [], `nemia ${words.name} --help`);
});

test('REFUSED: a flag added to a spec and not to its manual is named', () => {
  const flags = [...GET_WORDS.spec.flags, { flag: '--planted', kind: 'switch', key: 'planted' }] as const;
  assert.deepEqual(unsaid({ ...GET_WORDS, spec: { ...GET_WORDS.spec, flags } }), ['--planted']);
});
