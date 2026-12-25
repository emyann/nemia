/**
 * A loop's rounds: those due now (`roundsDue`) and the steps once one is filed (`roundFiled`), what `nemia retry --round` and `nemia
 * approve` ask and refuse (`roundAsk`, `acceptAsk`), and what `nemia get runs` and `nemia decide` say of a loop (`roundDueNote`,
 * `roundLines`). Pure.
 */
import { filedOn } from '../pinned/pinned.ts';
import { holdOf } from '../wait-point/wait-point.ts';
import { filesKept } from '../gate-files/gate-files.ts';
import { DEFAULT_ROUNDS, type StepSpec } from '../step/step.ts';
import {
  andList,
  askedOf,
  takesAsks,
  tryOf,
  type Acceptance,
  type CloseoutAsked,
  type Hold,
  type Run,
  type StepStatus,
  type TaskPhase,
} from '../record/record.ts';
import type { Closeout } from '../closeout/index.ts';
import { satisfiesAfter, stepMeaningOf, stopsFollowers } from '../step-meaning/step-meaning.ts';
import { runWords } from '../route/routed/index.ts';
import {
  acceptanceOf,
  askedAgain,
  capOf,
  loopOver,
  ownStatus,
  roundOf,
  roundWord,
  spentWord,
  standing,
  tryCommand,
  type Round,
  type RoundAsk,
  type Spend,
  type SpendOf,
} from '../status/status.ts';
import { budgetWord, dollars } from '../money/money.ts';
import { loopSpan } from '../workflow/index.ts';
import type { EarlierTry, TryCause } from '../retry/index.ts';
import { filesGoneRefusal, filesGoneWords, heldRefusal } from '../forget/prune/prune.ts';
import { heldOn, holdWord } from '../wait/wait.ts';
import type { Decision } from '../decide/decide.ts';
import { followersOf, mergeDue, mergeDueNote, mergeNote, mergeSpent, mergeWaits, stepWorking } from '../merge/merge.ts';
import type { Verdict } from '../check/index.ts';

/**
 * The rounds due now. Pure, and blind to cancellation on purpose, as `retriesDue` is: `assess` answers for a cancelled run, and `advance`
 * looks for a round a pass filed and never wrote down whatever became of the run after.
 *
 * A looping step verified — or unverified, with no check — whose closeout says `again: true`: below its cap, since at the cap `stepStatus`
 * says `exhausted`, and the run files the next round on the step's word. A loop that is `exhausted`: only a person's ask for the next
 * round, which names it, so it is honoured once. `again: false`, blocked, unsigned, a check that did not pass: nothing is due. A loop with
 * no round due goes again on an ask for `nemia refresh --base` (`mergeDue`), on the round it is on.
 *
 * A loop with a step over its budget goes round on nobody's word but a person's raising the cap: its looping step reads `over budget`, so
 * `again` files nothing, and a person's ask — at the cap, or below it — is due only with a `--budget` above what each of those steps has
 * cost.
 *
 * @param steps The workflow the run is judged by: its looping steps, and the steps of each loop.
 * @param run The run whose loops are read.
 * @param phaseOf The phase of each of the run's tasks, by its id, as the caller read them on this pass.
 * @param closeoutOf How each step signed off, or undefined where it has not: a looping step's `again`. Left out, none has.
 * @param askedCloseout Whether the engine's record of each task, by its id, asked it for a closeout (`CloseoutAsked`). Left out, none was.
 * @param asks What people asked for with `nemia retry --round`, and the run has not consumed. Left out, none.
 * @param spendOf What each task's sessions cost (`taskSpend`): what holds a loop whose step is over its budget.
 * @param verdictOf What each step's current check exited with (`exitVerdicts`), as the pass reads it: a check that refused holds a step
 *   over its budget (`standing`).
 */
export function roundsDue(
  steps: readonly StepSpec[],
  run: Run,
  phaseOf: (taskId: string) => TaskPhase,
  closeoutOf: (step: string) => Closeout | undefined = () => undefined,
  askedCloseout: (taskId: string) => CloseoutAsked = () => false,
  asks: readonly RoundAsk[] = [],
  spendOf: SpendOf = () => undefined,
  verdictOf: (step: string) => Verdict | undefined = () => undefined,
) {
  const due: Round[] = [];
  for (const step of steps) {
    if (!step.loop) continue;
    const { status, own } = standing(step, run, phaseOf, closeoutOf, askedCloseout, steps, spendOf, verdictOf);
    const round = roundOf(run, step.name) + 1;
    const again = satisfiesAfter(status) && askedAgain(step, run, closeoutOf);
    if (again) {
      due.push({ step: step.name, target: step.loop, round, by: 'again' });
      continue;
    }
    const sent =
      askedRound(steps, step, run, { status, own, round }, closeoutOf, asks, spendOf) ??
      mergeDue(steps, run, step, status, asks, (s) => stepWorking(run, s, phaseOf));
    if (sent) due.push(sent);
  }
  return due;
}

/**
 * The round a person asked for, due: the next round of an `exhausted` loop, or of one held over its budget with `again` said, at an ask
 * whose `--budget` is above what each step over its budget has cost — or undefined.
 *
 * @param at The looping step's status, its own, and the round it would go.
 */
