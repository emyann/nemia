/**
 * `nemia approve`, an entry of the command table: a step's try approved at its gate, with the person's words or their answers to the
 * questions the step asks (`--answer`, `typedAnswers`), or a loop out of rounds ended as it stands, with the person's words (what `nemia
 * accept` was, decision 7: `approveForm`), and what the next tick files because of it.
 */
import { RunId } from '../record/record.model.ts';
import { StoreRoot } from '../config/root.store.ts';
import { Effect, Schema } from 'effect';
import { type Actor, APPROVE_WORDS, approveRefusal, type Decided, RunApprove, type CauseCode } from 'objects';
import { CallerGiven } from '../caller/caller.model.ts';
import { decidedInvalid, actorOf } from '../caller/index.ts';
import { Invalid } from '../refusal/refusal.ts';
import { acceptWordsRefusal } from '../round/round.ts';
import { acceptRun } from '../round/round.verb.ts';
import { approveForm } from './form.verb.ts';
import { checked, type Served } from '../command/entry.verb.ts';
import { givenAnswers, typedAnswers, unansweredBy } from '../question/asked.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { approveRun, takeBackRun } from './gate.verb.ts';
import { takeBackAsk } from '../take-back/take-back.verb.ts';
import { askTakenAt } from '../take-back/take-back.ts';
import { acceptanceOf } from '../status/status.ts';
import { approvalOf } from '../wait-point/wait-point.ts';
import { tryOf, type Run } from '../record/record.ts';
import { declineAtGate, filesSaid, sentBackAsk, type FileSaid } from '../gate-files/answers.verb.ts';
import { filesReadOf } from '../gate-files/gate-files.ts';
import { dollarsOf } from '../keys/index.ts';
import { budgetArgs, type StepBudget } from '../budget/budget.ts';

/**
 * What `nemia approve` takes: the run and the step (none for a run's only loop), and the approval as the api is sent it (`objects`'
 * `RunApprove`) — its words, a person's `answers` by title and label, the caps it sets (`budgets`, by step and dollars) — with what the
 * command line types in their place: `answer`, the `--answer`s by number and letter, and `budget`, the `--budget`s as `<step>=<amount>`;
 * and who approves (`caller`), which the api hands and the approval keeps as its `actor` — none from the command line.
 */
export const ApproveInput = Schema.Struct({
  runId: Schema.String,
  step: Schema.optionalKey(Schema.String),
  ...RunApprove.fields,
  answer: Schema.optionalKey(Schema.Array(Schema.String)),
  budget: Schema.optionalKey(Schema.Array(Schema.String)),
  decline: Schema.optionalKey(Schema.Array(Schema.String)),
  accept: Schema.optionalKey(Schema.Array(Schema.String)),
  acceptFile: Schema.optionalKey(Schema.Array(Schema.String)),
  declineFile: Schema.optionalKey(Schema.Array(Schema.String)),
  caller: Schema.optionalKey(CallerGiven),
});
export type ApproveInput = typeof ApproveInput.Type;

/** Who a caller is on the record it leaves, none where no caller was handed. */
const whoActs = (caller: ApproveInput['caller']) => caller && actorOf(caller);

/** Who gave an answer, and whose decision it was where they said, as an approval's record holds both: each key where it has a value. */
const givenBy = ({ actor, decided }: { readonly actor?: Actor | undefined; readonly decided?: Decided | undefined }) => ({
  ...(actor === undefined ? {} : { actor }),
  ...(decided === undefined ? {} : { decided }),
});

/** The caps an approval gives, as `<step>=<amount>`: the `--budget`s typed, then the `budgets` sent by step and dollars (`budgetArgs`). */
const budgetsTyped = ({ budget, budgets }: ApproveInput) => [...(budget ?? []), ...budgetArgs(budgets ?? [])];

/**
 * The budgets an approval gives, each `<step>=<amount>` read as the step's name and dollars above zero (`dollarsOf`), or why one is not:
 * in words that show the line to type. Which steps they may name is the approval's (`approveRun`).
 */
function givenBudgets(input: ApproveInput) {
  const { runId, step } = input;
  const given: StepBudget[] = [];
  for (const typed of budgetsTyped(input)) {
    const at = typed.lastIndexOf('=');
    const name = at > 0 ? typed.slice(0, at).trim() : '';
    const usd = at > 0 ? dollarsOf(typed.slice(at + 1).trim()) : undefined;
    if (!name || usd === undefined)
      return `--budget ${typed} is not a step and an amount: give the step after the gate and its cap in dollars above zero, in digits — nemia approve ${runId} ${step ?? '<step>'} --budget <step>=<amount>, like --budget implement=60.`;
    given.push({ step: name, usd });
  }
  return given;
}

