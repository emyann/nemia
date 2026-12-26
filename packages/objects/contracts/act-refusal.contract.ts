/**
 * Whether an act may be kept (objects, src/act.ts, `actRefusal`): a command of the commands table with its arguments, given beside a
 * blocker as the way out of it. The first thing wrong is the answer, null for an act that may be kept. An act refused here is refused
 * where it is written, so none reaches a person who presses it.
 *
 * It is read off facts, which `src/act.ts` finds in the command's own words: its positionals and flags, and its own `check`. An argument is
 * a value, a choice from listed values, or an open one the person fills. An empty choice and an empty list of acts are the Schema's to
 * refuse (`src/remedy.ts`), and are no fact here.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * One argument of the act, or one the command requires and the act leaves out: whether the command requires it, may take it or has no such
 * argument (`untaken`), whether the act gives it, in any of the three ways, and whether what it gives is of the kind the command takes
 * there, each listed value of a choice included. `fits` is true of an argument not given.
 */
export type ActArgumentFacts = {
  readonly takes: 'required' | 'optional' | 'untaken';
  readonly given: boolean;
  readonly fits: boolean;
};

/**
 * An act as it is judged: whether the table has its command, its arguments, whether its command line read back gives the same arguments
 * (two that say different things, such as a model beside `mode: continue`, do not), and whether the command's own `check` takes them.
 */
export type ActFacts = {
  readonly known: boolean;
  readonly args: readonly ActArgumentFacts[];
  readonly readsBack: boolean;
  readonly checked: boolean;
};

/** What is wrong with an act. */
export type ActRefusal =
  | 'CommandUnknown'
  | 'ArgumentUnknown'
  | 'ArgumentRequired'
  | 'ArgumentInvalid'
  | 'ArgumentsDisagree'
  | 'CheckRefused';

const untaken = (a: ActFacts) => a.args.some((one) => one.takes === 'untaken');
const missing = (a: ActFacts) => a.args.some((one) => one.takes === 'required' && !one.given);
const unfit = (a: ActFacts) => a.args.some((one) => !one.fits);
/** Whether every argument is one the command takes, of its kind, with none it requires left out. */
const argued = (a: ActFacts) => a.known && !untaken(a) && !missing(a) && !unfit(a);

const actRefusalSpec = spec<(act: ActFacts) => ActRefusal | null>({
  ensures: {
    aCommandTheTableLacks: {
      description: 'An act that names no command is refused for it, whatever its arguments, and no other is',
      condition: ({ input: [a], output }) => (output === 'CommandUnknown') === !a.known,
    },
    anArgumentTheCommandLacks: {
      description: 'An argument the command does not take is refused, before anything is said of the others',
      condition: ({ input: [a], output }) => (output === 'ArgumentUnknown') === (a.known && untaken(a)),
    },
    aRequiredArgumentLeftOut: {
      description: 'A required argument given neither a value, a choice nor an open field is refused',
      condition: ({ input: [a], output }) => (output === 'ArgumentRequired') === (a.known && !untaken(a) && missing(a)),
    },
    anArgumentOfAnotherKind: {
      description: 'An argument of another kind than the command takes there is refused, once none is unknown or missing',
      condition: ({ input: [a], output }) => (output === 'ArgumentInvalid') === (a.known && !untaken(a) && !missing(a) && unfit(a)),
    },
    argumentsThatDisagree: {
      description: 'Arguments whose command line would be read as others are refused, each being right alone',
      condition: ({ input: [a], output }) => (output === 'ArgumentsDisagree') === (argued(a) && !a.readsBack),
    },
    theCommandsOwnCheck: {
      description: "What the command's own check refuses is refused, once its arguments are right",
      condition: ({ input: [a], output }) => (output === 'CheckRefused') === (argued(a) && a.readsBack && !a.checked),
    },
    aRightActIsKept: {
      description: 'An act with nothing wrong is kept, and only such an act',
      condition: ({ input: [a], output }) => (output === null) === (argued(a) && a.readsBack && a.checked),
    },
  },
});

/** `actRefusal`'s type, which src/act.ts takes. */
export type ActRefusalOf = Implementation<typeof actRefusalSpec>;
