/**
 * A gate, from a person's side: the words refused with an approval (`approvalWordsRefusal`), why `nemia approve` will not approve a step
 * (`approvalRefusal`), and whether a step's task, held open, waits for a person's word on this pass (`holdsOpen`). Pure.
 */
import { producerOf, stepField, thingOf, type StepSpec } from '../step/step.ts';
import { tryOf, type Approval, type Run, type StepStatus } from '../record/record.ts';
import { heard, modeWord, retryable } from '../retry/index.ts';
import { downstreamOf } from '../workspace/index.ts';
import { approvedBefore, gatesOf, hasGate, standing } from '../status/status.ts';
import { approvalOf, holdOf } from '../wait-point/wait-point.ts';
import { filesGoneRefusal, heldRefusal } from '../forget/prune/prune.ts';
import { routeLine, runWords } from '../route/routed/index.ts';
import { stepMeaningOf } from '../step-meaning/step-meaning.ts';
import type { ApprovalRefusal } from '../../contracts/gate.contract.ts';
import type { TakeBackStopOf } from '../../contracts/take-back.contract.ts';

export { holdsOpen } from './holds-open/holds-open.ts';

/**
 * Why the words given with an approval cannot ride on it — or null. Pure, and asked before anything about the run: words that are empty.
 * @param message The words given with `--message`, or undefined where none were given.
 * @param command The command the refusal offers again with words; `nemia approve <runId> <step>` when not given.
 */
export const approvalWordsRefusal = (message: string | undefined, command = 'nemia approve <runId> <step>') =>
  message !== undefined && !message.trim()
    ? `--message is empty, and an approval's words are handed to every step after the gate: empty, they tell them nothing. Say what you approve, or on what terms — ${command} --message "<words>" — or leave --message out.`
    : null;

/**
 * A second approval of the try a step is on: while it may still be sent back, the send-back (`sendsBack`); else that it has handed on.
 */
function approvedRefusal(steps: readonly StepSpec[], step: StepSpec, run: Run, given: Approval, sendsBack: true | undefined) {
  const { name } = step;
  const approved = `try ${tryOf(run, name)} of ${name} is already approved, at ${given.at}${given.message !== undefined ? ', with words' : ''}`;
  if (sendsBack)
    return `${approved}: what waits on it is filed on the next tick, once. To send it back instead, before that tick: nemia retry ${run.id} ${name} --message "<objection>".`;
  return handedOnWords(steps, name, run, approved, 'so there is nothing to approve, nor to send back');
}

/**
 * The words of an approved step that has handed on: `approved`, what it said of the approval, then what waits on it — filed, or nothing
 * — then `so`, what that leaves a person, and where the run stands. Pure.
 */
function handedOnWords(steps: readonly StepSpec[], name: string, run: Run, approved: string, so: string) {
  const after = steps.some((s) => s.after.includes(name));
  return `${approved}, and it has handed on: ${after ? 'what waits on it has been filed' : 'nothing waits on it, and its run goes on without it'}, ${so}. See where the run stands: nemia get runs ${run.id}.`;
}

/** An approval refused because the step is not waiting at its gate: by its name, with the words that say why. */
const notWaiting = (name: string, message: string) => ({ cause: 'NotWaiting', field: stepField(name, undefined), message }) as const;

/**
 * Why `nemia approve` will not approve this step, in words that name the fix — or null, when it may: the step waits at its gate. Pure.
 *
 * Where it stands is the word the run's status reads (`runWords`): its standing with the routing laid over it, so a node the run says
 * waits at its gate is never refused as not filed — a gated table condition, never filed, whose table answered, is approved as a gated
 * step is, and the next tick files the node its route names. A filed step's gate is its session's: it waits where it stands there. A
 * table condition never filed is refused in a condition's words: while its producer has not signed off, when its table answers no route
 * (naming `nemia route`), and off the route taken.
 *
 * Refused: words that are empty (`approvalWordsRefusal`); a step the run does not have; a cancelled run, which files nothing; a step that
 * is not gated, naming the steps that are; the try it is on already approved — while it may still be sent back, or once it has handed on,
 * each said so; a send-back already asked for — the try after this one, which would spend an approval of this one at once — or one asked
 * with no words, which no tick files (`heard`), named with how to take it back; a step of the old ending approved before it was filed
 * (`approvedBefore`), and a step that has not signed off, each status with why and what to do instead (`notAtItsGate`).
 *
 * @param steps The workflow's steps.
 * @param run The run the step is of.
 * @param name The step to approve.
 * @param message The words given with the approval, or undefined where none were given.
 * @param phaseOf The phase of a task, by its id.
 * @param closeoutOf A step's closeout, by its name, or undefined where it has none; none for any step when not given.
 * @param askedCloseout How a task's closeout was asked for, by the task's id; never asked when not given.
 * @param verdictOf A step's check verdict, by its name, or undefined where it has none; none for any step when not given.
 * @param asks What people asked for with `nemia retry`, and the run has not consumed yet: a send-back already asked for.
 * @param spendOf What a try of a step has cost, by its task's id; nothing known when not given.
 */