/**
 * The changes an approval answers, each `<node>/<name>` as typed (`--accept`, `--decline`) or a node and a name as sent (`accepted`,
 * `declined`), or why one is not: in words that show the line to type. Which items they may name is the approval's (`approveRun`).
 */
function givenChanges(input: ApproveInput) {
  const { runId, step } = input;
  const read = (
    flag: 'accept' | 'decline',
    typed: readonly string[] | undefined,
    sent: readonly { node: string; name: string }[] | undefined,
  ) => {
    const named: { node: string; name: string }[] = [];
    for (const one of typed ?? []) {
      const at = one.indexOf('/');
      const node = at > 0 ? one.slice(0, at).trim() : '';
      const name = at > 0 ? one.slice(at + 1).trim() : '';
      if (!node || !name)
        return `--${flag} ${one} is not a node and a change: give the node that applies it and the change's name, as nemia decide ${runId} lists them — nemia approve ${runId} ${step ?? '<step>'} --${flag} <node>/<name>.`;
      named.push({ node, name });
    }
    return [...named, ...(sent ?? []).map((d) => ({ node: d.node, name: d.name }))];
  };
  const accepted = read('accept', input.accept, input.accepted);
  if (typeof accepted === 'string') return accepted;
  const declined = read('decline', input.decline, input.declined);
  if (typeof declined === 'string') return declined;
  return { accepted, declined };
}

/** Whether an approval answers any file, typed or sent. */
const answersFiles = (input: ApproveInput) => Boolean(input.files?.length || input.acceptFile?.length || input.declineFile?.length);

/** The refusal of a file declined beside answers, budgets or changes: those belong to a yes, and the work goes back with none. */
function declineAlone(input: ApproveInput) {
  const declines = input.declineFile?.length || input.files?.some((f) => f.answer === 'decline');
  const beside = [input.answer, input.answers, input.budget, input.budgets, input.accept, input.accepted, input.decline, input.declined];
  if (!declines || !beside.some((given) => given?.length)) return null;
  return {
    cause: 'FieldValueNotSupported',
    field: 'payload.files',
    message: `a file declined sends the work back, so nothing else is answered beside it: nemia approve ${input.runId} ${input.step ?? '<step>'} --decline-file <path>="<what is wrong>". Give the answers, budgets and changes when you approve the rework.`,
  } satisfies Said;
}

/** What the next tick files once a step is approved: the step itself, what waits on it, or nothing, so its run can be decided. */
type Next = 'step' | 'waiting' | 'nothing';

/**
 * The refusal of an approval that ends a loop out of rounds given no words, or answers to questions, which a loop's end does not take: the
 * line that ends it, with the words it needs. Refused as what was typed, as `nemia accept` refused it, once the run is there to say which
 * yes is given; a run that is not there is refused as missing first.
 */
function loopRefusal({ runId, step, answer, answers, message }: ApproveInput) {
  const line = `nemia approve ${runId} ${step ?? '[<step>]'} --message "<why>"`;
  if (answer?.length || answers?.length)
    return {
      cause: 'FieldValueInvalid',
      field: 'payload.answers',
      message: `${step ?? `${runId}'s loop`} is out of rounds, not at a gate, and ending a loop takes your words, not answers to questions: ${line}. To go round once more instead: nemia retry ${runId} ${step ?? '[<step>]'} --round.`,
    } satisfies Said;
  const words = acceptWordsRefusal(message, `nemia approve ${runId} ${step ?? '[<step>]'}`);
  return words === null ? null : ({ cause: 'FieldValueRequired', field: 'payload.message', message: words } satisfies Said);
}

/** What a flag of `nemia approve` is refused for: its cause, the key of the request it is about, and the words. */
type Said = { readonly cause: CauseCode; readonly field?: string; readonly message: string };

/**
 * A flag of `nemia approve` refused, as `Invalid` on the run.
 * @param runId The run.
 * @param said The cause, its key and the words.
 */
const commandRefused = (runId: string, said: Said) =>
  new Invalid({
    message: said.message,
    details: { kind: 'Run', name: runId, causes: [{ reason: said.cause, ...(said.field === undefined ? {} : { field: said.field }) }] },
  });

