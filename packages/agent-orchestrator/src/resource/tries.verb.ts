/**
 * A step's tries, earliest first, each with its attempts and how it signed off, as the run's record keeps them — and, of the revisions a
 * try ran on, the two drifts the run page shows: how the workflow folder has moved away from the steps the run started with (`driftOf`),
 * a name-level difference said as a warning; the kinds behind the files are the orchestrator's (`driftNow`). And what a person
 * said of the try a step is on: its gate's approval, or a loop's acceptance, which is `nemia approve` of a loop (`gateOf`).
 */
import { gateRoleNamed } from '../gate/answer.verb.ts';
import { tallyValuesIn } from '../tally/tally.ts';
import { endWords, type AttemptEnd, type EngineOutcome } from '../views/views-words.ts';
import { DEFAULT_HARNESS } from '../harness/harness.ts';
import { sessionRanOn, type SessionHarness, type SessionRelease } from '../release/index.ts';
import type { RetryAsk } from '../retry/index.ts';
import { bare, type TaskView, type Views } from '../summary/reads.verb.ts';
import { wordOf } from '../summary/judged.verb.ts';
import { ENGINE_REASON, PHASE_OF, type AnswerVia, type StepPhase, type StepReason, type WaitOn } from '../feed/index.ts';
import {
  acceptanceOf,
  answerOf,
  approvalOf,
  hasGate,
  type Asked,
  askedQuestions,
  declaredOutput,
  type EarlierTry,
  parseCloseout,
  roundIn,
  type Run,
  tryNote,
} from '../run.ts';
import { LOOP_REPLIES, outputFields, outputOwners, type StepSpec } from '../workflow.ts';
import type { OutputOwner, StepOutput, StepView } from '../step/step.ts';
import { closeoutRefusals, questionRefusals } from '../question/index.ts';
import { asksRefusals, stepAsksOf } from '../step-asks/step-asks.ts';
import type { TryAsked } from '../../contracts/try-asked.contract.ts';
import { tryAskedOf } from './try-asked.ts';
import { viewServed, withHeld } from '../view/index.ts';
import type { StepCost } from '../costs/index.ts';
import { gateBudgets, type GateBudgets } from '../gate-budgets/gate-budgets.ts';
import type { FilesAnswered, GateAnswers, GateFiles } from 'objects';
import { fileSaysOf, filesAnsweredServed, gateFilesServed } from '../gate-files/gate-files.ts';
import { gateChanges, NOT_JUDGED, type GateChange, type Judged } from '../gate-changes/gate-changes.ts';
import { checkAlone } from '../record/record.ts';
import { runNamespace } from '../run-list/index.ts';
import type { SpendOf } from '../status/status.ts';
import { filedOwed } from '../pinned/pinned.ts';
import type { Closeout } from '../closeout/index.ts';
import { attemptVerdict } from '../check/index.ts';
import { commandSaid, commandSignedOff, commandWords, isCommandNode } from '../command-node/index.ts';
import type { CommandPrintedRead } from '../command-node/command-node.verb.ts';
import { commandAnswer } from '../script/script.store.ts';
import { artifactsDir } from '../store-files/paths.store.ts';
import { typeOf } from './file-type.ts';
import { workFolderOf } from './files.store.ts';
import { filesNamed, nameUnder, valueOf, type StepArtifact, type StepValue } from '../step-files/step-files.ts';
import { checksIn, decidingCheck, severalChecks, type CheckStderr, type StepCheck } from './checks.verb.ts';
import {
  authoredViewOf,
  defaultViewOf,
  fieldKey,
  fieldNodeOf,
  defaultGateViewOf,
  gateViewOf,
  gateWithAsked,
  gateWrittenOf,
  knownViewOf,
  type Actor,
  type FieldShape,
  filesHandedOf,
  type FilesHanded,
  type GateAsks,
  type GateFill,
  type Outcome,
  type ViewField,
  type ViewSource,
} from 'objects';

/**
 * A person's approval of the try a gated step is on (`approvalOf`), off their file (`nemia approve`): the try, when, and the words given
 * with it — handed to every step after the gate under `## Approved` — null where none were; and, where they answered the step's questions,
 * the answers and the note beside them as data.
 */
export type StepApproval = { try: number; at: string; message: string | null; answers?: GateAnswers; note?: string };

/**
 * A gated step's gate: its own `gate: true`, or one the run was started with (`hasGate`). `awaiting` while it waits at it — signed off,
 * verified first where it has a check, and the try it is on not approved: `nemia get runs`'s `awaiting approval`, whatever else is asked
 * of it. And `approval`, once a person approved that try. Neither, for a gated step not signed off yet. A looping step a person approved
 * out of rounds as it stands (`nemia approve` of a loop, its acceptance) has one too, never awaiting, its approval that acceptance: the
 * Run says the two one way, as the command does. `budgets`: the caps its step proposes for the steps after it, or those its approval set
 * (`gateBudgets`); absent where there are none. `files`: those the gate asks a yes for (`gateFilesServed`); absent for a gate that asks
 * about none.
 */