function askedRound(
  steps: readonly StepSpec[],
  step: StepSpec,
  run: Run,
  at: { status: StepStatus; own: StepStatus; round: number },
  closeoutOf: (step: string) => Closeout | undefined,
  asks: readonly RoundAsk[],
  spendOf: SpendOf,
) {
  const over = loopOver(steps, step, run, spendOf);
  const above = Math.max(0, ...over.map((o) => o.spent.usd));
  const held = stepMeaningOf(at.status).budget === 'over' && satisfiesAfter(at.own) && askedAgain(step, run, closeoutOf);
  const ask =
    stepMeaningOf(at.status).outOfRounds || held
      ? asks.find((a) => a.step === step.name && a.round === at.round && (!over.length || (a.budget !== undefined && a.budget > above)))
      : undefined;
  if (!ask || !step.loop) return undefined;
  return {
    step: step.name,
    target: step.loop,
    round: at.round,
    by: 'ask',
    ...(over.length ? { budget: ask.budget, raise: over.map((o) => o.name) } : {}),
  } satisfies Round | undefined;
}

/**
 * What a merge keeps on each try it moves behind of who sent the work back, what for, and the commit it was at (`EarlierTry.sentBack`):
 * nothing on a round, or on an ask that says none of them.
 */
const sentBackBy = ({ merge, actor }: Round) => {
  const said = {
    ...(actor === undefined ? {} : { actor }),
    ...(merge?.message === undefined ? {} : { message: merge.message }),
    ...(merge?.head === undefined ? {} : { head: merge.head }),
  } satisfies EarlierTry['sentBack'];
  return merge && Object.keys(said).length ? { sentBack: said } : {};
};

/**
 * The run's steps once a round is filed. Pure.
 *
 * Every step of the loop moves its try behind it, `cause: 'round'` — `cause: 'merge'` on a merge, which spends no round — and keeps its
 * workspace and branch. The target's place is taken
 * by the task just filed, which continues its session. Every other step's is left unfiled, for `assess` to file once what it waits on is
 * verified — a new session, under its next try's id (`stepTaskId`). On work sent back from a gate that lists files, each accepted there is
 * kept on the gated step (`filesKept`). So the looping step's closeout that asked for the round is behind it,
 * and a pass that reads the record after this files no second round. A cap a person raised with the round is kept on each step it was
 * raised for, in force from its next try (`budgetOf`).
 *
 * The target's record keeps what its new try is filed on (`filedOn`): the revisions of its agent and its skills, and the digest of the
 * closeout schema it is given, as every other filing keeps them.
 * @param steps The workflow the run is judged by: the steps of the round's loop, and its target.
 * @param run The run the round is filed on.
 * @param r The round filed: its looping step, its target, on whose word, and a budget a person raised with it.
 * @param taskId The id of the task just filed for the round's target, which takes the target's place.
 */
export function roundFiled(steps: readonly StepSpec[], run: Run, r: Round, taskId: string) {
  const looping = steps.find((s) => s.name === r.step);
  const filed = filedOn(
    { run, reads: { steps } },
    steps.find((s) => s.name === r.target),
  );
  const next = { ...run.steps };
  const cause: TryCause = r.by === 'merge' ? 'merge' : 'round';
  for (const name of looping ? loopSpan(steps, looping) : []) {
    const {
      check,
      tries = [],
      handedOff: _,
      filesRead: __,
      asksRead: ___,
      gateFiles: ____,
      gateFilesUnread: _____,
      ...rest
    } = run.steps[name] ?? { taskId: null };
    const raised = r.budget !== undefined && r.raise?.includes(name) ? { budget: r.budget } : {};
    const over: EarlierTry[] = rest.taskId
      ? [{ taskId: rest.taskId, ...(check ? { check } : {}), cause, ...sentBackBy(r), ...raised }]
      : [];
    next[name] = { ...rest, taskId: name === r.target ? taskId : null, tries: [...tries, ...over] };
  }
  if (r.by === 'merge' && looping) {
    for (const { step, act } of followersOf(steps, run, looping, () => false)) {
      if (act !== 'moved') continue;
      const {
        check,
        tries = [],
        handedOff: _,
        filesRead: __,
        asksRead: ___,
        gateFiles: ____,
        gateFilesUnread: _____,
        taskId,
        ...rest
      } = run.steps[step.name] ?? { taskId: null };
      const over: EarlierTry = { taskId, ...(check ? { check } : {}), cause, ...sentBackBy(r) };
      const yes = r.merge?.files?.gate === step.name ? r.merge.files.accepted : [];
      next[step.name] = filesKept({ ...rest, taskId: null, tries: [...tries, over] }, yes);
    }
  }
  return { ...next, [r.target]: { ...(next[r.target] ?? { taskId: null }), ...filed } } satisfies Run['steps'] as Run['steps'];
}

/**
 * The pass's line for a round it filed: its round and on whose word, or the merge it files (`mergeNote`).
 * @param r The round filed.
 * @param looping The round's looping step, whose `rounds:` the line names.
 */
export const roundFiledNote = (r: Round, looping: StepSpec) =>
  r.merge
    ? mergeNote(r)
    : `${r.step}: round ${r.round} — ${r.by === 'again' ? `again, rounds: ${capOf(looping)}` : `nemia retry --round${r.budget !== undefined ? ` --budget ${r.budget}` : ''}`}; ${r.target} goes again`;

/**
 * What a round filed tells its target of itself (`RoundBriefing`): its loop, its number, the loop's `rounds:`, on whose word, and what it
 * merges.
 * @param r The round filed.
 * @param looping The round's looping step, whose `rounds:` the briefing names.
 */
