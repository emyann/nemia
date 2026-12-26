/**
 * The facts a view's part is told of what it draws (`viewStandOf`, src/lib/viewStand.ts): the state of the closeout it is drawn from, and
 * whether this viewer may answer it. Facts alone: no place it is drawn in and no size, so a part is one component wherever it stands and
 * learns its room from its container. Who may answer a gate is not worked out here a second time: it is `mayAnswer`'s word
 * (`gate-owed.contract.ts`), handed in as `holder`.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { MayAnswer } from './gate-owed.contract.ts';

/**
 * How what a view draws stands: `pending`, nothing given yet; `open`, it waits for a person's answer; `settled`, given or answered, and it
 * stands; `superseded`, from another try than the one that stands.
 */
export type ViewState = 'pending' | 'open' | 'settled' | 'superseded';

/** What the state is worked out from. */
export type ViewFacts = {
  /** Whether the shown try gave a closeout. */
  readonly given: boolean;
  /** The try that is shown, null for a step with none. */
  readonly shown: number | null;
  /** The step's current try, null where the record names none. */
  readonly stands: number | null;
  /** Whether the step waits for a person's answer now, on its current try. */
  readonly waits: boolean;
  /** Whether the viewer may answer its gate. */
  readonly holder: MayAnswer;
};

/** The state, and whether the viewer may answer it. */
export type ViewStand = { readonly state: ViewState; readonly answer: boolean };

/** Whether the shown try is another than the one that stands: never where the record names no current try. */
const another = ({ shown, stands }: ViewFacts) => shown !== null && stands !== null && shown !== stands;

const viewStandOfSpec = spec<(facts: ViewFacts) => ViewStand>({
  /** A try's number is a whole number, as the api counts tries: never NaN, which no try equals. */
  requires: ({ input: [{ shown, stands }] }) =>
    (shown === null || Number.isInteger(shown)) && (stands === null || Number.isInteger(stands)),
  ensures: {
    pendingUntilGiven: {
      description: 'It is pending exactly while the shown try has given nothing',
      condition: ({ input: [facts], output }) => (output.state === 'pending') === !facts.given,
    },
    supersededByAnotherTry: {
      description: 'What was given is superseded exactly where another try than the shown one stands, whatever that try waits for',
      condition: ({ input: [facts], output }) => !facts.given || (output.state === 'superseded') === another(facts),
    },
    openWhileItWaits: {
      description: 'What the standing try gave is open exactly while it waits for a person, and settled otherwise',
      condition: ({ input: [facts], output }) => !facts.given || another(facts) || output.state === (facts.waits ? 'open' : 'settled'),
    },
    answeredOnlyWhereOpen: {
      description: 'The viewer may answer exactly what is open and theirs to answer: nothing while who they are is not read',
      condition: ({ input: [facts], output }) => output.answer === (output.state === 'open' && facts.holder === 'yes'),
    },
  },
});

/** `viewStandOf`'s type, which src/lib/viewStand.ts takes. */
export type ViewStandOf = Implementation<typeof viewStandOfSpec>;