export type StepGate = {
  awaiting: boolean;
  approval: StepApproval | null;
  budgets?: GateBudgets;
  changes?: GateChange[];
  files?: GateFiles;
};

/**
 * A person's acceptance of a loop out of rounds, on the try its looping step is on (`acceptanceOf`), off their file (`nemia approve`): the
 * try, when, and the words given. The step's closeout still says `again: true` — the acceptance does not rewrite what the reviewer said —
 * so whoever reads the step's last word needs this beside it, or a gate after the loop reads as if another round were still asked for.
 */
export type StepAcceptance = { try: number; at: string; message: string };

/** A loop's target's answer to one finding it was handed, as its closeout gave it. */
export type StepReply = { finding: string; answer: string; why: string };

/**
 * How a step signed off, when it did.
 *
 * `output` is what it gave of the fields its `output:` declares, and `missing` those it did not (`declaredOutput`). `replies`
 * is a loop's target's answer to each finding it was handed, when its closeout gave them. `artifacts` are the files it named,
 * each its path alone (`filesNamed`), what is known of it laid by a read that asks the files (`pairedTries`); `values` the values it
 * handed on, each with a `link` where it is an http(s) address (`valueOf`).
 *
 * `apiVersion` is the version it was given in, null for one given before v1, which is converted on read; `summary` is one line, cut
 * (`summaryLine`), and `body` the markdown beneath it, null for none. `refused` is what the run refuses of its envelope
 * and its question fields (`closeoutRefusals`), each a sentence.
 *
 * `schema` is the JSON Schema of each field asked about — given or missing — off the workflow the run froze, so the board can
 * draw a value by what it was declared to be and say what a field means. `raw` is the statement as the engine recorded it,
 * untouched: the fields above are read forgivingly (`parseCloseout`, `replyOf`), and a person may want what the agent said.
 *
 * `tallies` is each count its step declares (`tally:`), valued by `tallyValuesIn` off this closeout, in the step's order,
 * empty where it declares
 * none. `shapes` is the shape (objects' `FIELD_SHAPES`) of each field of `schema` its step's output marked by `x-shape`, absent where it
 * marked none — as on a run frozen before shapes were kept. `owners` is who declares each field of `schema` (`outputOwners`), its agent
 * or the step, with the schema file, off the same frozen step; absent where that is not known, as on a run frozen before it was kept.
 *
 * `questions` is what it asks a person through its question fields (`askedQuestions`): each field whose schema is the package's shape
 * of questions and whose value decodes as them, in the schema's order. Empty for a closeout that asks none; a field that does not decode
 * is in `output` alone, drawn as any other, and `refused` says why.
 *
 * `view` is what a surface draws of it (`viewServed`): the view its step's author wrote (`StepView`), filled for this closeout (objects'
 * `authoredViewOf`), or else the default view of its given fields (`defaultViewOf`), checked and resolved, with its `source`; absent where
 * it draws nothing. A node names its field and repeats no value: a surface reads it from `output` (objects' `partPropsOf`).
 *
 * `gateView` is what its gate shows of it: the view the step's author wrote for it (`gateView:`), filled for this closeout (objects'
 * `gateViewOf`), or else Nemia's (`defaultGateViewOf`), checked and resolved the same, with what approving acts on added where it shows
 * none of it (`gateWithAsked`), and its `source`; absent on a step with no gate and on an earlier try.
 */
export type StepCloseout = {
  apiVersion: string | null;
  outcome: Outcome;
  summary: string;
  body: string | null;
  needs: string | null;
  artifacts: StepArtifact[];
  values: StepValue[];
  refused: string[];
  output: Record<string, unknown>;
  missing: string[];
  replies: StepReply[] | null;
  schema: Record<string, unknown>;
  shapes?: Record<string, FieldShape>;
  owners?: Record<string, OutputOwner>;
  tallies: { tally: string; value: number | null }[];
  questions: Asked[];
  raw: unknown;
  view?: NonNullable<ReturnType<typeof viewServed>> & { source: ViewSource };
  gateView?: NonNullable<ReturnType<typeof viewServed>> & { source: ViewSource };
};

/**
 * A closing statement that `parseCloseout` could not read: its words for why, and the statement as it came. On the step and on each
 * try (`StepTry.unreadable`), where `closeout` is null.
 */
export type StepUnreadable = { error: string; raw: unknown };

/**
 * One try of a step, as the run's record keeps it: the tries behind the current one (`StepRecord.tries`), then the current.
 *
 * `try` counts from 1, and `round` is the round of its loop the try was filed in (`roundIn`). `cause` is what replaced it (`TryCause`) —
 * `round`, `merge`, `retries`, or the mode a person asked for — and null on the current try, which `current` marks. `note` is how the
 * try was reached, in `nemia get runs`'s words (`tryNote`), and null on the first. `status` on the current try is the step's word, as on
 * the step; on an earlier one, the engine's own word for its task — `succeeded`, `failed` — since `nemia get runs` words only the try
 * that decides the step. `attempts`, `check` and `closeout` are the try's own, in the step's shapes.
 */