export const roundBriefed = (r: Round, looping: StepSpec) => ({
  loop: r.step,
  round: r.round,
  rounds: capOf(looping),
  by: r.by,
  ...(r.merge
    ? {
        merge: {
          onto: r.merge.onto,
          sha: r.merge.sha,
          ...(r.merge.conflicts ? { conflicts: r.merge.conflicts } : {}),
          ...(r.merge.message === undefined ? {} : { message: r.merge.message }),
          ...(r.merge.files === undefined ? {} : { gate: r.merge.files.gate }),
        },
      }
    : {}),
});

/**
 * The round asks a record already answers — each names a round its loop has reached. The tick consumes these.
 * @param run The run whose loops' rounds the asks are read against.
 * @param asks The round asks on the run that the tick has not consumed.
 */
export const spentRoundAsks = (run: Run, asks: readonly RoundAsk[]) =>
  asks.filter((a) => (a.merge ? mergeSpent(run, a) : a.round <= roundOf(run, a.step)));

/** Why a round or an acceptance is refused, as the cause code its refusal carries: a word of `objects`' `CAUSE_CODES`. */
type RoundCause =
  | 'NotWaiting'
  | 'FieldValueInvalid'
  | 'FieldValueRequired'
  | 'FieldValueNotFound'
  | 'RunCancelled'
  | 'RunPruned'
  | 'RunHeld'
  | 'HandedOn';

/**
 * Why a round of a loop is held on its budget, in words that say what to do, or undefined where the asked `budget` meets it.
 * @param id The run's id, named in the command.
 * @param loop The looping step the round is asked of.
 * @param over The steps of the loop over their budget, and what each has cost.
 * @param above The most any of them has cost.
 * @param now The round the loop is at.
 * @param budget The cap given with `--budget`, or undefined where none was.
 */
const budgetHold = (id: string, loop: string, over: ReturnType<typeof loopOver>, above: number, now: number, budget?: number) => {
  if (over.length && budget === undefined)
    return `${loop} asked for round ${now + 1}, and ${overWords(over)}: the run files nothing more for ${over.length > 1 ? 'them' : 'it'} until a person raises the cap. Raise it with the round, above ${dollars(above)}: nemia retry ${id} ${loop} --round --budget <amount>.`;
  if (over.length && budget !== undefined && budget <= above)
    return `--budget ${budget} is not above ${dollars(above)}, what ${over.map((o) => o.name).join(' and ')} ${over.length > 1 ? 'have' : 'has'} cost: the round would be held again as soon as it was asked for. Give more than ${dollars(above)}: nemia retry ${id} ${loop} --round --budget <amount>.`;
  if (!over.length && budget !== undefined)
    return `--budget raises the cap of a step of the loop over its budget, and no step of ${loop}'s loop is. Once more without it: nemia retry ${id} ${loop} --round.`;
  return undefined;
};

/**
 * Why a `--budget` cannot ride on `nemia retry <id> --round`, in words that say what to do instead — or null. Pure, and asked before
 * anything about the run, by `roundAsk` and by a caller that answers it apart: an amount that is not dollars above zero.
 * @param id The run's id, named in the refusal's command.
 * @param budget The amount given with `--budget`, in dollars, or undefined where none was given.
 */
export const roundBudgetRefusal = (id: string, budget?: number) =>
  budget !== undefined && !(Number.isFinite(budget) && budget > 0)
    ? `--budget ${String(budget)} is not an amount. It is the most a step of the loop may cost together, in dollars, above what it has cost: nemia retry ${id} [<step>] --round --budget <amount>, like 5 or 2.50.`
    : null;

/**
 * Why a round of `looping`'s loop waits on an ask already there: a round asked without the budget its loop over budget needs, a round
 * the next tick files anyway, or a merge it would drop (`mergeWaits`). `over` is what each step of the loop over its budget has cost
 * (`loopOver`). Undefined when none is.
 */
function roundWaits(run: Run, looping: StepSpec, asks: readonly RoundAsk[], over: ReturnType<typeof loopOver>) {
  const now = roundOf(run, looping.name);
  const above = Math.max(0, ...over.map((o) => o.spent.usd));
  const pending = asks.find((a) => a.step === looping.name && a.round === now + 1);
  if (pending && over.length && !(pending.budget !== undefined && pending.budget > above))
    return `round ${now + 1} of ${looping.name}'s loop is asked for (at ${pending.at}) without a --budget above ${dollars(above)}, and ${overWords(over)}, so no tick honours it. Take that ask back — nemia retry ${run.id} ${looping.name} --round --off — and ask again: nemia retry ${run.id} ${looping.name} --round --budget <amount>.`;
  if (pending)
    return `round ${now + 1} of ${looping.name}'s loop is already asked for (at ${pending.at}), and the next tick honours it once. Wait for it: nemia get runs ${run.id}.`;
  return mergeWaits(
    run,
    looping,
    asks,
    'a round asked now would be filed over it, and the merge dropped',
    `nemia retry ${run.id} ${looping.name} --round`,
  );
}