export const approvalRefusal: ApprovalRefusal = (
  steps,
  run,
  name,
  message,
  phaseOf,
  closeoutOf = () => undefined,
  askedCloseout = () => false,
  verdictOf = () => undefined,
  asks = [],
  spendOf = () => undefined,
) => {
  const command = `nemia approve ${run.id} ${name}`;
  const words = approvalWordsRefusal(message, command);
  if (words) return { cause: 'FieldValueRequired', field: 'payload.message', message: words };
  const step = steps.find((s) => s.name === name);
  if (!step || !run.steps[name])
    return {
      cause: 'FieldValueNotFound',
      field: stepField(name, undefined),
      message: `${run.id} has no step "${name}" — its steps are ${steps.map((s) => s.name).join(', ')}.`,
    };
  if (run.cancelledAt) {
    return {
      cause: 'RunCancelled',
      message: `${run.id} was cancelled at ${run.cancelledAt}, and a cancelled run files nothing, so an approval would never be honoured. Start a new run for the work with nemia start.`,
    };
  }
  const pruned = filesGoneRefusal(run, 'an approval');
  if (pruned) return { cause: 'RunPruned', message: pruned };
  const holding = heldRefusal(run, 'an approval');
  if (holding) return { cause: 'RunHeld', message: holding };
  if (!hasGate(step, run)) {
    const gates = gatesOf(steps, run);
    return notWaiting(
      name,
      `${name} has no gate: what waits on it is filed once it has ${step.check ? 'passed its check' : 'signed off'}, with nobody's approval, so there is nothing to approve. ` +
        `${gates.length ? `${run.id} is gated at ${gates.join(', ')}.` : `${run.id} is gated at no step.`} A gate is set on a step, \`gate: true\`, or at start: nemia start --gate <step>.`,
    );
  }
  const n = tryOf(run, name);
  const given = approvalOf(run, name);
  const { sendsBack } = retryable(step, run, phaseOf, closeoutOf, askedCloseout, steps, () => false, spendOf, verdictOf, undefined);
  if (given) return notWaiting(name, approvedRefusal(steps, step, run, given, sendsBack));
  const pending = asks.find((a) => a.step === name && a.try === n + 1);
  if (pending && !heard(pending, sendsBack)) {
    return notWaiting(
      name,
      `try ${n + 1} of ${name} is asked for (${modeWord(pending)}, at ${pending.at}) with no words, and ${name} is at its gate, so no tick honours it: a send-back says what to change. Take that ask back — nemia retry ${run.id} ${name} --off — then approve it, or send it back with words: nemia retry ${run.id} ${name} --message "<objection>".`,
    );
  }
  if (pending) {
    return notWaiting(
      name,
      `try ${n + 1} of ${name} is already asked for (${modeWord(pending)}, at ${pending.at}): the next tick sends it back, and an approval of try ${n} would be spent by it at once. Approve try ${n + 1} once it has signed off — or, to approve this one, take that ask back first: nemia retry ${run.id} ${name} --off.`,
    );
  }
  const filed = Boolean(run.steps[name].taskId);
  const status = gateWord(
    filed,
    runWords(steps, run, phaseOf, closeoutOf, askedCloseout, spendOf, verdictOf).get(name),
    () => standing(step, run, phaseOf, closeoutOf, askedCloseout, steps, spendOf, verdictOf).status,
  );
  if (stepMeaningOf(status).atGate) return null;
  return notWaiting(name, notAtItsGate(step, run, filed, status, steps));
};

/**
 * The word the gate reads for a step: the run's (`word`, `runWords`: its standing with the routing laid over it), and for a filed step the
 * run reads at its gate, where it stands (`stood`) — its session is what waits for the word. A step the words do not name reads `pending`.
 * Pure.
 */