export type StepTry = {
  try: number;
  round: number;
  cause: EarlierTry['cause'] | null;
  /** On a try whose work was sent back, by a merge or at the step's gate: who sent it back and what for, each where the ask said it. */
  sentBack?: { by?: Actor; message?: string };
  current: boolean;
  taskId: string | null;
  note: string | null;
  /**
   * Where the try stands, as codes: the step's own on the current try, and on an earlier one the codes of its task's engine word
   * (`ENGINE_REASON`, `PHASE_OF`). `message` is the try's word, shown and never compared.
   */
  phase: StepPhase;
  reason: StepReason;
  /** What a `Waiting` try waits on; null for any other reason. */
  on: WaitOn | null;
  /** Where an `AwaitingAnswer` try's answer is asked; null for any other reason. */
  via: AnswerVia | null;
  message: string;
  attempts: StepAttempts;
  check: StepCheck | null;
  /** Every check of the try, in the step's order (`checksIn`); `check` is the one it is judged by (`decidingCheck`). */
  checks?: readonly StepCheck[];
  closeout: StepCloseout | null;
  /** What it asked of a person, as counts (`tryAskedOf`): null where that is not known, never for a try that asked nothing. */
  asked: TryAsked | null;
  /**
   * A statement the try gave that could not be read — why, and the statement as the engine recorded it — or null. `closeout` is null
   * then, and this is the only place what the agent said reaches the board.
   */
  unreadable: StepUnreadable | null;
  /**
   * What a person said to this try when they asked for it (`answerOf`, off their ask file): the answer `nemia decide` prints under the
   * `needs` of the try before as `your answer`. Null for a try nobody answered — and for every first try, which nobody asked for.
   */
  answer: string | null;
  /** Who gave that answer (`actor`, off the same ask file): absent where nobody answered, or the ask names no caller. */
  answeredBy?: Actor;
  /** The answers it was given at a gate that lists files, oldest first (`filesAnsweredServed`): absent where it was given none. */
  filesAnswered?: readonly FilesAnswered[];
};

/** A step's attempts as the engine's view has them: how many, and when and how the latest went. */
export type StepAttempts = {
  count: number;
  latest: {
    startedAt: string;
    /** How the attempt ended — `succeeded`, `failed`, `stopped` — as `endWords` says it; null while it runs. */
    ended: EngineOutcome | null;
    /** When it ended: the `at` of the engine's `ended` event, kept as `Attempt.endedAt`; null while it runs. */
    endedAt: string | null;
    /**
     * Why it ended (`AttemptEnd`, as `endWords` says it): the runtime's reason — `harness` when the harness said it ended, `lost` when the
     * engine stopped seeing it — or `budget` and `unsigned`, the orchestrator's; null while it runs.
     */
    reason: AttemptEnd | null;
    /**
     * The release its session ran on, off the image its attempt recorded (`sessionRelease`): an install's tag, or a checkout; null where
     * the attempt recorded none — one an older runtime ran, or one its runner could not say.
     */
    release: SessionRelease | null;
    /** Its harness, by the name its task was filed with, and the version the harness said it runs; null where it said none. */
    harness: SessionHarness | null;
    /** The model its session ran on, as the harness reported it (`Attempt.ranOn`); null where it said none. */
    model: string | null;
  } | null;
};

/**
 * A task's attempts on one turn, its current by default: a task held open and answered (`holdOpen`) is one try per turn under one id,
 * and an answer not yet started has no attempt on its turn, so the last attempt of the task is then the turn before's.
 */
const attemptsOn = (state: TaskView['state'] | undefined, turn?: number) =>
  (state
    ? state.attempts.filter((a) => (a.turn ?? 0) === (turn ?? state.inputs?.length ?? 0))
    : []) satisfies TaskView['state']['attempts'];

/**
 * How one try of a step signed off, off the engine's record of its turn's last attempt — as `closeoutOf` reads the current try's —
 * with what it gave of the fields its step declares, its `replies`, and the path of each file it named (`filesNamed`). Null for a
 * try that gave none, and for one whose closeout could not be read, which `unreadableIn` answers for. `replies` stand apart from the
 * declared fields: a loop's target owes them beside what its step declares, and they are shown as answers, not as a field. `schema` is
 * built with `fromEntries`, as `declaredOutput` builds its fields, so a field JSON names `__proto__` is a property of its own. The
 * current try's `missing` are of the fields it was filed with (`filedOwed`): one its step declares since a revision followed is not.
 * @param home The store's folder, which a file's absolute path is told by; nothing is read there.
 * @param run The run's record.
 * @param name The step's name.
 * @param step The step's spec, whose declared output is read.
 * @param taskId The try's task, or null where it has none.
 * @param views The engine's views of the run's tasks, by task id.
 * @param steps The run's steps, which a closeout's refusals are judged against.
 * @param printed What each ended command try printed last (`commandPrinted`), which a command's summary says where its answer gives none.
 * @param asks What approving its gate acts on (`gateAsksOf`), which its gate's view shows; null for a step with no gate and an earlier try.
 * @param turn The turn of its task the try was, the task's current one where absent.
 */
