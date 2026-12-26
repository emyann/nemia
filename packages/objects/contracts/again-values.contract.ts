/**
 * What an argument of a refused command holds when the command is run again (packages/objects, src/again.ts, `againValues`): a fix of a
 * refusal says which arguments change and to what, and whoever made the call (a typed command, a form of the board, a tool call) keeps
 * every other thing it gave. An argument the command takes once is set. Of one it takes several times, the item the refusal names is
 * replaced, or, where it names none, the value is added.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * One changed argument: whether the command takes several of it (`many`), what the refused call gave of it, in order (`given`), empty for
 * none, the item of those the refusal is about (`was`), null where it is about none, and what it is to hold (`value`).
 */
export type AgainFacts = {
  readonly many: boolean;
  readonly given: readonly string[];
  readonly was: string | null;
  readonly value: string;
};

const againValuesSpec = spec<(changed: AgainFacts) => readonly string[]>({
  ensures: {
    itHoldsTheFix: {
      description: 'The command run again holds the value the fix gives',
      condition: ({ input: [f], output }) => output.includes(f.value),
    },
    onceIsSet: {
      description: 'An argument taken once holds that value alone, whatever the refused call gave',
      condition: ({ input: [f], output }) => (f.many ? true : output.length === 1),
    },
    whatWasRefusedGoes: {
      description: 'The item the refusal is about is not given again',
      condition: ({ input: [f], output }) => (f.was === null || f.was === f.value ? true : !output.includes(f.was)),
    },
    nothingElseIsLost: {
      description: 'Of an argument taken several times, every other item the person gave is kept',
      condition: ({ input: [f], output }) => (f.many ? f.given.every((one) => one === f.was || output.includes(one)) : true),
    },
    nothingIsMadeUp: {
      description: 'Nothing is given that the person or the fix did not say',
      condition: ({ input: [f], output }) => output.every((one) => one === f.value || f.given.includes(one)),
    },
  },
});

/** What a changed argument holds when the refused command is run again. */
export type AgainValues = Implementation<typeof againValuesSpec>;