/** The refusal of `--budget` on ending a loop out of rounds, which sets no cap, or null. */
function budgetsLoopRefusal(input: ApproveInput) {
  const { runId, step } = input;
  return answersFiles(input) ||
    budgetsTyped(input).length ||
    input.decline?.length ||
    input.declined?.length ||
    input.accept?.length ||
    input.accepted?.length
    ? ({
        cause: 'FieldValueInvalid',
        field: 'payload.budgets',
        message: `${step ?? `${runId}'s loop`} is out of rounds, not at a gate, and ending a loop sets no step's cap and declines no change: nemia approve ${runId} ${step ?? '[<step>]'} --message "<why>". To raise a step's cap, retry it with one: nemia retry ${runId} <step> --budget <amount>.`,
      } satisfies Said)
    : null;
}

/**
 * `nemia approve` of a loop out of rounds: its form refused first where the run is there to read (`budgetsLoopRefusal`, `loopRefusal`),
 * then the loop accepted as it stands (`acceptRun`), with who accepted it (`caller`) where it was handed.
 */
const loopAccepted = Effect.fnUntraced(function* (input: ApproveInput) {
  const { runId, step, message: words, caller } = input;
  const door = (yield* RunDoor).runs;
  const refused = (yield* door.exists(RunId.read(runId))) ? (budgetsLoopRefusal(input) ?? loopRefusal(input)) : null;
  if (refused) return yield* Effect.fail(commandRefused(runId, refused));
  const { run: _, acceptance, file, ...left } = yield* acceptRun(runId, step, words, whoActs(caller), input.decided);
  const waited = (yield* stepsOf(yield* door.read(RunId.read(runId)))).some((s) => s.after.includes(acceptance.step));
  const { step: looping, try: tryNo, at, message } = acceptance;
  const next: Next = waited ? 'waiting' : 'nothing';
  return { step: looping, try: tryNo, at, message, file, ...givenBy(acceptance), next, loop: true, caps: [], ...left };
});

/** The field of the first thing a take-back was given that it takes none of, or null: its message, answers, declines or budgets. */
const offGiven = (input: ApproveInput) => {
  if (input.message !== undefined) return 'payload.message';
  if (input.answers?.length) return 'payload.answers';
  if (input.declined?.length || input.accepted?.length) return 'payload.declined';
  if (answersFiles(input)) return 'payload.files';
  return input.budgets?.length ? 'payload.budgets' : null;
};

/**
 * `nemia approve --off`: the approval of a step that stands approved while nothing it approved has been filed, taken back (`takeBackRun`),
 * with who took it back (`actor`) where the caller was handed; where none stands, the acceptance of the loop the step closes, or a record
 * at the gate's key that reads as no approval (`takeBackAsk`, `otherAsk`), answered with `loop` or `stray`. It takes the step, and no
 * words, answers or caps (`approveRefusal` refuses them as typed; sent to the api, they are refused here). It answers no `next`: the
 * step waits at its gate again.
 */
const takenBack = Effect.fnUntraced(function* (input: ApproveInput) {
  const { runId, step, caller } = input;
  const given = offGiven(input);
  if (given !== null)
    return yield* Effect.fail(
      commandRefused(runId, {
        cause: 'FieldValueNotSupported',
        field: given,
        message: `--off takes back an approval and gives none, so it takes no message, answers, budgets, files or declines: nemia approve ${runId} ${step ?? '<step>'} --off.`,
      }),
    );
  if (step === undefined)
    return yield* Effect.fail(
      commandRefused(runId, {
        cause: 'FieldValueRequired',
        field: 'steps',
        message: `--off takes back the approval of a step, named: nemia approve ${runId} <step> --off, the step as nemia get runs ${runId} lists it.`,
      }),
    );
  const door = yield* RunDoor;
  const run = (yield* door.runs.exists(RunId.read(runId))) ? yield* door.runs.read(RunId.read(runId)) : undefined;
  const back = run === undefined || approvalOf(run, step) ? undefined : yield* sentBackAsk(run, step);
  if (run !== undefined && back !== undefined) return yield* sendBackTaken(run, step, back, caller);
  const of = run === undefined || approvalOf(run, step) ? undefined : yield* otherAsk(run, step);
  if (run === undefined || of === undefined) {
    const { approval, file, takenBack: taken } = yield* takeBackRun(runId, step, caller);
    return {
      step,
      try: approval.try,
      at: approval.at,
      message: approval.message ?? null,
      file,
      ...givenBy(approval),
      loop: false,
      caps: [],
      takenBack: taken,
    };
  }
  return yield* askTakenBack(run, of, step, caller);
});