export function closeoutIn(
  home: string,
  run: Run,
  name: string,
  step: StepSpec,
  taskId: string | null,
  views: Views,
  steps: readonly StepSpec[],
  printed: CommandPrintedRead,
  asks: GateAsks | null,
  turn?: number,
) {
  const { said, c } = signedOffIn(step, taskId, taskId ? lastAttempt(views.get(taskId)?.state, turn) : undefined, printed);
  if (!c || 'error' in c) return null;
  const fields = outputFields(step).filter((field) => field !== LOOP_REPLIES);
  const { given, missing: lacked } = declaredOutput(step, c, fields);
  const owed = taskId === run.steps[name]?.taskId ? new Set(filedOwed(step, run, c)) : undefined;
  const missing = owed ? lacked.filter((field) => owed.has(field)) : lacked;
  const replies = c.output?.[LOOP_REPLIES];
  const declared = step.output?.schema.properties ?? {};
  const questions = askedQuestions(step, c);
  const dir = artifactsDir(home, run, name);
  const artifacts = filesNamed(dir, c, workFolderOf(run, name));
  const handed = artifacts.map(({ path }) => {
    const under = nameUnder(path, dir);
    return under === undefined ? { path } : { name: under, kind: typeOf(under).kind };
  });
  return {
    apiVersion: c.apiVersion ?? null,
    outcome: c.outcome,
    summary: c.summary,
    body: c.body ?? null,
    needs: c.needs ?? null,
    artifacts,
    values: (c.values ?? []).map(valueOf),
    refused: closeoutRefusals(step, c, steps),
    output: given,
    missing,
    replies: Array.isArray(replies) ? replies.map(replyOf) : null,
    schema: Object.fromEntries(fields.map((field) => [field, declared[field]])),
    ...shapesServed(step, fields),
    ...ownersServed(step, fields),
    tallies: (step.tally ?? []).flatMap((tally) => tallyValuesIn(tally, c.output)),
    questions,
    raw: said,
    ...viewsOf(fields, declared, step.output, given, questions, { handed: filesHandedOf(handed), asks }),
  } satisfies StepCloseout | null;
}

/**
 * What a try's last attempt said, as the statement the engine recorded and the closeout read off it: a session's own, or, for a
 * command node, the one its exit and answer sign (`commandSignedOff`) off its answer's text.
 * @param step The step's spec.
 * @param taskId The try's task, or null where it has none.
 * @param attempt The try's last attempt on its turn.
 * @param printed What each ended command try printed last (`commandPrinted`).
 */
function signedOffIn(step: StepSpec, taskId: string | null, attempt: ReturnType<typeof lastAttempt>, printed: CommandPrintedRead) {
  if (!isCommandNode(step)) {
    const said = attempt?.closeout;
    return { said, c: said === undefined ? undefined : parseCloseout(said) };
  }
  const c = taskId ? commandSignedOff(taskId, attempt, commandAnswer(step), printed.get(taskId)) : undefined;
  return { said: attempt?.terminationMessage ?? null, c };
}

/**
 * What a try asked of a person (`tryAskedOf`), off its closeout as `closeoutIn` reads it: its questions (`askedQuestions`), and the things
 * only a person can do (`stepAsksOf`), not known where the run refuses the fields either is in.
 */
const askedIn = (step: StepSpec, { c }: ReturnType<typeof signedOffIn>) =>
  tryAskedOf({
    read: c !== undefined && !('error' in c),
    refused: questionRefusals(step, c).length > 0 || asksRefusals(step, c).length > 0,
    questions: askedQuestions(step, c).flatMap((asked) => asked.questions).length,
    toDo: stepAsksOf(step, c).filter((ask) => ask.kind === 'do').length,
  });

const lastAttempt = (state: TaskView['state'] | undefined, turn?: number) => attemptsOn(state, turn).at(-1);

/**
 * The line a command step's try that ended non-zero said — its exit and the last line it printed on stderr — which signs no closeout and so
 * is served as the step's `lastLine`. Null for a step that is no command node, or whose try has not ended in a non-zero exit.
 * @param step The step's spec.
 * @param taskId The current try's task, or null where it has none.
 * @param views The engine's views of the run's tasks, by task id.
 * @param printed What each ended command try printed last (`commandPrinted`).
 */
export function commandWordsIn(step: StepSpec, taskId: string | null, views: Views, printed: CommandPrintedRead) {
  if (!isCommandNode(step) || !taskId) return null;
  const exit = attemptVerdict(attemptsOn(views.get(taskId)?.state).at(-1));
  if (typeof exit !== 'number' || exit === 0) return null;
  const own = undefined;
  return commandWords(commandSaid(exit, own, printed.get(taskId) ?? { stdout: undefined, stderr: undefined }));
}