function gateWord(filed: boolean, word: StepStatus | undefined, stood: () => StepStatus) {
  const said = word ?? 'pending';
  return filed && stepMeaningOf(said).atGate ? stood() : said;
}

/**
 * Why a gated step that does not wait at its gate is not approved, by the word the run reads for it (`status`), in words that name what
 * to do instead; a step of the old ending approved before it was filed (`approvedBefore`) says so first. A table condition never filed
 * (`filed` false) says it in a condition's words: its producer not signed off, its table answering no route, off the route taken. Pure.
 */
function notAtItsGate(step: StepSpec, run: Run, filed: boolean, status: StepStatus, steps: readonly StepSpec[]) {
  const { name } = step;
  if (approvedBefore(run, name)) {
    return `${name} was approved before it was filed: the run froze it as the old ending, whose gate held before the step ran, so there is nothing to approve. See where the run stands: nemia get runs ${run.id}.`;
  }
  if (step.route?.kind === 'table' && !filed) {
    const producer = producerOf(steps, thingOf(step.route.from))?.name ?? thingOf(step.route.from);
    const said: Partial<Record<StepStatus, string>> = {
      pending: `${name} routes off what ${producer} says, and ${producer} has not signed off on it yet: its gate holds once its table answers a route. Approve it then (nemia get runs ${run.id}).`,
      unsigned: `${name}'s table answers no route for what ${producer} said, so there is nothing to approve. Route it yourself: ${routeLine(run, step)}.`,
      skipped: `${name} is off the route the run took, so it is never filed and there is nothing to approve. See where the run stands: nemia get runs ${run.id}.`,
    };
    const own = said[status];
    if (own) return own;
  }
  const then = `Its gate holds once it has signed off${step.check ? ' and passed its check' : ''}: approve it then (nemia get runs ${run.id}).`;
  const why: Partial<Record<StepStatus, string>> = {
    pending: `${name} has not signed off yet: it has not been filed. ${then}`,
    running: `${name} has not signed off yet: it is still running. ${then}`,
    checking: `${name} has signed off, and its check is still due or running: a gated step is verified first, then held. Approve it once its check has passed (nemia get runs ${run.id}).`,
    blocked: `${name} has not signed off its work: it signed off blocked, so there is nothing to approve. Answer it: nemia retry ${run.id} ${name} --message "<answer>".`,
    unsigned: `${name} has not signed off: it ended without its closeout, or with one the run does not accept — short of a field its output: declares, or naming a file the run does not have, or its work could not be committed (nemia decide ${run.id}) — so there is nothing to approve. Try it again: nemia retry ${run.id} ${name}.`,
    'failed (check)': `${name} has not passed its check, so its work is not verified and there is nothing to approve. See what the check said: nemia decide ${run.id}.`,
    failed: `${name} has not signed off: its session failed first, so there is nothing to approve. Try it again: nemia retry ${run.id} ${name}.`,
    stopped: `${name} has not signed off: its session was stopped first, so there is nothing to approve. Try it again: nemia retry ${run.id} ${name}.`,
    denied: `${name} signed off, and its harness denied its try a call, which \`denials: fail\` does not pass on: there is nothing to approve. See what it was denied: nemia decide ${run.id}.`,
    exhausted: `${name} has handed nothing on: it asked for another round on the last one \`rounds:\` allows. Go round once more — nemia retry ${run.id} ${name} --round — and approve what a later round hands on, or take the work as it stands and approve that: nemia approve ${run.id} ${name} --message "<why>".`,
    verified: `${name} has handed nothing on: it asked for another round (\`again: true\`), which the run files itself. Its gate holds once a round of it hands on, \`again: false\`.`,
    unverified: `${name} has handed nothing on: it asked for another round (\`again: true\`), which the run files itself. Its gate holds once a round of it hands on, \`again: false\`.`,
  };
  return why[status] ?? `${name} is ${status}, not awaiting approval, so there is nothing to approve. See why: nemia decide ${run.id}.`;
}

/** The yes an approval gives: at a step's gate, or to a loop out of rounds. */
export type ApproveForm = 'gate' | 'loop';