/**
 * What `nemia retry --round` asks for — the looping step and the round — or why it will not, in words that say what to do instead. Pure.
 *
 * `name` may be left out when the workflow has one loop. Only a loop whose rounds are spent with `again` still true — `exhausted` — may go
 * round once more on a person's word. Refused: a cancelled run, which files nothing; a step that is not here or has no `loop:`, a workflow
 * with no loop, or several and none named; a round already asked for; a step of the loop that stopped in this round, which `nemia retry` is
 * for; a round the run files itself; a loop that ended without asking again; and a round still running.
 *
 * A round of a loop whose step is over its budget is a person's to ask for, at the cap or below it, and only with `budget` — `--budget`
 * above what each such step has cost — which is refused by name when it is not, and refused on a loop with no step over its budget.
 *
 * A loop a person ended themselves (`nemia approve`) reads `verified` again: while nothing waiting on it is filed, the way back into the
 * loop is to take the acceptance back; once something is, a round is refused, since it would file the loop's work again under a step that
 * ran on it and take none of that back. A step of the loop that stopped in the round, on its own status whatever its budget, is a try's to
 * take on; one over budget only because a round would file it again has not stopped. A step of the loop at its gate is moved by a
 * person's word, not a round.
 *
 * @param steps The workflow the run is judged by: its loops and their steps.
 * @param run The run the round is asked of.
 * @param name The looping step the person named, or undefined where they named none.
 * @param phaseOf The phase of each of the run's tasks, by its id, as the caller read them.
 * @param closeoutOf How each step signed off, or undefined where it has not. Left out, none has.
 * @param askedCloseout Whether the engine's record of each task, by its id, asked it for a closeout. Left out, none was.
 * @param asks What people asked for with `nemia retry --round`, and the run has not consumed: a round already asked for.
 * @param spendOf What each task's sessions cost (`taskSpend`): what holds a loop whose step is over its budget.
 * @param budget The cap `nemia retry --round --budget` raises the loop's steps over their budget to.
 * @param verdictOf What each step's current check exited with (`exitVerdicts`): a step of the loop is named as `nemia get runs` names it.
 */
export function roundAsk(
  steps: readonly StepSpec[],
  run: Run,
  name: string | undefined,
  phaseOf: (taskId: string) => TaskPhase,
  closeoutOf: (step: string) => Closeout | undefined = () => undefined,
  askedCloseout: (taskId: string) => CloseoutAsked = () => false,
  asks: readonly RoundAsk[] = [],
  spendOf: SpendOf = () => undefined,
  budget?: number,
  verdictOf: (step: string) => Verdict | undefined = () => undefined,
) {
  let target = name;
  const no = (refusal: string, cause?: RoundCause, field?: string) =>
    cause === undefined
      ? { refusal, cause: 'NotWaiting' as const, ...(target === undefined ? {} : { field: `steps[${target}]` }) }
      : { refusal, cause, ...(field === undefined ? {} : { field }) };
  const notAmount = roundBudgetRefusal(run.id, budget);
  if (notAmount) return no(notAmount, 'FieldValueInvalid', 'payload.budget');
  if (run.cancelledAt)
    return no(
      `${run.id} was cancelled at ${run.cancelledAt}, and a cancelled run files nothing, so a round would never be honoured. Start a new run for the work with nemia start.`,
      'RunCancelled',
    );
  const pruned = filesGoneRefusal(run, 'a round');
  if (pruned) return no(pruned, 'RunPruned');
  const holding = heldRefusal(run, 'a round');
  if (holding) return no(holding, 'RunHeld');
  const loops = steps.filter((s) => s.loop);
  const named = name === undefined ? undefined : steps.find((s) => s.name === name);
  if (name !== undefined && (!named || !run.steps[name]))
    return no(
      `${run.id} has no step "${name}" — its steps are ${steps.map((s) => s.name).join(', ')}.`,
      'FieldValueNotFound',
      `steps[${name}]`,
    );
  if (named && !named.loop)
    return no(
      `${name} has no \`loop:\`, so there is no round of it to run${loops.length ? ` — this run's loops close at ${loops.map((s) => s.name).join(', ')}` : ''}. To try ${name} again: nemia retry ${run.id} ${name}.`,
    );
  const looping = loopingOf(named, loops);
  if (!looping)
    return no(
      loops.length
        ? `${run.id} has ${loops.length} loops, closing at ${loops.map((s) => s.name).join(', ')}: name the one to go round again — nemia retry ${run.id} <step> --round.`
        : `no step of ${run.id} has \`loop:\`, so there is no round to run. To try a step again: nemia retry ${run.id} <step>.`,
    );
  target = looping.name;
  const now = roundOf(run, looping.name);
  const accepted = acceptanceOf(run, looping.name);
  const filed = steps.filter((s) => s.after.includes(looping.name)).find((s) => run.steps[s.name]?.taskId);
  if (accepted && !filed)
    return no(
      `${looping.name} asked for round ${now + 1}, and a person accepted its work as it stands at ${accepted.at}, with its findings open (nemia approve): its loop is over on their word. ` +
        `Nothing waiting on it has been filed yet, so to go round once more after all, take that acceptance back first — nemia approve ${run.id} ${looping.name} --off — then ask again: nemia retry ${run.id} ${looping.name} --round.`,
    );
  const over = loopOver(steps, looping, run, spendOf);
  const above = Math.max(0, ...over.map((o) => o.spent.usd));
  const waits = roundWaits(run, looping, asks, over);
  if (waits) return no(waits);

  const at = (s: StepSpec) => standing(s, run, phaseOf, closeoutOf, askedCloseout, steps, spendOf, verdictOf);
  const held = spanRefusal(spanSteps(steps, looping), looping, run, now, at);
  if (held) return no(held);
  const { status, own } = at(looping);
  if (stepMeaningOf(status).outOfRounds || (stepMeaningOf(status).budget === 'over' && satisfiesAfter(own))) {
    if (filed)
      return no(
        `${filed.name} waits on ${looping.name} and has already been filed (${ownStatus(filed, run, phaseOf, closeoutOf, askedCloseout, steps, spendOf)}), so a round would file ${looping.loop} again under a step that ran on its work, and take none of that back. ` +
          `What ended this loop was a person accepting the work as it stands (nemia approve); deleting that acceptance does not delete ${filed.name}. See where the run stands, and what there is to do: nemia decide ${run.id}.`,
        'HandedOn',
        `steps[${filed.name}]`,
      );
    const capped = budgetHold(run.id, looping.name, over, above, now, budget);
    if (capped) return no(capped);
    return { step: looping.name, round: now + 1, ...(over.length ? { budget } : {}) };
  }
  if (budget !== undefined)
    return no(
      `--budget raises the cap of a loop whose round waits on its budget, and ${looping.name}'s does not: ${roundsDue(steps, run, phaseOf, closeoutOf, askedCloseout, [], spendOf, verdictOf).some((r) => r.step === looping.name) ? 'the run goes round again itself' : satisfiesAfter(status) ? 'it signed off without asking for another round' : `round ${now} is still running`}. See it: nemia get runs ${run.id}.`,
    );
  if (roundsDue(steps, run, phaseOf, closeoutOf, askedCloseout, [], spendOf, verdictOf).some((r) => r.step === looping.name))
    return no(
      `the run goes round again itself: ${looping.name} asked for another round, and \`rounds: ${capOf(looping)}\` has ${capOf(looping) - now} left, so the next tick files round ${now + 1}. Wait for it: nemia get runs ${run.id}.`,
    );
  if (satisfiesAfter(status)) {
    const ended = accepted
      ? `${looping.name} asked for round ${now + 1}, and a person accepted its work as it stands at ${accepted.at}, with its findings open (nemia approve)`
      : `${looping.name} signed off without asking for another round (\`again: false\`)`;
    const overNow = `${ended}, so its loop is over${accepted ? ' on their word' : ''}`;
    return no(
      `${overNow} and there is nothing to go round again. What waits on it has been filed: nemia get runs ${run.id}.`,
      'HandedOn',
      `steps[${looping.name}]`,
    );
  }
  return no(
    `round ${now} of ${looping.name}'s loop is still running, so there is nothing to go round again until it ends. Wait for it: nemia get runs ${run.id} (or stop the run: nemia cancel ${run.id}).`,
  );
}