/**
 * The views a closeout serves of the `fields` it gave, each read by its schema and its shape: the closeout's (`viewOf`), and, for a step
 * at a gate, its gate's (`gateViewIn`), which also reads the files the step handed on (`handed`) and shows what approving acts on
 * (`asks`).
 */
function viewsOf(
  fields: readonly string[],
  declared: Readonly<Record<string, unknown>>,
  output: StepOutput | undefined,
  given: Readonly<Record<string, unknown>>,
  questions: readonly Asked[],
  { handed, asks }: { handed: FilesHanded; asks: GateAsks | null },
) {
  const asked = questions.map((q) => q.field);
  const read = fields.map((name) => ({ name, schema: declared[name], shape: output?.shapes?.[name] ?? null, value: given[name] }));
  const nodes = read.map((field) => ({ name: field.name, node: fieldNodeOf(field, asked) }));
  const gateView = asks && gateViewIn(output?.gateView, read, { fields: nodes, output: given, handed, asks });
  return { ...viewOf(read, nodes, asked, given, output?.view), ...(gateView !== null && { gateView }) };
}

/** Each declared field with the node Nemia draws it by, or null where it holds nothing. */
type Nodes = readonly { name: string; node: ReturnType<typeof fieldNodeOf> }[];

/** The nodes of `nodes` that Nemia made for the view `spec`: those of the fields it places by name, and writes no node of. */
const pickedIn = (spec: Pick<StepView['spec'], 'elements'>, nodes: Nodes) =>
  nodes.filter(({ name }) => !Object.hasOwn(spec.elements, fieldKey(name)));

/**
 * What the gate shows of a closeout by the view `written` for it; null where nothing it reads is held, the files the step handed on among
 * it. A node whose value turned out not to be what its part takes is left out at serving, and the view is filled again without it, so no
 * heading is left over nothing.
 */
function gateAuthoredIn(written: StepView, fill: GateFill) {
  const spec = gateWrittenOf(knownViewOf(written.spec), fill.fields);
  const picked = pickedIn(spec, fill.fields);
  const filled = gateViewOf(spec, fill);
  const served = filled && viewServed(filled, fill.output, picked);
  if (!filled || !served) return null;
  const kept = Object.entries(filled.elements).filter(([key]) => Object.hasOwn(served.elements, key));
  if (kept.length === Object.keys(filled.elements).length) return served;
  const again = gateViewOf({ root: filled.root, elements: Object.fromEntries(kept) }, { ...fill, fields: [] });
  return again && viewServed(again, fill.output, picked);
}

/**
 * What the gate shows of a closeout: the view its step's author wrote for it, or else Nemia's default, checked and resolved, then what
 * approving acts on and neither shows (`gateWithAsked`), added over what was served, since a node left out there takes all it held with it.
 */
function gateViewIn(written: StepView | undefined, read: readonly ViewField[], fill: GateFill) {
  const authored = written === undefined ? null : gateAuthoredIn(written, fill);
  const served = authored ?? viewServed(defaultGateViewOf(read, fill), fill.output, fill.fields);
  return served && { ...gateWithAsked(served, fill), source: authored === null ? ('default' as const) : ('authored' as const) };
}

/**
 * The view a closeout serves: the one its step's author wrote, or else the default view of what it gave, checked and resolved
 * (`viewServed`); none where it draws nothing. A node of a part this catalog lacks, in a view another version froze, first gives its place
 * to Nemia's own (`knownViewOf`), here and in the gate's.
 */
function viewOf(
  read: readonly ViewField[],
  nodes: Nodes,
  asked: readonly string[],
  given: Readonly<Record<string, unknown>>,
  written: StepView | undefined,
) {
  if (written !== undefined) {
    const spec = knownViewOf(written.spec);
    const authored = viewServed(authoredViewOf(spec, nodes), given, pickedIn(spec, nodes));
    if (authored !== null) return { view: { ...withHeld(authored, nodes), source: 'authored' as const } };
  }
  const view = viewServed(defaultViewOf(read, asked), given, nodes);
  return view === null ? {} : { view: { ...view, source: 'default' as const } };
}

/** The shape of each of `fields` its step's output marked (`StepOutput.shapes`), as a closeout serves it: none where it marked none. */
function shapesServed(step: StepSpec, fields: readonly string[]) {
  const marked = step.output?.shapes ?? {};
  const shapes = Object.fromEntries(fields.flatMap((field) => (marked[field] === undefined ? [] : [[field, marked[field]]])));
  return Object.keys(shapes).length ? { shapes } : {};
}

/** Who declares each of `fields` (`outputOwners`), as a closeout serves it: none where none is known. */
function ownersServed(step: StepSpec, fields: readonly string[]) {
  const owners = outputOwners(step, fields);
  return Object.keys(owners).length ? { owners } : {};
}

/**
 * A try's statement that could not be read, off the same record as `closeoutIn`'s: why, and what it said, untouched.
 * @param taskId The try's task, or null where it has none.
 * @param views The engine's views of the run's tasks, by task id.
 * @param turn The turn of its task the try was, the task's current one where absent.
 */