/**
 * The yes `nemia approve` gives on `name` of `run`, given whether that step waits at its gate now (`atGate`, read only where it decides):
 * to a loop where no step is named — a step at its gate is always named — or where the step closes a loop and is gated at no step; at its
 * gate where it is gated and closes no loop, and where it is not there, which the gate's own refusal names. A step both gated and closing
 * a loop is approved at its gate while it waits there, and its loop ended otherwise. Pure.
 * @param steps The workflow's steps.
 * @param run The run, by its gates.
 * @param name The step named, or undefined where none is.
 * @param atGate Whether that step waits at its gate now, asked only where it decides.
 */
export function approveFormOf(steps: readonly StepSpec[], run: Pick<Run, 'gates'>, name: string | undefined, atGate: () => boolean) {
  if (name === undefined) return 'loop';
  const step = steps.find((s) => s.name === name);
  if (step === undefined || !step.loop) return 'gate';
  if (!hasGate(step, run)) return 'loop';
  return atGate() ? 'gate' : 'loop';
}

/**
 * What of a step refuses `nemia approve <run> <step> --off` (`takeBackJudged`, which words it), or null: a step the run does not have,
 * then one not approved, then one approved of which anything is filed — what it approved has run. Pure.
 * @public
 */
export const takeBackStop: TakeBackStopOf = ({ known, approved, filed }) =>
  !known ? 'unknown' : !approved ? 'unapproved' : filed ? 'handed-on' : null;

/** What taking an approval back answers: the approval taken, or why it is refused. */
type TakenBack = { approval: Approval } | { refused: string; stop: 'unknown' | 'unapproved' | 'handed-on' };

/**
 * Whether anything the approval of `name` let go on was filed: a step after the gate has a task, a check or a card sent, or, on a run
 * whose gate stood before the step's own session (`approvedFirst`), the step itself has. With nothing after the gate the approval lets the
 * run itself end, and what waits on it go on, so the step's own task counts there too.
 */
const approvalFiled = (steps: readonly StepSpec[], run: Run, name: string) => {
  const later = [...downstreamOf(steps, name)].filter((s) => s !== name);
  const own = !later.length || run.approvedFirst?.includes(name) ? [name] : [];
  return [...later, ...own].some((s) => {
    const record = run.steps[s];
    return Boolean(record?.taskId || record?.check || record?.sent);
  });
};

/**
 * Whether `nemia approve <run> <name> --off` may take back the approval of step `name`: the approval it takes back, where the step stands
 * approved (`approvalOf`) and nothing of it has
 * been filed (`approvalFiled`: held, or not yet ticked); else why not, in words that
 * name the fix (`refused`). The stop is `takeBackStop`'s; the words of a step that has handed on are a second approval's
 * (`handedOnWords`). Pure.
 * @param steps The workflow's steps.
 * @param run The run the step is of.
 * @param name The step whose approval is taken back.
 */
export function takeBackJudged(steps: readonly StepSpec[], run: Run, name: string) {
  const step = steps.find((s) => s.name === name);
  const record = run.steps[name];
  const given = approvalOf(run, name);
  const stop = takeBackStop({
    known: step !== undefined && record !== undefined,
    approved: given !== undefined,
    filed: approvalFiled(steps, run, name),
  });
  if (stop === 'unknown') {
    const unknown: TakenBack = {
      stop: 'unknown',
      refused: `${run.id} has no step "${name}" — its steps are ${steps.map((s) => s.name).join(', ')}.`,
    };
    return unknown;
  }
  if (stop === 'unapproved' || !given) {
    const unapproved: TakenBack = {
      stop: 'unapproved',
      refused: `try ${tryOf(run, name)} of ${name} is not approved, so there is nothing to take back. To approve it once it waits at its gate: nemia approve ${run.id} ${name}. See where it stands: nemia get runs ${run.id}.`,
    };
    return unapproved;
  }
  if (stop === null) {
    const taken: TakenBack = { approval: given };
    return taken;
  }
  const approved = `try ${given.try} of ${name} was approved at ${given.at}${given.message !== undefined ? ', with words' : ''}`;
  const gate = holdOf(run)?.gate;
  const gateHeld = gate?.step === name && gate.try === given.try;
  const handedOn: TakenBack = {
    stop: 'handed-on',
    refused: `${handedOnWords(steps, name, run, approved, 'and its approval cannot be taken back')}${gateHeld ? ` The hold it put stands all the same: nemia hold ${run.id} --off lets what waits on ${name} go on now.` : ''}`,
  };
  return handedOn;
}