/** The steps of `looping`'s loop (`loopSpan`), in the workflow's order. */
const spanSteps = (steps: readonly StepSpec[], looping: StepSpec) => {
  const names = loopSpan(steps, looping);
  return steps.filter((s) => names.includes(s.name));
};

/**
 * The step whose loop a person means: the one they `named`, or where they name none the run's one loop, of its `loops`; undefined
 * where they name none and the run has no loop, or several.
 */
const loopingOf = (named: StepSpec | undefined, loops: readonly StepSpec[]) => named ?? (loops.length === 1 ? loops[0] : undefined);

/**
 * Why the words given with an acceptance cannot ride on it — or null. Pure, and asked before anything about the run: words that are missing
 * or empty.
 * @param message The words given with `--message`, or undefined where none were.
 * @param command The command the refusal tells a person to type again, its `--message` added.
 */
export const acceptWordsRefusal = (message: string | undefined, command: string) =>
  message === undefined
    ? `--message says why the work is good enough with its findings open, and is what the steps after the loop are handed — the shipper, and whoever reads the merge, have nothing else. Say it: ${command} --message "<why>".`
    : !message.trim()
      ? `--message is empty, and an acceptance's words are the whole reason the loop ended with findings open: empty, they tell the steps after it nothing. Say why the work is good enough as it stands — ${command} --message "<why>".`
      : null;

/**
 * Why an acceptance of `looping`'s work waits on an ask already there: a round about to be filed, or a merge that sends the work back
 * (`mergeWaits`). Undefined when neither is.
 */
function acceptWaits(run: Run, looping: StepSpec, asks: readonly RoundAsk[]) {
  const now = roundOf(run, looping.name);
  const pending = asks.find((a) => a.step === looping.name && a.round === now + 1);
  if (pending) {
    return (
      `round ${now + 1} of ${looping.name}'s loop is already asked for (at ${pending.at}), and the next tick files it: accepting now would end a loop that is about to go round again. ` +
      `To take the work as it stands instead, take that ask back first — nemia retry ${run.id} ${looping.name} --round --off — then accept it: nemia approve ${run.id} ${looping.name} --message "<why>".`
    );
  }
  return mergeWaits(
    run,
    looping,
    asks,
    'accepting now would end a loop whose work the merge sends back, and the merge would move the accepted try behind',
    `nemia approve ${run.id} ${looping.name} --message "<why>"`,
  );
}

/**
 * Why a step of the loop's round holds a round off, each step read where it stands (`at`): one that stopped, pointed to its try as
 * `nemia retry` takes it (`tryCommand`), or one at its gate, pointed to a person's word — or undefined.
 */
