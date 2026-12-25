/**
 * `nemia approve`, an entry of the command table: a step's try approved at its gate, with the person's words or their answers to the
 * questions the step asks (`--answer`, `typedAnswers`), or a loop out of rounds ended as it stands, with the person's words (what `nemia
 * accept` was, decision 7: `approveForm`), and what the next tick files because of it.
 */
import { RunId } from '../record/record.model.ts';
import { StoreRoot } from '../config/root.store.ts';
import { Effect, Schema } from 'effect';
import { type Actor, APPROVE_WORDS, approveRefusal, RunApprove, type CauseCode } from 'objects';
import { CallerGiven } from '../caller/caller.model.ts';
import { actorOf } from '../caller/index.ts';
import { Invalid } from '../refusal/refusal.ts';
import { acceptWordsRefusal } from '../round/round.ts';
import { acceptRun } from '../round/round.verb.ts';
import { approveForm } from './form.verb.ts';
import { checked, type Served } from '../command/entry.verb.ts';
import { givenAnswers, typedAnswers } from '../question/asked.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { approveRun, takeBackRun } from './gate.verb.ts';
import { takeBackAsk } from '../take-back/take-back.verb.ts';
import { askTakenAt } from '../take-back/take-back.ts';
import { acceptanceOf } from '../status/status.ts';
import { approvalOf } from '../wait-point/wait-point.ts';
import type { Run } from '../record/record.ts';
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
  caller: Schema.optionalKey(CallerGiven),
});
export type ApproveInput = typeof ApproveInput.Type;

/** Who a caller is on the record it leaves, none where no caller was handed. */
const whoActs = (caller: ApproveInput['caller']) => caller && actorOf(caller);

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
  return budgetsTyped(input).length || input.decline?.length || input.declined?.length || input.accept?.length || input.accepted?.length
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
  const { acceptance, file } = yield* acceptRun(runId, step, words, whoActs(caller));
  const waited = (yield* stepsOf(yield* door.read(RunId.read(runId)))).some((s) => s.after.includes(acceptance.step));
  const { step: looping, try: tryNo, at, message } = acceptance;
  const by = acceptance.actor ? { actor: acceptance.actor } : {};
  const next: Next = waited ? 'waiting' : 'nothing';
  return { step: looping, try: tryNo, at, message, file, ...by, next, loop: true, caps: [] };
});

/** The field of the first thing a take-back was given that it takes none of, or null: its message, answers, declines or budgets. */
const offGiven = (input: ApproveInput) => {
  if (input.message !== undefined) return 'payload.message';
  if (input.answers?.length) return 'payload.answers';
  if (input.declined?.length || input.accepted?.length) return 'payload.declined';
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
        message: `--off takes back an approval and gives none, so it takes no message, answers, budgets or declines: nemia approve ${runId} ${step ?? '<step>'} --off.`,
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
  const of = run === undefined || approvalOf(run, step) ? undefined : yield* otherAsk(run, step);
  if (run === undefined || of === undefined) {
    const { approval, file, takenBack: back } = yield* takeBackRun(runId, step, caller);
    return {
      step,
      try: approval.try,
      at: approval.at,
      message: approval.message ?? null,
      file,
      ...(approval.actor ? { actor: approval.actor } : {}),
      loop: false,
      caps: [],
      takenBack: back,
    };
  }
  return yield* askTakenBack(run, of, step, whoActs(caller));
});

/** An acceptance, or a stray at the gate's key, taken back (`takeBackAsk`), answered in an approval's shape. */
const askTakenBack = Effect.fnUntraced(function* (run: Run, of: 'loop' | 'gate', step: string, actor: Actor | undefined) {
  const accepted = of === 'loop' ? acceptanceOf(run, step) : undefined;
  const taken = yield* takeBackAsk(run.id, of, step, actor);
  return {
    step: taken.step,
    try: taken.key.n,
    at: accepted?.at ?? taken.takenBack.at,
    message: accepted?.message ?? null,
    file: taken.file,
    ...(accepted?.actor ? { actor: accepted.actor } : {}),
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

/**
 * `nemia approve`: a step's try approved at its gate, or a loop out of rounds ended as it stands; what the next tick files because of it,
 * and the file the approval is written to, and who gave it (`actor`) where the caller was handed. `loop` says which. With `off`, the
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
    next?: Next;
    loop: boolean;
    caps: Array<{ step: string; usd: number; above: boolean; workflow: number | null }>;
    hold?: { runs: string[]; cards: string[] } | null;
    takenBack?: { at: string; actor?: Actor };
    stray?: true;
  },
  ApproveInput
> = {
  ...APPROVE_WORDS,
  input: ApproveInput,
  handler: Effect.fnUntraced(function* (input: ApproveInput) {
    const home = yield* StoreRoot;
    const { answers: _answers, budgets: _budgets, declined: _declined, accepted: _accepted, caller, ...flags } = input;
    const actor = whoActs(caller);
    yield* checked(approveRefusal(flags));
    const { runId, step } = input;
    if (input.off === true) return yield* takenBack(input);
    const words = input.message;
    if ((yield* approveForm(runId, step)) === 'loop') return yield* loopAccepted(input);
    const gated = step ?? '';
    const given = givenBudgets(input);
    if (typeof given === 'string')
      return yield* Effect.fail(commandRefused(runId, { cause: 'FieldValueInvalid', field: 'payload.budgets', message: given }));
    const changes = givenChanges(input);
    if (typeof changes === 'string')
      return yield* Effect.fail(commandRefused(runId, { cause: 'FieldValueInvalid', field: 'payload.declined', message: changes }));
    const typed = input.answer ?? [];
    const message =
      input.answers !== undefined
        ? yield* givenAnswers(runId, gated, input.answers, { note: words, approval: true, home, actor })
        : typed.length
          ? yield* typedAnswers(runId, gated, typed, { note: words, approval: true, actor })
          : words;
    const { approval, file, caps, above, hold } = yield* approveRun(runId, gated, message, given, caller, changes);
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
      ...(approval.actor ? { actor: approval.actor } : {}),
      next,
      loop: false,
      caps: capped,
      hold: hold === null ? null : { runs: [...hold.until], cards: [...(hold.cards ?? [])] },
      ...(approval.declined?.length ? { declined: approval.declined } : {}),
      ...(approval.accepted?.length ? { accepted: approval.accepted } : {}),
    };
  }),
};