export function unreadableIn(taskId: string | null, views: Views, turn?: number) {
  const said = taskId ? attemptsOn(views.get(taskId)?.state, turn).at(-1)?.closeout : undefined;
  if (said === undefined) return null;
  const c = parseCloseout(said);
  return ('error' in c ? { error: c.error, raw: said } : null) satisfies StepUnreadable | null as StepUnreadable | null;
}

/** One of a closeout's `replies`, forgivingly: the harness held it to its schema, and an agent filled it in. */
function replyOf(item: unknown) {
  const text = (value: unknown) => (typeof value === 'string' ? value : value === undefined ? '' : JSON.stringify(value));
  if (!item || typeof item !== 'object' || Array.isArray(item)) return { finding: text(item), answer: '', why: '' };
  const { finding, answer, why } = item as Record<string, unknown>;
  return { finding: text(finding), answer: text(answer), why: text(why) };
}

/**
 * The turn of its task the earlier try `at` of a step was, the tries `before` it being those the record keeps ahead of it: how many of them
 * share its task and were no recheck. A task held open and answered keeps each try a person answered under its one id, one turn each; a
 * recheck replaces only the check, on the same turn.
 * @param before The tries the record keeps ahead of it.
 * @param at The earlier try.
 */
export const turnOfTry = (before: readonly EarlierTry[], at: EarlierTry) =>
  before.filter((t) => t.taskId === at.taskId && !checkAlone(t.cause)).length;

/**
 * What a try the loop's work was sent back over says of it, as the api serves it: who sent it back and what for, each where the record
 * holds it; nothing for any other try, or one recorded before a send-back was kept.
 * @param t The earlier try.
 */
const sentBackIn = ({ sentBack }: EarlierTry) => {
  if (sentBack === undefined) return {};
  const { actor: by, message } = sentBack;
  return { sentBack: { ...(by ? { by } : {}), ...(message === undefined ? {} : { message }) } } satisfies Pick<StepTry, 'sentBack'>;
};

/** Who said what a try was asked for with, where words were said and the caller is known. */
const answeredByIn = (ask: ReturnType<typeof answerOf>) =>
  (ask?.message !== undefined && ask.actor ? { answeredBy: ask.actor } : {}) satisfies Pick<StepTry, 'answeredBy'> as Pick<
    StepTry,
    'answeredBy'
  >;

/** The answers the try `n` of a step was given at a gate of files, where it was given any (`filesAnsweredServed`). */
const filesAnsweredIn = (run: Run, name: string, n: number) => {
  const filesAnswered = filesAnsweredServed(run, name, n, approvalOf(run, name));
  return filesAnswered.length ? { filesAnswered } : {};
};

/**
 * A step's tries, earliest first: each one its record keeps behind the current (`StepRecord.tries`), then the current, whose codes, word,
 * check, closeout and attempts the step already has — its check's verdict the step's alone, never a try's. Off the views already read
 * (`viewsOf`), with no observation of its own: an earlier refused check's stderr is read before (`refusedStderr`), and its stdout is not
 * read. What a person said to each try is off the answers the
 * request read (the answers the Run door keeps).
 *
 * An earlier try is read on the turn of its task it was: a held task a person answered keeps each try they answered under its one id, and a
 * recheck replaces only the check, on the same task and turn, so it is no turn (as `turnsOf` counts them). Its status is `succeeded` for a
 * turn a person answered, which signed and ended `done` for it, the task's own word being the turn it is on now. What a person said to a
 * try, and how it was reached as `nemia get runs` words it — `answered`, when a person answered it — are read off the step's record as it
 * stood on that try, the tries behind it: `answerOf` reads a step's current try.
 * @param home The store's folder, which a file's absolute path is told by; nothing is read there.
 * @param run The run's record.
 * @param name The step's name.
 * @param steps The run's steps.
 * @param views The engine's views of the run's tasks, by task id.
 * @param current What the step already has of its current try.
 * @param answers What people said to the run's tries (the answers the Run door keeps).
 * @param stderr What each refused check printed on stderr, by its task (`refusedStderr`).
 * @param printed What each ended command try printed last (`commandPrinted`).
 * @param releases The store's real releases folder.
 * @param defined Whether the run's steps read: where they do not, no field of a closeout is known to ask, and so nothing of what it asked.
 */