function spanRefusal(
  span: readonly StepSpec[],
  looping: StepSpec,
  run: Run,
  now: number,
  at: (s: StepSpec) => { status: StepStatus; own: StepStatus },
) {
  const stopping = span.find((s) => !stepMeaningOf(at(s).own).outOfRounds && stopsFollowers(at(s).own));
  if (stopping) {
    const { status } = at(stopping);
    return `${stopping.name} is ${status} in round ${now} of ${looping.name}'s loop, so the round cannot end, and there is no round to go again. Try ${stopping.name} again: ${tryCommand(run, stopping.name, status)} — or see why: nemia decide ${run.id}.`;
  }
  const gate = span.find((s) => stepMeaningOf(at(s).status).atGate)?.name;
  if (!gate) return undefined;
  const handedOn =
    gate === looping.name
      ? `${gate} signed off without asking for another round (\`again: false\`), and waits at its gate`
      : `${gate} waits at its gate in round ${now} of ${looping.name}'s loop`;
  return `${handedOn}: a person's word moves it, not a round. Approve it — nemia approve ${run.id} ${gate} — or send it back: nemia retry ${run.id} ${gate} --message "<objection>".`;
}

/**
 * Why `nemia approve <run>` with no step names is not a loop's acceptance: no loop is out of rounds, and a step waits at its gate as the
 * run reads it (`runWords`) — the approval it means, named. Undefined otherwise, and on a run cancelled, pruned or held, whose own
 * refusals come after.
 */
function gateNotLoop(
  steps: readonly StepSpec[],
  run: Run,
  phaseOf: (taskId: string) => TaskPhase,
  closeoutOf: (step: string) => Closeout | undefined,
  askedCloseout: (taskId: string) => CloseoutAsked,
  spendOf: SpendOf,
  verdictOf: (step: string) => Verdict | undefined,
) {
  if (!takesAsks(askedOf(run))) return undefined;
  const words = runWords(steps, run, phaseOf, closeoutOf, askedCloseout, spendOf, verdictOf);
  if (steps.some((s) => s.loop && stepMeaningOf(words.get(s.name) ?? 'pending').outOfRounds)) return undefined;
  const gates = steps.filter((s) => stepMeaningOf(words.get(s.name) ?? 'pending').atGate).map((s) => s.name);
  if (!gates.length) return undefined;
  return (
    `no loop of ${run.id} is out of rounds, so there is no loop to end on your word, and ${andList(gates)} ${gates.length > 1 ? 'wait' : 'waits'} at ${gates.length > 1 ? 'their gates' : 'its gate'}: name the step to approve — ` +
    gates.map((g) => `nemia approve ${run.id} ${g}`).join(' or ') +
    '.'
  );
}

/**
 * What `nemia approve` of a loop out of rounds accepts — the looping step and the try — or why it will not, in words that say what to do
 * instead. Pure.
 *
 * `name` may be left out when the workflow has one loop. Only a loop out of rounds with `again` still true — `exhausted`, where the one
 * thing `nemia decide` could offer was another paid round — may be ended on a person's word: what waits on the looping step is then filed
 * as if it had said `again: false`, and its findings stay on the record and travel on the next step's brief (`acceptedSection`).
 *
 * Refused: words that are missing or empty; a cancelled run, which files nothing; a step that is not here or has no `loop:`, a workflow
 * with no loop, or several and none named; a try already accepted; a round already asked for, which the next tick files; a round the run
 * files itself, below the cap, and one held on a step's budget below the cap — each named with the `nemia retry --round` that is the way
 * on; a loop that ended `again: false`, which handed on by itself; and a round still running.
 *
 * @param steps The workflow the run is judged by: its loops, their steps and the gates.
 * @param run The run the acceptance is asked of.
 * @param name The looping step the person named, or undefined where they named none.
 * @param message The words given with `--message`: why the work is good enough as it stands; undefined where none were.
 * @param phaseOf The phase of each of the run's tasks, by its id, as the caller read them.
 * @param closeoutOf How each step signed off, or undefined where it has not. Left out, none has.
 * @param askedCloseout Whether the engine's record of each task, by its id, asked it for a closeout. Left out, none was.
 * @param asks What people asked for with `nemia retry --round`, and the run has not consumed yet: a round already asked for.
 * @param spendOf What each task's sessions cost (`taskSpend`): what holds a loop whose step is over its budget.
 * @param verdictOf What each step's current check exited with (`exitVerdicts`): the loop read as `nemia get runs` reads it.
 */