/** A send-back from a gate of files, not filed yet, taken back (`takeBackAsk`): the gate waits again, and no file of it was accepted. */
const sendBackTaken = Effect.fnUntraced(function* (
  run: Run,
  step: string,
  back: { of: 'base' | 'try'; step: string; to: { step: string; try: number } },
  caller: ApproveInput['caller'],
) {
  const taken = yield* takeBackAsk(run.id, back.of, back.step, caller);
  const said = taken.ask ?? taken.round;
  return {
    step,
    try: tryOf(run, step),
    at: said?.at ?? taken.takenBack.at,
    message: taken.ask?.message ?? taken.round?.merge?.message ?? null,
    file: taken.file,
    ...givenBy(said ?? {}),
    loop: false,
    caps: [],
    takenBack: taken.takenBack,
    sentBack: back.to,
  };
});

/** An acceptance, or a stray at the gate's key, taken back (`takeBackAsk`), answered in an approval's shape. */
const askTakenBack = Effect.fnUntraced(function* (run: Run, of: 'loop' | 'gate', step: string, caller: ApproveInput['caller']) {
  const accepted = of === 'loop' ? acceptanceOf(run, step) : undefined;
  const taken = yield* takeBackAsk(run.id, of, step, caller);
  return {
    step: taken.step,
    try: taken.key.n,
    at: accepted?.at ?? taken.takenBack.at,
    message: accepted?.message ?? null,
    file: taken.file,
    ...givenBy(accepted ?? {}),
    loop: of === 'loop',
    caps: [],
    takenBack: taken.takenBack,
    ...(taken.stray ? { stray: true as const } : {}),
  };
});

/**
 * What `nemia approve <run> <step> --off` takes back where no approval of the step stands: the loop's acceptance where the step closes a
 * loop and something waits at its key, else a stray at the gate's key; else, of a looping step, its acceptance — which is then refused as
 * not asked — and of any other, undefined: the approval's take-back, which refuses it.
 */
const otherAsk = Effect.fnUntraced(function* (run: Run, step: string) {
  const door = yield* RunDoor;
  const steps = yield* stepsOf(run);
  const accept = askTakenAt('loop', steps, run, step);
  if (accept && (yield* door.asks.held(RunId.read(run.id), accept.key)) !== 'none') return 'loop' as const;
  const gate = askTakenAt('gate', steps, run, step);
  if (gate && (yield* door.asks.held(RunId.read(run.id), gate.key)) === 'stray') return 'gate' as const;
  return accept ? ('loop' as const) : undefined;
});

/** The answers of files an approval gives, typed and sent; the run is read only where one was typed. */
const filesGiven = Effect.fnUntraced(function* (input: ApproveInput, gated: string) {
  if (!answersFiles(input)) return [];
  const run = yield* (yield* RunDoor).runs.read(RunId.read(input.runId));
  return filesSaid(run, gated, { accept: input.acceptFile ?? [], decline: input.declineFile ?? [], sent: input.files ?? [] });
});

/** A file declined at the gate of `gated` (`declineAtGate`), answered in an approval's shape: nothing approved, and where the work went. */
const workSentBack = Effect.fnUntraced(function* (input: ApproveInput, gated: string, files: readonly FileSaid[]) {
  const alone = declineAlone(input);
  if (alone !== null) return yield* Effect.fail(commandRefused(input.runId, alone));
  const left = yield* unansweredBy(input.runId, gated, 'sendBack');
  const { run, to, at, message, file, actor, decided } = yield* declineAtGate(
    input.runId,
    gated,
    files,
    input.message,
    input.caller,
    input.decided,
  );
  const by = givenBy({ actor, decided });
  return { step: gated, try: tryOf(run, gated), at, message, file, ...by, loop: false, caps: [], sentBack: to, ...left };
});

/** How many files the gate of `gated` showed and did not ask about, which its approval accepts none of; nothing where there is none. */
const notAcceptedOf = (run: Run, gated: string) => {
  const read = filesReadOf(run.steps[gated]);
  const notAccepted = (read?.unasked?.length ?? 0) + (read?.unaskedMore ?? 0);
  return notAccepted === 0 ? {} : { notAccepted };
};

