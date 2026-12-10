/**
 * One condition a wait node waits on, as its line says it (apps/web, src/lib/waitLine.ts, `waitLineOf`): its name; its state's one word
 * once the step is filed (`passed`, `failed`, `unknown`, or `pending` while nothing is written for the try); and, once something is
 * written, the writer's own `reason` code and `message`, each verbatim and each null where the writer gave none. The board renders
 * whatever code the store carries and never reads its words: the readable form of a code (`reasonWords`, beside it) and the drawing are
 * the part's, and no law here names a workflow's code.
 *
 * The condition's three served fields are objects' `StepCondition` (`status`, `reason`, `message`): the code hands the served object,
 * whose branded `reason` is a string here.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a condition's line reads of the served condition: what was written for the try (null while nothing was), the code and the words. */
export type ConditionRead = {
  readonly status: 'True' | 'False' | 'Unknown' | null;
  readonly reason: string | null;
  readonly message: string | null;
};

/**
 * A condition's line: its name; its word, null before the step is filed; the writer's reason code, verbatim, and its message, whole;
 * each of the two null where nothing was written or the writer gave none.
 */
export type WaitLine = {
  readonly name: string;
  readonly word: 'passed' | 'failed' | 'unknown' | 'pending' | null;
  readonly reason: string | null;
  readonly message: string | null;
};

/** The board's one word for each written status. */
const WORD = { True: 'passed', False: 'failed', Unknown: 'unknown' } as const;

/** Whether something was written for the try: the step is filed and its condition has a status. */
const written = (c: ConditionRead | null) => c !== null && c.status !== null;

const waitLineOfSpec = spec<(name: string, condition: ConditionRead | null) => WaitLine>({
  requires: ({ input: [name] }) => name.length > 0,
  ensures: {
    namesItsCondition: {
      description: 'The line names the condition the wait node waits on',
      condition: ({ input: [name], output }) => output.name === name,
    },
    saysNothingBeforeItIsFiled: {
      description: 'A condition of a step not filed yet has no word, no reason and no message',
      condition: ({ input: [, c], output }) => c !== null || (output.word === null && output.reason === null && output.message === null),
    },
    pendingWhileNothingIsWritten: {
      description: 'A filed condition nothing was written for is pending, with no reason and no message',
      condition: ({ input: [, c], output }) =>
        c === null || c.status !== null || (output.word === 'pending' && output.reason === null && output.message === null),
    },
    theWordSaysTheStatus: {
      description: 'A written condition is passed when True, failed when False and unknown when Unknown',
      condition: ({ input: [, c], output }) => c === null || c.status === null || output.word === WORD[c.status],
    },
    reasonExactlyWhenTheWriterGaveOne: {
      description: 'A reason is shown exactly when something was written and its writer gave a code',
      condition: ({ input: [, c], output }) => (output.reason !== null) === (written(c) && c !== null && c.reason !== null),
    },
    reasonIsTheWritersCode: {
      description: "The reason shown is the writer's own code, as the store carries it",
      condition: ({ input: [, c], output }) => output.reason === null || (c !== null && output.reason === c.reason),
    },
    messageExactlyWhenTheWriterSaidOne: {
      description: 'A message is shown exactly when something was written and its writer said words with it',
      condition: ({ input: [, c], output }) =>
        (output.message !== null) === (written(c) && c !== null && c.message !== null && c.message.length > 0),
    },
    messageIsWhole: {
      description: "The message shown is the writer's whole message, never cut or reworded",
      condition: ({ input: [, c], output }) => output.message === null || (c !== null && output.message === c.message),
    },
  },
});
/** `waitLineOf`'s type, which src/lib/waitLine.ts takes. */
export type WaitLineOf = Implementation<typeof waitLineOfSpec>;