export function acceptAsk(
  steps: readonly StepSpec[],
  run: Run,
  name: string | undefined,
  message: string | undefined,
  phaseOf: (taskId: string) => TaskPhase,
  closeoutOf: (step: string) => Closeout | undefined = () => undefined,
  askedCloseout: (taskId: string) => CloseoutAsked = () => false,
  asks: readonly RoundAsk[] = [],
  spendOf: SpendOf = () => undefined,
  verdictOf: (step: string) => Verdict | undefined = () => undefined,
) {
  let target = name;
  const no = (refusal: string, cause?: RoundCause, field?: string) =>
    cause === undefined
      ? { refusal, cause: 'NotWaiting' as const, ...(target === undefined ? {} : { field: `steps[${target}]` }) }
      : { refusal, cause, ...(field === undefined ? {} : { field }) };
  const gate = name === undefined ? gateNotLoop(steps, run, phaseOf, closeoutOf, askedCloseout, spendOf, verdictOf) : undefined;
  if (gate) return no(gate);
  const words = acceptWordsRefusal(message, `nemia approve ${run.id}${name === undefined ? ' [<step>]' : ` ${name}`}`);
  if (words) return no(words, 'FieldValueRequired', 'payload.message');
  if (run.cancelledAt) {
    return no(
      `${run.id} was cancelled at ${run.cancelledAt}, and a cancelled run files nothing, so an acceptance would never be honoured: nothing after the loop can be filed for it to reach. Start a new run for the work with nemia start.`,
      'RunCancelled',
    );
  }
  const pruned = filesGoneRefusal(run, 'an acceptance');
  if (pruned) return no(pruned, 'RunPruned');
  const holding = heldRefusal(run, 'an acceptance');
  if (holding) return no(holding, 'RunHeld');
  const loops = steps.filter((s) => s.loop);
  const named = name === undefined ? undefined : steps.find((s) => s.name === name);
  if (name !== undefined && (!named || !run.steps[name]))
    return no(
      `${run.id} has no step "${name}" — its steps are ${steps.map((s) => s.name).join(', ')}.`,
      'FieldValueNotFound',
      `steps[${name}]`,
    );
  if (named && !named.loop) {
    return no(
      `${name} has no \`loop:\`, so it closes no loop and there are no findings to accept${loops.length ? ` — this run's loops close at ${loops.map((s) => s.name).join(', ')}` : ''}. To approve a step at its gate: nemia approve ${run.id} ${name}.`,
    );
  }
  const looping = loopingOf(named, loops);
  if (!looping) {
    return no(
      loops.length
        ? `${run.id} has ${loops.length} loops, closing at ${loops.map((s) => s.name).join(', ')}: name the one to accept as it stands — nemia approve ${run.id} <step> --message "<why>".`
        : `no step of ${run.id} has \`loop:\`, so there is no loop to end. To approve a step at its gate: nemia approve ${run.id} <step>.`,
    );
  }
  target = looping.name;
  const now = roundOf(run, looping.name);
  const n = tryOf(run, looping.name);
  const given = acceptanceOf(run, looping.name);
  if (given) {
    return no(
      `try ${n} of ${looping.name} is already accepted, at ${given.at}: its loop is over on your word, and what waits on it is filed on the next tick, once. See where the run stands: nemia get runs ${run.id}.`,
    );
  }
  const waits = acceptWaits(run, looping, asks);
  if (waits) return no(waits);
  const { status, own } = standing(looping, run, phaseOf, closeoutOf, askedCloseout, steps, spendOf, verdictOf);
  if (stepMeaningOf(status).outOfRounds) return { step: looping.name, try: n };

  const left = capOf(looping) - now;
  if (stepMeaningOf(status).budget === 'over' && satisfiesAfter(own)) {
    return no(
      `${looping.name} asked for round ${now + 1}, and its loop waits on a budget, not on you: \`rounds: ${capOf(looping)}\` ${left === 1 ? 'has one round' : `has ${left} rounds`} left. ` +
        `Raise the cap and go round — nemia retry ${run.id} ${looping.name} --round --budget <amount> — and accept the work as it stands once its rounds are spent.`,
    );
  }
  if (roundsDue(steps, run, phaseOf, closeoutOf, askedCloseout, [], spendOf, verdictOf).some((r) => r.step === looping.name)) {
    return no(
      `${looping.name} asked for another round, and \`rounds: ${capOf(looping)}\` ${left === 1 ? 'has one' : `has ${left}`} left, so the next tick files round ${now + 1} itself: there is nothing for you to end yet. ` +
        `Accept the work as it stands once its rounds are spent and it asks again — nemia decide ${run.id} offers it there.`,
    );
  }
  if (satisfiesAfter(status)) {
    return no(
      `${looping.name} signed off without asking for another round (\`again: false\`), so its loop is over on its own word and there is nothing left open to accept. What waits on it has been filed: nemia get runs ${run.id}.`,
    );
  }
  return no(
    `round ${now} of ${looping.name}'s loop is still running (${looping.name} is ${status}), so it has not asked for anything yet and there is nothing to accept. Wait for it: nemia get runs ${run.id} (or stop the run: nemia cancel ${run.id}).`,
  );
}

/**
 * A loop a person ended as it stands, beside its looping step's line: the round it was on, that it asked again, and when they said enough.
 * @param step The looping step whose line the note sits beside.
 * @param run The run the loop is in: the round it was on.
 * @param a The person's acceptance: when they said enough.
 */
export const acceptedNote = (step: StepSpec, run: Run, a: Acceptance) =>
  `${roundWord(roundOf(run, step.name), capOf(step))}, and it asked again — accepted as it stands at ${a.at}, its findings open`;

/**
 * A round due now, as `nemia get runs` and `nemia decide` say it.
 * @param steps The workflow the run is judged by: the looping step's `rounds:`.
 * @param r The round due.
 */
export function roundDueNote(steps: readonly StepSpec[], r: Round) {
  const looping = steps.find((s) => s.name === r.step);
  if (r.by === 'merge') return mergeDueNote(r);
  return r.by === 'ask'
    ? `round ${r.round} asked (nemia retry --round${r.budget !== undefined ? ` --budget ${r.budget}` : ''}) — the next tick files ${r.target}`
    : `round ${r.round} of ${looping ? capOf(looping) : DEFAULT_ROUNDS} due — ${r.step} asked again, and the next tick files ${r.target}`;
}

/** What a run held says of a loop that asked again, once the hold lifts: nothing where nobody holds the run. */
const heldOnce = (run: Run) => {
  const held = holdOf(run);
  return held ? heldLater(held, 'once more') : undefined;
};