/** A step approved at its gate (`approveRun`), with the words, answers, caps, changes and files given; and what the next tick files. */
const stepApproved = Effect.fnUntraced(function* (input: ApproveInput, gated: string, yeses: Parameters<typeof approveRun>[6]) {
  const { runId, caller, message: words } = input;
  const home = yield* StoreRoot;
  const actor = whoActs(caller);
  const given = givenBudgets(input);
  if (typeof given === 'string')
    return yield* Effect.fail(commandRefused(runId, { cause: 'FieldValueInvalid', field: 'payload.budgets', message: given }));
  const changes = givenChanges(input);
  if (typeof changes === 'string')
    return yield* Effect.fail(commandRefused(runId, { cause: 'FieldValueInvalid', field: 'payload.declined', message: changes }));
  const typed = input.answer ?? [];
  const said =
    input.answers !== undefined
      ? yield* givenAnswers(runId, gated, input.answers, { note: words, approval: true, home, actor })
      : typed.length
        ? yield* typedAnswers(runId, gated, typed, { note: words, approval: true, actor })
        : undefined;
  const { approval, file, caps, above, hold } = yield* approveRun(
    runId,
    gated,
    said === undefined ? words : said.message,
    given,
    caller,
    { ...changes, ...(said === undefined ? {} : { said }), decided: input.decided },
    yeses,
  );
  const after = yield* (yield* RunDoor).runs.read(RunId.read(runId));
  const ceilings = yield* stepsOf(after);
  const next: Next = !after.steps[gated]?.taskId
    ? 'step'
    : (yield* stepsOf(after)).some((s) => s.after.includes(gated))
      ? 'waiting'
      : 'nothing';
  const capped = caps.map((c) => ({
    ...c,
    above: above.includes(c.step),
    workflow: ceilings.find((s) => s.name === c.step)?.budget ?? null,
  }));
  return {
    step: gated,
    try: approval.try,
    at: approval.at,
    message: approval.message ?? null,
    file,
    ...givenBy(approval),
    next,
    loop: false,
    caps: capped,
    hold: hold === null ? null : { runs: [...hold.until], cards: [...(hold.cards ?? [])] },
    ...(approval.declined?.length ? { declined: approval.declined } : {}),
    ...(approval.accepted?.length ? { accepted: approval.accepted } : {}),
    ...notAcceptedOf(after, gated),
  };
});

/**
 * `nemia approve`: a step's try approved at its gate, or a loop out of rounds ended as it stands; what the next tick files because of it,
 * and the file the approval is written to, who gave it (`actor`) where the caller was handed, and whose decision it was (`decided`) where
 * they say, which `decidedInvalid` may refuse before anything is written. `loop` says which. With `off`, the
 * approval taken back instead, as it was given, its file where it was set aside, and when and by whom (`takenBack`), and no `next`: the
 * step waits at its gate again.
 */
export const APPROVE: Served<
  {
    step: string;
    try: number;
    at: string;
    message: string | null;
    file: string;
    actor?: Actor;
    decided?: Decided;
    next?: Next;
    loop: boolean;
    caps: Array<{ step: string; usd: number; above: boolean; workflow: number | null }>;
    hold?: { runs: string[]; cards: string[] } | null;
    takenBack?: { at: string; actor?: Actor };
    stray?: true;
    sentBack?: { step: string; try: number };
    unanswered?: readonly string[];
    notAccepted?: number;
  },
  ApproveInput
> = {
  ...APPROVE_WORDS,
  input: ApproveInput,
  handler: Effect.fnUntraced(function* (input: ApproveInput) {
    const {
      answers: _answers,
      budgets: _budgets,
      declined: _declined,
      accepted: _accepted,
      files: _files,
      caller,
      decided,
      ...flags
    } = input;
    yield* checked(approveRefusal(flags));
    const { runId, step } = input;
    const unfit = decidedInvalid({ kind: 'Run', name: runId }, input.off !== true, caller, decided);
    if (unfit) return yield* unfit;
    if (input.off === true) return yield* takenBack(input);
    if ((yield* approveForm(runId, step)) === 'loop') return yield* loopAccepted(input);
    const gated = step ?? '';
    const files = yield* filesGiven(input, gated);
    const yeses = files.flatMap((f) => (f.answer === 'accept' ? [{ ...f, answer: f.answer }] : []));
    return files.length === yeses.length ? yield* stepApproved(input, gated, yeses) : yield* workSentBack(input, gated, files);
  }),
};
