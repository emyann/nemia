/**
 * The state of a gate, held apart from what draws it: what the person has answered so far, its files apart, and what the api has taken of
 * it (`useGate`). A place draws the gate in one column over it (`Gate`), and the step's page in two (`GateAside`, `GateAsked`), so a
 * press on one of the page's chips loses no amount, no answer and no word, and one press sends them all. What an approval and a send-back
 * send is said here once (`approvalBody`, `sendBackBody`).
 *
 * The state is of one try, always the step's current one, whichever the address shows. It starts again with the next, and once the run is
 * read past the gate, so one that waits again asks again; what is drawn under `GateHeld` stays as it is, its folds and its focus.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Decided } from 'objects';
import { type Question } from 'ui/facts/closeoutParts';
import { type QuestionAnswer, type RetryMode } from '../../lib/api/asks.ts';
import { askedIn, askedSaid } from '../../lib/asks';
import { atCurrentTry, type RunDetail, type StepView } from '../../lib/runView';
import { answersFrom, unanswered, type Draft } from 'ui/facts/question-draft/questionDraft';
import type { AskView } from 'ui/facts/askStands';
import type { Amounts, GivenBudget } from 'ui/facts/budgets';
import type { ChangeAnswers } from 'ui/facts/changeAnswers';
import type { Frozen } from 'ui/facts/frozen';
import type { ViewBudgets, ViewChanges } from 'ui/facts/viewParts';
import { gateOfStep } from '../../lib/gate';
import { useApprove } from '../../lib/useApprove';
import { useFileAnswers } from '../../lib/useFileAnswers';
import { HeldAnswers } from '../../lib/heldAnswers';
import { useGateDraft } from '../../lib/useGateDraft';
import type { GateAnswers } from '../../lib/viewContext';
import { Answered, useAsk } from './Ask';

/**
 * The asks of one kind, in the order the step wrote them.
 * @param asks What the step asks around its gate.
 * @param kind The kind.
 */
export const asksOf = (asks: readonly AskView[] | undefined, kind: AskView['kind']) => (asks ?? []).filter((ask) => ask.kind === kind);

/**
 * What the gate asks beside its questions, counted: the files it asks a yes for and those it shows, the things to do still open, the
 * changes and the caps it proposes. The step's page draws them in one view (`GateAsked`), which it offers where one is above zero.
 * @param step The gated step, at its current try.
 */
export function gateCounts(step: StepView) {
  const { gate } = step;
  return {
    files: (gate?.files?.items.length ?? 0) + (gate?.files?.unasked?.length ?? 0),
    unread: gate?.files != null && gate.files.message !== null,
    toDo: asksOf(step.stepAsks, 'do').length,
    changes: gate?.changes?.length ?? 0,
    budgets: gate?.budgets?.from === 'proposed' ? gate.budgets.steps.length : 0,
  };
}

/** What the person has answered of the gate's files. */
export type FileAnswers = ReturnType<typeof useFileAnswers>;

/**
 * What a person answers with, each its own request, and what the api has taken of them, null while it has taken none; `forget` drops their
 * draft once it has.
 */
function useSending(run: string, step: string, forget: () => void) {
  const answered = useContext(Answered);
  const onApproved = () => {
    forget();
    answered?.();
  };
  const approval = useApprove(run, step, { onApproved });
  const declining = useApprove(run, step, { onApproved });
  const sendBack = useAsk(run, step, forget);
  const answer = approval.data ?? declining.data;
  const taken = answer
    ? takenOf(answer.sentBack ?? { approved: answer.try }, step)
    : sendBack.data
      ? takenOf({ asked: sendBack.data, step }, step)
      : null;
  return { approval, declining, sendBack, taken };
}

/** What is on its way, and what the api has taken. */
export type Sending = ReturnType<typeof useSending>;

/** What the gate asks and what the person has answered so far, its files apart. */
export type AnswersSoFar = {
  questions: readonly Frozen<Question>[];
  draft: Draft;
  /** Whether the person changed an answer, so a send-back carries them. */
  touched: boolean;
  budgets: ViewBudgets | null;
  amounts: Amounts;
  changes: ViewChanges;
  /** What they said of the changes. */
  changed: ChangeAnswers;
  waits: readonly AskView[];
};

