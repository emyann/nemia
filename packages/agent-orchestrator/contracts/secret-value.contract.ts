/**
 * Why a value a person gives a key of a Secret is not kept (agent-orchestrator, src/secret/value.ts, `secretValueRefusal`). A value is
 * kept only where every process it may be given to receives it as it was typed. The refusal is a word, never the value. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What was read of a value given: the text, and its length in bytes, as UTF-8. */
export type SecretValueGiven = { readonly text: string; readonly bytes: number };

/**
 * Why a value is not kept, the first that holds: it is empty (`Empty`), longer than 64 KiB (`TooLong`), holds a NUL, which ends a
 * variable (`NulByte`), or holds `${`, which a harness reads as the name of a variable of its own (`Expands`).
 */
export type SecretValueRefusal = 'Empty' | 'TooLong' | 'NulByte' | 'Expands';

/** The most bytes a value holds: one variable of a process holds 128 KiB on Linux, its name included. */
const MOST_BYTES = 65_536;

const secretValueRefusalSpec = spec<(given: SecretValueGiven) => SecretValueRefusal | null>({
  requires: ({ input: [given] }) => given.bytes >= 0,
  ensures: {
    keptExactlyWhenItArrivesWhole: {
      description: 'A value is kept exactly where it is not empty, is 64 KiB at most, and holds neither a NUL nor a ${',
      condition: ({ input: [given], output }) =>
        (output === null) === (given.text !== '' && given.bytes <= MOST_BYTES && !given.text.includes('\0') && !given.text.includes('${')),
    },
    anEmptyValueIsSaidFirst: {
      description: 'An empty value is refused as empty, and no other is',
      condition: ({ input: [given], output }) => (output === 'Empty') === (given.text === ''),
    },
    aLongValueIsSaidNext: {
      description: 'A value past the bound is refused for its length before what it holds is judged',
      condition: ({ input: [given], output }) => (output === 'TooLong') === (given.text !== '' && given.bytes > MOST_BYTES),
    },
    eachRefusalIsTrue: {
      description: 'A refusal for what the value holds names something it holds, a NUL before a ${',
      condition: ({ input: [given], output }) =>
        (output !== 'NulByte' || given.text.includes('\0')) &&
        (output !== 'Expands' || (given.text.includes('${') && !given.text.includes('\0'))),
    },
  },
});

/** `secretValueRefusal`'s type, which `src/secret/value.ts` takes: why the value is not kept, or null where it is. */
export type SecretValueRefusalOf = Implementation<typeof secretValueRefusalSpec>;