export function triesOf(
  home: string,
  run: Run,
  name: string,
  steps: readonly StepSpec[],
  views: Views,
  current: Pick<StepTry, 'phase' | 'reason' | 'on' | 'via' | 'message' | 'check' | 'checks' | 'closeout' | 'unreadable' | 'attempts'> & {
    verdict?: unknown;
  },
  answers: readonly RetryAsk[],
  stderr: CheckStderr,
  printed: CommandPrintedRead,
  releases: string,
  defined: boolean,
) {
  const { verdict: _stepVerdict, ...now } = current;
  const step = steps.find((s) => s.name === name) ?? bare(name);
  const record = run.steps[name];
  const earlier = record?.tries ?? [];
  const offered = { runId: run.id, namespace: runNamespace(run.factory), current: false, waitsOnPerson: false, pastCap: false, loop: null };
  const checksAt = (t: EarlierTry, n: number) => {
    const checks = checksIn(step, t.check, views, stderr, { try: n, conditions: record?.earlierConditions?.[n], offered });
    return { check: decidingCheck(checks), ...severalChecks(checks) };
  };
  const turnAt = (t: EarlierTry, i: number) => turnOfTry(earlier.slice(0, i), t);
  const askedAt = (taskId: string | null, turn?: number) =>
    defined ? askedIn(step, signedOffIn(step, taskId, taskId ? lastAttempt(views.get(taskId)?.state, turn) : undefined, printed)) : null;
  const recordAt = (n: number) => ({ taskId: null, tries: earlier.slice(0, n - 1) });
  const askAt = (n: number) => answerOf({ ...run, steps: { ...run.steps, [name]: recordAt(n) } }, name, answers);
  const answerAt = (n: number) => (askAt(n)?.message ?? null) satisfies string | null;
  const answeredAt = (n: number) => ({ ...answeredByIn(askAt(n)), ...filesAnsweredIn(run, name, n) });
  const noteOf = (n: number) => tryNote(step, recordAt(n), steps, answerAt(n) !== null) || null;
  const earlierSaid = (t: EarlierTry, i: number) => {
    const word =
      t.taskId === null || turnAt(t, i) < (views.get(t.taskId)?.state.inputs?.length ?? 0) ? 'succeeded' : wordOf(views)(t.taskId);
    const { reason, on, via } = ENGINE_REASON[word];
    return { phase: PHASE_OF[reason], reason, on: on ?? null, via: via ?? null, message: word };
  };
  return [
    ...earlier.map(
      (t, i) =>
        ({
          try: i + 1,
          round: roundIn({ taskId: null, tries: earlier.slice(0, i) }),
          cause: t.cause,
          ...sentBackIn(t),
          current: false,
          taskId: t.taskId,
          note: noteOf(i + 1),
          ...earlierSaid(t, i),
          attempts: attemptsIn(t.taskId, views, releases, turnAt(t, i)),
          ...checksAt(t, i + 1),
          closeout: closeoutIn(home, run, name, step, t.taskId, views, steps, printed, null, turnAt(t, i)),
          asked: askedAt(t.taskId, turnAt(t, i)),
          unreadable: unreadableIn(t.taskId, views, turnAt(t, i)),
          answer: answerAt(i + 1),
          ...answeredAt(i + 1),
        }) satisfies StepTry,
    ),
    {
      try: earlier.length + 1,
      round: roundIn(record),
      cause: null,
      current: true,
      taskId: record?.taskId ?? null,
      note: noteOf(earlier.length + 1),
      ...now,
      asked: askedAt(record?.taskId ?? null),
      answer: answerAt(earlier.length + 1),
      ...answeredAt(earlier.length + 1),
    },
  ] satisfies StepTry[];
}

/**
 * A try's attempts (`StepAttempts`), off the engine's view of its task, on the turn it was (`attemptsOn`). A try with no task, or one the
 * engine has lost, has had none. How the latest ended is read through `endWords`: an end without the statement its task asked for is
 * `failed · unsigned`, the orchestrator's word, the runtime not judging it, and never the harness's `done` that the runtime records. What
 * it
 * ran on is its recorded image placed under `releases`, the store's real releases folder, and its harness's version (`sessionRanOn`).
 * @param taskId The try's task, or null where it has none.
 * @param views The engine's views of the run's tasks, by task id.
 * @param releases The store's real releases folder.
 * @param turn The turn of its task the try was, the task's current one where absent.
 */
export function attemptsIn(taskId: string | null, views: Views, releases: string, turn?: number) {
  const state = taskId ? views.get(taskId)?.state : undefined;
  const attempts = attemptsOn(state, turn);
  const latest = attempts.at(-1);
  return {
    count: attempts.length,
    latest:
      state && latest
        ? {
            startedAt: latest.startedAt,
            ...endWords(state, latest),
            endedAt: latest.endedAt ?? null,
            ...sessionRanOn(latest, state.harness ?? DEFAULT_HARNESS, releases),
            model: latest.ranOn ?? null,
          }
        : null,
  } satisfies StepAttempts;
}

/**
 * How the folder has moved away from the steps the run started with, or null if it has not.
 * @param run The run's record, its steps and whether it froze them.
 * @param workflows The workflow's steps as the folder holds them now.
 */