/** Nothing said of any change. */
const UNSAID: ChangeAnswers = { declined: [], accepted: [] };

/**
 * A gate as it is held: its run and step at their current try, what is answered, the same as a view of the step takes it with what writes
 * it (`lib/heldAnswers.ts`), and what is sent.
 */
type HeldGate = {
  run: RunDetail;
  step: StepView;
  so: AnswersSoFar;
  owed: FileAnswers;
  answers: GateAnswers;
  sending: Sending;
};

/** The state of the gate of `step`, at its current try: started again with the next, and once the run is read past the gate. */
function useGate(run: RunDetail, step: StepView) {
  const { draft, touched, forget } = useGateDraft(run.id, step);
  const [changed, setChanged] = useState<ChangeAnswers>(UNSAID);
  const [amounts, setAmounts] = useState<Amounts>({});
  const sending = useSending(run.id, step.name, forget);
  const owed = useFileAnswers(step);
  const turn = `${step.current?.try ?? 0}/${gateOfStep(run, step) === null ? 'past' : 'waits'}`;
  const { setAnswers } = owed;
  const [approved, declined, asked] = [sending.approval.reset, sending.declining.reset, sending.sendBack.reset];
  useEffect(
    () => () => {
      setChanged(UNSAID);
      setAmounts({});
      setAnswers({ drafts: [], writing: [] });
      approved();
      declined();
      asked();
    },
    [turn, setAnswers, approved, declined, asked],
  );
  return {
    run,
    step,
    so: {
      questions: askedIn(step.closeout),
      draft,
      touched,
      budgets: step.gate?.budgets?.from === 'proposed' ? step.gate.budgets : null,
      amounts,
      changes: step.gate?.changes ?? [],
      changed,
      waits: asksOf(step.stepAsks, 'wait'),
    },
    owed,
    answers: {
      step: step.name,
      taken: sending.taken !== null,
      amounts,
      changed,
      judged: owed.answers,
      does: { amounts: setAmounts, changes: setChanged, files: setAnswers },
    },
    sending,
  } satisfies HeldGate;
}

/** The gate held around what draws it. */
const Held = createContext<HeldGate | null>(null);

/** The gate `GateHeld` holds around what reads it. */
export function useHeldGate() {
  const held = useContext(Held);
  if (held === null) throw new Error('Draw a gate inside GateHeld.');
  return held;
}

/** The state of one step's gate, given to what is under it. */
function HeldStep({ run, step, children }: { run: RunDetail; step: StepView; children: ReactNode }) {
  const held = useGate(run, step);
  return (
    <Held.Provider value={held}>
      <HeldAnswers.Provider value={held.answers}>{children}</HeldAnswers.Provider>
    </Held.Provider>
  );
}

/**
 * Holds the gate of `step` for what is drawn under it.
 * @param props.run The run's view.
 * @param props.step The gated step, whichever try it shows: the gate is always of its current one.
 * @param props.children What draws the gate, wherever under this.
 */
export function GateHeld({ run, step, children }: { run: RunDetail; step: StepView; children: ReactNode }) {
  const own = atCurrentTry(step);
  const at = own === step ? run : { ...run, steps: run.steps.map((one) => (one.name === own.name ? own : one)) };
  return (
    <HeldStep key={own.name} run={at} step={own}>
      {children}
    </HeldStep>
  );
}

/**
 * Send back, as the gate offers it: none once its files are answered so that the press says all.
 * @param step The gated step's name.
 * @param so What the person has answered so far.
 * @param owed What they have answered of its files.
 * @param sending What is on its way.
 */
export function backOf(step: string, so: AnswersSoFar, owed: FileAnswers, sending: Sending) {
  const { questions, draft, touched } = so;
  const { files } = owed.body;
  if (files === undefined) {
    const said = { step, to: step, questions, draft: touched ? draft : {} };
    return {
      waits: sendBackWaits(said),
      bare: sendBackBody({ ...said, mode: 'continue', objection: '' }).answers !== undefined,
      modes: true,
      sending: sending.sendBack,
      onSend: (objection: string, mode: RetryMode, decided: Decided) =>
        sending.sendBack.mutate({ ...sendBackBody({ ...said, mode, objection }), decided }),
    };
  }
  if (owed.press === 'approve' || owed.declined) return null;
  return {
    waits: owed.writing,
    bare: false,
    modes: false,
    sending: sending.declining,
    onSend: (objection: string, _mode: RetryMode, decided: Decided) => sending.declining.mutate({ files, message: objection, decided }),
  };
}

