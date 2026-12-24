/**
 * Whether what a condition's write says of it may be kept (agent-orchestrator, src/condition/condition.ts, `conditionSaidRefusal`): the
 * state it stands in (`reason`), and what it is about (`subject`, and the `link` that opens it). Judged by the condition's verb after
 * `conditionWriteRefusal` found that the caller may write it, and before anything is written. A program's answer to a duty it holds
 * goes through it too (`dutyAnswered`, src/condition/duty.verb.ts), with its state alone: a duty has no subject and no link.
 *
 * A program declares the states it writes for a condition in its own file (`states:` beside `writes:`), and is held to them: a person, a
 * step's session and a program that declares none for the condition are not. The words are the program's: nothing here names one.
 *
 * The subject and the link follow GitHub's check run (`name`, `details_url`), since Kubernetes' condition has neither: a name may stand
 * with no address, an address never without the name it opens.
 *
 * Its refusals, first that holds, each a cause of an `Invalid` (Kubernetes' own cause types, on `payload.<field>`):
 * `ReasonRequired` (FieldValueRequired), `ReasonNotSupported` (FieldValueNotSupported, naming the declared states), `SubjectInvalid` and
 * `LinkInvalid` (FieldValueInvalid), `SubjectRequired` (FieldValueRequired).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Why what a write says of its condition is refused. */
export type ConditionSaidRefusal = 'ReasonRequired' | 'ReasonNotSupported' | 'SubjectInvalid' | 'LinkInvalid' | 'SubjectRequired';

/** A field of the write against its form: left out, of the form, or not of it. */
export type SaidField = 'absent' | 'fits' | 'unfit';

/** What a write says of its condition, and what its writer declared it may say. */
export type ConditionSaid = {
  /** The states the writer, a program, declares for the condition; null for a program that declares none, or a caller that is none. */
  readonly states: readonly string[] | null;
  /** The state written, null where the write gives none. */
  readonly reason: string | null;
  readonly subject: SaidField;
  readonly link: SaidField;
};

/** The writer declares its states for the condition, and the write gives none. */
const stateless = (w: ConditionSaid) => w.states !== null && w.reason === null;

/** The write gives a state its writer, who declares its states for the condition, does not declare. */
const undeclared = (w: ConditionSaid) => w.states !== null && w.reason !== null && !w.states.some((state) => state === w.reason);

/** The state written, or its absence, is one the writer may write. */
const stated = (w: ConditionSaid) => !stateless(w) && !undeclared(w);

const conditionSaidRefusalSpec = spec<(said: ConditionSaid) => ConditionSaidRefusal | null>({
  ensures: {
    aProgramThatDeclaresItsStatesAlwaysGivesOne: {
      description: 'A write with no state is refused for it exactly where its writer declares the states of the condition',
      condition: ({ input: [w], output }) => (output === 'ReasonRequired') === stateless(w),
    },
    aStateOutsideTheDeclaredOnesIsRefused: {
      description: 'A state is refused exactly where its writer declares the states of the condition and it is none of them',
      condition: ({ input: [w], output }) => (output === 'ReasonNotSupported') === undeclared(w),
    },
    aSubjectOffItsFormIsRefused: {
      description: 'A subject that is not one short line is refused, whoever writes it',
      condition: ({ input: [w], output }) => (output === 'SubjectInvalid') === (stated(w) && w.subject === 'unfit'),
    },
    aLinkOffItsFormIsRefused: {
      description: 'A link that is no web address is refused, whoever writes it, so no reader is given one that runs',
      condition: ({ input: [w], output }) => (output === 'LinkInvalid') === (stated(w) && w.subject !== 'unfit' && w.link === 'unfit'),
    },
    aLinkOpensASubject: {
      description: 'A link with no subject to open is refused',
      condition: ({ input: [w], output }) => (output === 'SubjectRequired') === (stated(w) && w.subject === 'absent' && w.link === 'fits'),
    },
    keptExactlyWhereNothingRefusesIt: {
      description:
        'A write is kept exactly where its state is one its writer may write, its subject is left out or of its form, and its link is left out or opens a subject',
      condition: ({ input: [w], output }) =>
        (output === null) === (stated(w) && w.subject !== 'unfit' && (w.link === 'absent' || (w.link === 'fits' && w.subject === 'fits'))),
    },
  },
});

/** `conditionSaidRefusal`'s type, which `src/condition/condition.ts` takes. */
export type ConditionSaidRefusalOf = Implementation<typeof conditionSaidRefusalSpec>;