export function driftOf(run: Run, workflows: readonly StepSpec[]) {
  const inFolder = new Set(workflows.map((s) => s.name));
  const removed = Object.keys(run.steps).filter((name) => !inFolder.has(name));
  const added = workflows.map((s) => s.name).filter((name) => !Object.hasOwn(run.steps, name));
  const shown = run.stepsFiles !== undefined ? 'shown as the run froze it' : 'shown from the run record without spec or prose';
  const said = [
    ...(removed.length ? [`it no longer has ${removed.join(', ')}, ${shown}`] : []),
    ...(added.length
      ? [
          `it has ${added.join(', ')}, which the run did not start with${run.stepsFiles !== undefined ? ' and will never file, so it is not shown' : ''}`,
        ]
      : []),
  ];
  return said.length ? `The workflow folder ${run.workflowDir} has changed since this run started: ${said.join('; ')}.` : null;
}

/** The answers and the note an approval holds, as its gate serves them; nothing of one that holds none, or of a loop's acceptance. */
const answeredIn = (approved: ReturnType<typeof approvalOf>) => ({
  ...(approved?.answers === undefined ? {} : { answers: approved.answers }),
  ...(approved?.note === undefined ? {} : { note: approved.note }),
});

/** Whether a person decides at `step`: at its gate, or, for a loop, by the acceptance of the try it is on. */
const decidedAt = (run: Run, step: StepSpec) =>
  hasGate(step, run) || (step.loop !== undefined && acceptanceOf(run, step.name) !== undefined);

/**
 * What approving `step`'s gate acts on (`GateAsks`), which its view may not leave out: null for a step with no gate. The budgets, the
 * changes and the files are read as `gateOf` reads them, so nothing a gate lists is missing from its view; the questions and the things to
 * do are its own closeout's.
 * @param run The run's record.
 * @param step The step's spec.
 * @param steps The run's steps.
 * @param closeoutOf The closeout of a step by its name, or undefined where it has none.
 * @param spendOf What a task's sessions cost, by its id.
 */
export function gateAsksOf(
  run: Run,
  step: StepSpec,
  steps: readonly StepSpec[],
  closeoutOf: (step: string) => Closeout | { error: string } | undefined,
  spendOf: SpendOf,
) {
  if (!decidedAt(run, step)) return null;
  const said = closeoutOf(step.name);
  const files = gateFilesServed(run, step, undefined);
  return {
    questions: askedQuestions(step, said).flatMap(({ field, questions }) => (questions.length > 0 ? [field] : [])),
    asks: [...new Set(stepAsksOf(step, said).flatMap((ask) => (ask.kind === 'do' ? [ask.field] : [])))],
    files: files !== undefined && (files.items.length > 0 || files.unasked !== undefined || files.message !== null),
    changes: gateChanges(run, step, steps, closeoutOf) !== undefined,
    budgets: gateBudgets(run, step, steps, said, spendOf)?.from === 'proposed',
  } satisfies GateAsks;
}

/**
 * A step's gate (`StepGate`), or null for a step with none: whether it waits at it, by its reason (`AwaitingApproval`), and the approval of
 * the try it is on — or, for a looping step, the acceptance of that try as it stands (`acceptanceOf`), which `nemia approve` of a loop
 * writes, a gate of its own where the step has none. Off the record as the Run door composes it, with each approval and acceptance its
 * files hold, the step's closeout (`closeoutOf`) and what its tries cost (`spendOf`): no read of its own. The approval says who gave it
 * (`actor`) where its file does. A gate that names a role says its name; who holds it is read on each request (`RunDiskParts`).
 * @param run The run's record.
 * @param step The step's spec.
 * @param reason The step's reason as it stands.
 * @param steps The run's steps.
 * @param closeoutOf The closeout of a step by its name, or undefined where it has none.
 * @param spendOf What a task's sessions cost, by its id (`taskSpend`).
 * @param judged What the machinery judged of each definition item behind the gate, by node and name; none where absent.
 * @param costs What recent runs of the workflow cost, a line per step measured; none where nobody read them.
 */
export function gateOf(
  run: Run,
  step: StepSpec,
  reason: StepReason,
  steps: readonly StepSpec[],
  closeoutOf: (step: string) => Closeout | undefined,
  spendOf: SpendOf,
  judged: Judged = NOT_JUDGED,
  costs: readonly StepCost[] = [],
) {
  const accepted = step.loop ? acceptanceOf(run, step.name) : undefined;
  if (!decidedAt(run, step)) return null;
  const approved = approvalOf(run, step.name);
  const given = approved ?? accepted;
  const role = gateRoleNamed(step);
  const budgets = gateBudgets(run, step, steps, closeoutOf(step.name), spendOf, costs);
  const changes = gateChanges(run, step, steps, closeoutOf, judged);
  const files = gateFilesServed(run, step, approved, fileSaysOf(steps, step.name, closeoutOf));
  return {
    awaiting: reason === 'AwaitingApproval',
    ...(role === null ? {} : { role: { name: role } }),
    approval: given
      ? {
          try: given.try,
          at: given.at,
          message: given.message ?? null,
          ...answeredIn(approved),
          ...(given.actor ? { actor: given.actor } : {}),
        }
      : null,
    ...(budgets ? { budgets } : {}),
    ...(changes ? { changes } : {}),
    ...(files ? { files } : {}),
  };
}