/**
 * What an approval sends: the answers to the questions the step asks, where it asks any, in the order asked; and the words, where any were
 * written — beside answers, their note; and the budgets the person changed (`budgetsGiven`), where they changed any, and no `budgets` at
 * all where they changed none, so the package writes the step's proposal as it stands.
 *
 * @param questions the questions the step asks, none where it asks none
 * @param draft what the person chose and wrote for each question
 * @param words the words written beside the approval, empty where none
 * @param given the budgets the person changed, none where they changed none
 * @param declined the changes the person unchecked at the gate, none where they unchecked none
 * @param accepted the changes that widen access the person said yes to, none where they said yes to none
 */
export const approvalBody = (
  questions: readonly Frozen<Question>[],
  draft: Draft,
  words: string,
  given: readonly GivenBudget[] = [],
  declined: readonly { node: string; name: string }[] = [],
  accepted: readonly { node: string; name: string }[] = [],
) => ({
  ...(questions.length ? { answers: answersFrom(questions, draft) } : {}),
  ...(words.trim() ? { message: words } : {}),
  ...(given.length ? { budgets: given.map(({ step, usd }) => ({ step, usd })) } : {}),
  ...(declined.length ? { declined: [...declined] } : {}),
  ...(accepted.length ? { accepted: [...accepted] } : {}),
});

/**
 * The questions a send-back waits on, since the answers go all or none: those left unanswered once some are answered, where it goes to the
 * gated step itself — none while nothing is answered, or everything, and none where it goes to another step.
 */
export const sendBackWaits = ({
  step,
  to,
  questions,
  draft,
}: {
  step: string;
  to: string;
  questions: readonly Frozen<Question>[];
  draft: Draft;
}) => {
  const left = unanswered(questions, draft);
  return (to === step && left.length < questions.length ? left : []) satisfies string[];
};

/**
 * What a send-back sends: the step it names and how, with the objection as its message. Sent to the gated step itself where it asks
 * questions and every one is answered, it carries the answers too, the objection then their note and left out when empty; to another
 * step, or with any question unanswered, no answers at all.
 */
export const sendBackBody = ({
  step,
  to,
  mode,
  objection,
  questions,
  draft,
}: {
  step: string;
  to: string;
  mode: RetryMode;
  objection: string;
  questions: readonly Frozen<Question>[];
  draft: Draft;
}) => {
  const answered = to === step && questions.length > 0 && unanswered(questions, draft).length === 0;
  if (!answered)
    return { mode, message: objection, step: to } satisfies {
      mode: RetryMode;
      step: string;
      message?: string;
      answers?: QuestionAnswer[];
    } as { mode: RetryMode; step: string; message?: string; answers?: QuestionAnswer[] };
  return { mode, step: to, answers: answersFrom(questions, draft), ...(objection.trim() ? { message: objection } : {}) } satisfies {
    mode: RetryMode;
    step: string;
    message?: string;
    answers?: QuestionAnswer[];
  } as { mode: RetryMode; step: string; message?: string; answers?: QuestionAnswer[] };
};

/**
 * What a gate says the moment a person's word is taken, until the run is read again and the step's own note says it: the step the word was
 * about, and what the next tick does with it.
 *
 * An approval is about the gated step, and what follows it is filed. A send-back is about the step whose try was asked for.
 *
 * @param taken what the api took: an approval, an ask for a try of some step, or the step and try declined files sent the work back to
 * @param step the gated step
 */
export const takenOf = (
  taken: { approved: number } | { asked: { try: number; stopFirst: boolean }; step: string } | { try: number; step: string },
  step: string,
) => {
  if ('approved' in taken) return { named: step, said: `is approved, try ${taken.approved}. The run picks it up next.` };
  return { named: taken.step, said: askedSaid('asked' in taken ? taken.asked : { try: taken.try, stopFirst: false }) };
};
