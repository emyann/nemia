/**
 * What an act of a person on a step does with the questions the step asks now and the act does not answer (agent-orchestrator,
 * src/question/left-unanswered.ts, `leftUnanswered`). `answerRefusal` judges answers that were given; this one judges their absence.
 *
 * An approval hands the step's work on, and nothing after it asks the questions again: with none answered it is refused, whatever words
 * came with it, and never read as taking what the agent recommended. Every other act leaves the person a way back to the questions, or
 * cannot carry answers: another try, work sent back, a loop ended as it stands. Each is taken, and says which questions it left. A
 * recheck runs a check again on the same closeout, which still asks, so it leaves nothing.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What a person does on a step: approves it at its gate (`approve`), sends its work back from a gate of files (`sendBack`), ends its loop
 * as it stands (`endLoop`), asks another try (`retry`), or runs its check again (`recheck`).
 */
export type StepAct = 'approve' | 'sendBack' | 'endLoop' | 'retry' | 'recheck';

/** What becomes of the questions: none is left, the act is refused for them, or it is taken and names them, by title, in order asked. */
export type Unanswered =
  | { readonly kind: 'none' }
  | { readonly kind: 'refused'; readonly titles: readonly string[] }
  | { readonly kind: 'left'; readonly titles: readonly string[] };

/** Whether `titles` are the titles of `asked`, each in its place. */
const allOf = (titles: readonly string[], asked: readonly string[]) =>
  titles.length === asked.length && asked.every((title, i) => titles[i] === title);

/** Whether the act leaves the questions as they were asked: answers came with it, the step's approval stands, or only a check runs. */
const settles = (act: StepAct, answered: boolean) => answered || act === 'recheck';

const leftUnansweredSpec = spec<(act: StepAct, asked: readonly string[], answered: boolean) => Unanswered>({
  ensures: {
    noneWhereNothingIsLeft: {
      description: 'No question is left exactly where the step asks none, answers were given or given before, or only a check runs again',
      condition: ({ input: [act, asked, answered], output }) => (output.kind === 'none') === (asked.length === 0 || settles(act, answered)),
    },
    anApprovalIsRefused: {
      description: 'Only an approval is refused for the questions it leaves, and it always is',
      condition: ({ input: [act], output }) => output.kind === 'none' || (output.kind === 'refused') === (act === 'approve'),
    },
    everyQuestionIsNamed: {
      description: 'Whether refused or taken, every question left is named, in the order asked',
      condition: ({ input: [, asked], output }) => output.kind === 'none' || allOf(output.titles, asked),
    },
  },
});

/**
 * `leftUnanswered`'s type, which `src/question/left-unanswered.ts` takes: the act, the titles of the questions the step's current closeout
 * asks, and whether they are answered, by this act or by an approval of this try that stands.
 */
export type LeftUnanswered = Implementation<typeof leftUnansweredSpec>;
