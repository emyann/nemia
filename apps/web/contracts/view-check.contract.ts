/**
 * What a box of a view says of the text typed in it (`viewStandOf`, src/lib/viewCheck.ts), on the step's and the agent's form: one word,
 * and the refusals drawn under the box.
 *
 * The board judges no view: every refusal is a cause of the api's dry run of the save, which is asked once the draft has rested. That run
 * judges the whole draft, so it may be refused for something else than this box's view: the view is then not known to be right, and is
 * never said valid. While a newer answer is on its way the last one's refusals stay drawn.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The key of a step or an agent whose box this is: how a closeout reads, or what a gate shows of it. */
export type ViewKey = 'view' | 'gateView';

/** One refusal of the dry run: the key of this step or agent it is about, null where it is about anything else, and its words. */
export type DraftCause = { readonly key: string | null; readonly message: string };

/**
 * What the dry run answered of the draft: it would be written (`clean`), it is refused (`refused`, a cause each), or it was not judged
 * (`unread`: the draft is stale, or no answer came).
 */
export type DraftAnswer =
  | { readonly kind: 'clean' }
  | { readonly kind: 'refused'; readonly causes: readonly DraftCause[] }
  | { readonly kind: 'unread' };

/**
 * Where a box stands: whose view it is, whether anything is written in it, the last answer of the dry run (null before the first), and
 * whether that answer is of the draft as it is now.
 */
export type ViewAsked = {
  readonly key: ViewKey;
  readonly written: boolean;
  readonly answer: DraftAnswer | null;
  readonly fresh: boolean;
};

/**
 * What the box says: `empty` with nothing written, `checking` while the draft's own answer is out, `valid`, `refused` for this view,
 * `elsewhere` where the draft is refused for something else first, `unread` where it was not judged; and the refusals drawn.
 */
export type ViewStand = {
  readonly word: 'empty' | 'checking' | 'valid' | 'refused' | 'elsewhere' | 'unread';
  readonly says: readonly DraftCause[];
};

/** The causes of the last answer, none where it is no refusal. */
const causesOf = (asked: ViewAsked) => (asked.answer !== null && asked.answer.kind === 'refused' ? asked.answer.causes : []);

/** The refusals of the last answer about this box's view. */
const ownOf = (asked: ViewAsked) => causesOf(asked).filter((cause) => cause.key === asked.key);

/** Whether a refusal is about a view: the box of that view draws it, and no other. */
const ofAView = (cause: DraftCause) => cause.key === 'view' || cause.key === 'gateView';

/** Whether two refusals are the same one. */
const same = (a: DraftCause, b: DraftCause) => a.key === b.key && a.message === b.message;

/** Whether the draft as it is now has its answer, and the box holds a view it could be about. */
const answered = (asked: ViewAsked) => asked.written && asked.fresh && asked.answer !== null;

const viewStandSpec = spec<(asked: ViewAsked) => ViewStand>({
  requires: ({ input: [asked] }) => asked.answer === null || asked.answer.kind !== 'refused' || asked.answer.causes.length > 0,
  ensures: {
    emptySaysNothing: {
      description: 'A box says nothing exactly where nothing is written in it, whatever was answered',
      condition: ({ input: [asked], output }) =>
        (output.word === 'empty') === !asked.written && (asked.written || output.says.length === 0),
    },
    waitsForItsOwnAnswer: {
      description: 'A view is being checked exactly until the draft as it is now has its answer',
      condition: ({ input: [asked], output }) => (output.word === 'checking') === (asked.written && !answered(asked)),
    },
    validOnlyWhenClean: {
      description: 'A view is valid exactly where the api would write the draft as it is now',
      condition: ({ input: [asked], output }) => (output.word === 'valid') === (answered(asked) && asked.answer?.kind === 'clean'),
    },
    refusedForItself: {
      description: 'A view is refused exactly where a refusal of the draft as it is now is about it',
      condition: ({ input: [asked], output }) => (output.word === 'refused') === (answered(asked) && ownOf(asked).length > 0),
    },
    refusedForAnother: {
      description: 'A draft refused for something else leaves the view not checked, and never valid',
      condition: ({ input: [asked], output }) =>
        (output.word === 'elsewhere') === (answered(asked) && asked.answer?.kind === 'refused' && ownOf(asked).length === 0),
    },
    itsOwnRefusalsAlone: {
      description: 'Where a refusal of the last answer is about the view, no other is drawn',
      condition: ({ input: [asked], output }) => ownOf(asked).length === 0 || output.says.every((said) => said.key === asked.key),
    },
    noneDropped: {
      description: 'Every refusal of the last answer about the view is drawn, while the next answer is on its way too',
      condition: ({ input: [asked], output }) =>
        !asked.written || ownOf(asked).every((cause) => output.says.some((said) => same(said, cause))),
    },
    noneMadeUp: {
      description: 'Every refusal drawn is one the last answer gave',
      condition: ({ input: [asked], output }) => output.says.every((said) => causesOf(asked).some((cause) => same(said, cause))),
    },
    neverTheOtherViews: {
      description: "A refusal about the other view is never drawn under this one: it is under its own view's box",
      condition: ({ input: [asked], output }) => output.says.every((said) => !ofAView(said) || said.key === asked.key),
    },
    elseWhatStoppedIt: {
      description:
        'Where none is about the view, all that stopped the check and is about no view is drawn, so a person knows what to mend first',
      condition: ({ input: [asked], output }) =>
        !asked.written ||
        ownOf(asked).length > 0 ||
        causesOf(asked).every((cause) => ofAView(cause) || output.says.some((said) => same(said, cause))),
    },
  },
});

/** `viewStandOf`'s type, which `src/lib/viewCheck.ts` takes: what a box of a view says of the text typed in it. */
export type ViewStandOf = Implementation<typeof viewStandSpec>;
