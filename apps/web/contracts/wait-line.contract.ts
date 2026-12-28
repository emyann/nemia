/**
 * One condition a step waits on, as its line says it (apps/web, src/lib/waitLine.ts, `waitLineOf`): its name; its tag, the writer's own
 * `reason` code, verbatim, or the status where the writer gave none; the tag's tone, which is the status's and never the word's; what the
 * condition is about, its `subject` and the `link` that opens it; and the writer's `message`, whole, which the line shows on demand. The
 * board renders whatever code the store carries and never reads its words: the drawing is the part's (`look/ConditionLine.tsx`), and no law
 * here names a workflow's code.
 *
 * The served fields are objects' `StepCondition` (`status`, `reason`, `subject`, `link`, `message`): the code hands the served object,
 * whose branded `reason` is a string here.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a condition's line reads of the served condition: its status (null while unwritten for the try) and its writer's words. */
export type ConditionRead = {
  readonly status: 'True' | 'False' | 'Unknown' | null;
  readonly reason: string | null;
  readonly subject: string | null;
  readonly link: string | null;
  readonly message: string | null;
};

/** What a tag's colour says: not decided yet (a wait, and no work of ours), met, refused, or nothing written yet. */
export type WaitTone = 'undecided' | 'good' | 'bad' | 'unwritten';

/**
 * A condition's line. `tag` and `tone` are null before the step is filed. `coded` is whether the tag is its writer's own code: where it is
 * not, the line says the first sentence of the message beside the tag, since a bare status says too little.
 */
export type WaitLine = {
  readonly name: string;
  readonly tag: string | null;
  readonly tone: WaitTone | null;
  readonly coded: boolean;
  readonly subject: string | null;
  readonly link: string | null;
  readonly message: string | null;
};

/** The tone of each written status. */
const TONE = { True: 'good', False: 'bad', Unknown: 'undecided' } as const;

/** Whether nothing was written for the try: the step is not filed, or its condition has no status. */
const unwritten = (c: ConditionRead | null) => c === null || c.status === null;

const waitLineOfSpec = spec<(name: string, condition: ConditionRead | null) => WaitLine>({
  requires: ({ input: [name] }) => name.length > 0,
  ensures: {
    namesItsCondition: {
      description: 'The line names the condition the step waits on',
      condition: ({ input: [name], output }) => output.name === name,
    },
    noTagBeforeItIsFiled: {
      description: 'A condition of a step not filed yet has no tag and no tone',
      condition: ({ input: [, c], output }) => c !== null || (output.tag === null && output.tone === null),
    },
    pendingWhileNothingIsWritten: {
      description: 'A filed condition nothing was written for is tagged Pending, in the tone of what is not written',
      condition: ({ input: [, c], output }) => c === null || c.status !== null || (output.tag === 'Pending' && output.tone === 'unwritten'),
    },
    saysNothingMoreWhileUnwritten: {
      description: 'While nothing is written the line has no code, no subject, no link and no message',
      condition: ({ input: [, c], output }) =>
        !unwritten(c) || (!output.coded && output.subject === null && output.link === null && output.message === null),
    },
    theTagIsTheWritersCode: {
      description: "Where the writer gave a code, the tag is that code, as the store carries it, and the line says it is the writer's",
      condition: ({ input: [, c], output }) =>
        c === null || c.status === null || c.reason === null || (output.tag === c.reason && output.coded),
    },
    theTagIsTheStatusWhereNoCode: {
      description: 'Where the writer gave no code, the tag is the status as it was written',
      condition: ({ input: [, c], output }) =>
        c === null || c.status === null || c.reason !== null || (output.tag === c.status && !output.coded),
    },
    theToneIsTheStatus: {
      description: 'The tone of a written condition is its status alone, whatever its code: good True, bad False, undecided Unknown',
      condition: ({ input: [, c], output }) => c === null || c.status === null || output.tone === TONE[c.status],
    },
    whatItIsAboutIsTheWriters: {
      description: 'The subject and the link of a written condition are its own, each as the store carries it',
      condition: ({ input: [, c], output }) => c === null || c.status === null || (output.subject === c.subject && output.link === c.link),
    },
    messageExactlyWhenTheWriterSaidOne: {
      description: 'A message is held exactly when something was written and its writer said words with it',
      condition: ({ input: [, c], output }) =>
        (output.message !== null) === (c !== null && c.status !== null && c.message !== null && c.message.length > 0),
    },
    messageIsWhole: {
      description: "The message held is the writer's whole message, never cut or reworded",
      condition: ({ input: [, c], output }) => output.message === null || (c !== null && output.message === c.message),
    },
  },
});
/** `waitLineOf`'s type, which src/lib/waitLine.ts takes. */
export type WaitLineOf = Implementation<typeof waitLineOfSpec>;