/**
 * A loop out of rounds, beside its looping step's line: where it stands, and the command that takes it once more — with `--budget`, past a
 * step's. On a run whose files are gone, where it stands and why there is no more: `nemia retry --round` is refused there
 * (`filesGoneRefusal`), and a note never offers a refused verb.
 * @param step The looping step out of rounds.
 * @param run The run the loop is in: its round, and whether it is pruned or held.
 * @param raise Whether a step of the loop is over its budget, so the command offered carries `--budget`.
 */
export const exhaustedNote = (step: StepSpec, run: Run, raise = false) =>
  `${roundWord(roundOf(run, step.name), capOf(step))}, and it asked again — ${filesGoneWords(run) ?? heldOnce(run) ?? `once more: nemia retry ${run.id} ${step.name} --round${raise ? ' --budget <amount>' : ''}`}`;

/**
 * A loop whose round waits on a step's budget, beside its looping step's line: where it stands, and the command that raises the cap for the
 * round — or, its files gone, why there is none.
 * @param step The looping step whose round waits on a budget.
 * @param run The run the loop is in: its round, and whether it is pruned or held.
 */
export const heldNote = (step: StepSpec, run: Run) =>
  `${roundWord(roundOf(run, step.name), capOf(step))}, and it asked again, past a budget — ${filesGoneWords(run) ?? heldOnce(run) ?? `once more: nemia retry ${run.id} ${step.name} --round --budget <amount>`}`;

/**
 * Where a verb would be offered on a held run, what is said instead, with what the person who put the hold said of it: `held until a-1x2y
 * lands (why: merge conflicts; by operator); its approval is asked once the hold lifts`. Every verb that would release work is refused
 * while the hold stands (`heldRefusal`), and a note never offers a refused verb.
 * @param hold The hold on the run: the runs it waits on, why, and by whom.
 * @param what What would be offered, said in its place: `once more`, `its approval`.
 */
export const heldLater = (hold: Hold, what: string) => `${holdWord(heldOn(hold), hold)}; ${what} is asked once the hold lifts`;

/** The steps of a loop over their budget, in words: `implement has cost $4.20 of its $3 budget`. */
const overWords = (over: ReadonlyArray<{ name: string; spent: Spend; cap: number }>) =>
  over.map((o) => `${o.name} has cost ${spentWord(o.spent)} of its ${budgetWord(o.cap)} budget`).join(', and ');

/**
 * What `nemia decide` offers for each loop out of rounds, and each whose round waits on a step's budget: the `nemia retry --round` that
 * takes it once more, with `--budget` where a step of it is over its budget, and what that files. Pure. `spendOf` as `stepStatus` takes it.
 *
 * None on a run whose files are gone (`filesGoneRefusal`), nor on a held one (`heldRefusal`). A loop over budget and not held for it, its
 * own try stopped, is `retryLines`' to offer. `nemia approve` is offered only out of rounds: below the cap the run goes round itself, and
 * on a round held for a budget raising it is the way on (`acceptAsk`). Each offer is its sentence and the bare command it ends on
 * (`Offer`), the sentence written around the command.
 * @param steps The workflow the run is judged by: its loops, their steps, and what waits on each.
 * @param run The run the offers are for.
 * @param d What the run waits on (`Decision`): only an awaiting one names loops out of rounds or held on a budget.
 * @param spendOf What each task's sessions cost (`taskSpend`): what holds a loop whose step is over its budget. Left out, nothing has cost.
 */
export function roundOffers(steps: readonly StepSpec[], run: Run, d: Decision, spendOf: SpendOf = () => undefined) {
  if (d.kind !== 'awaiting' || !takesAsks(askedOf(run))) return [];
  return steps
    .filter((s) => s.loop && (d.exhausted.includes(s.name) || d.overBudget.includes(s.name)))
    .flatMap((looping) => {
      const name = looping.name;
      const over = loopOver(steps, looping, run, spendOf);
      const exhausted = d.exhausted.includes(name);
      if (!exhausted && !over.length) return [];
      const raise = over.length ? `, and ${overWords(over)}` : '';
      const once = over.length ? `, its cap raised above ${dollars(Math.max(...over.map((o) => o.spent.usd)))}` : '';
      const why = exhausted ? `\`rounds: ${capOf(looping)}\` are spent${raise}` : overWords(over);
      const round = `nemia retry ${run.id} ${name} --round${over.length ? ' --budget <amount>' : ''}`;
      const offer = (command: string, before: string) => ({ step: name, command, said: `${name}: ${before}:  ${command}` });
      const again = offer(
        round,
        `it asked for round ${roundOf(run, name) + 1}, and ${why}. Its findings are below. Once more${once} — ${looping.loop} continued, then a new ${name}`,
      );
      if (!exhausted) return [again];
      const after = steps.filter((s) => s.after.includes(name)).map((s) => s.name);
      const then = after.length
        ? `${andList(after)} ${after.length > 1 ? 'are' : 'is'} filed and handed them with your words`
        : 'the run ends with them on the record';
      return [
        again,
        offer(
          `nemia approve ${run.id} ${name} --message "<why>"`,
          `enough — go on with what is there; its findings stay on the record, and ${then}`,
        ),
      ];
    });
}

/**
 * What `nemia decide` offers for each loop out of rounds, as its lines: each offer's sentence (`roundOffers`). Pure.
 * @param args What `roundOffers` takes: the workflow, the run, what it waits on and what each task cost.
 */
export const roundLines = (...args: Parameters<typeof roundOffers>) => roundOffers(...args).map((o) => o.said);
