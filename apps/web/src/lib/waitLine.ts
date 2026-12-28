/**
 * One wait condition's line (`waitLineOf`, proved by apps/web/contracts/wait-line.contract.ts), the sentence it shows on demand, the
 * conditions of a step that waits, and a reason code made readable.
 */
import { type ConditionByHand, waitShownOf } from 'objects';
import type { WaitLine, WaitLineOf } from '../../contracts/wait-line.contract.ts';
import type { RunView } from './api/judged.ts';
import type { Frozen } from './frozen.ts';

/** The tone of each written status: not decided yet, it is met, it is refused. */
const TONES = { True: 'good', False: 'bad', Unknown: 'undecided' } as const;

/**
 * A condition's line: its name, its tag and the tag's tone, what it is about and the writer's whole message.
 * @param name The condition's name, as the check or the wait node names it.
 * @param condition The served condition read for the try, or null where the step is not filed yet.
 */
export const waitLineOf: WaitLineOf = (name, condition) => {
  const nothing = { name, coded: false, subject: null, link: null, message: null };
  if (condition === null) return { ...nothing, tag: null, tone: null };
  if (condition.status === null) return { ...nothing, tag: 'Pending', tone: 'unwritten' };
  return {
    name,
    tag: condition.reason ?? condition.status,
    tone: TONES[condition.status],
    coded: condition.reason !== null,
    subject: condition.subject,
    link: condition.link,
    message: condition.message === null || condition.message.length === 0 ? null : condition.message,
  };
};

/**
 * A condition's message as its line opens it: without the address at its end where that is the condition's own link, which the line draws
 * already. Any other text is left as it was written.
 * @param message The writer's whole message.
 * @param link The condition's link, or null where it has none.
 */
export function unlinked(message: string, link: string | null) {
  const said = message.trimEnd();
  if (link === null || !said.endsWith(link)) return message;
  const before = said.slice(0, said.length - link.length);
  if (!/(^|\s)$/.test(before)) return message;
  return before.replace(/:?\s+$/, '');
}

/** A condition as its line is drawn: the line, and the command that writes it by hand where that is offered. */
export type Awaited = { readonly line: WaitLine; readonly byHand: ConditionByHand | null };

/** What is read of a step to say the conditions it waits on: its reason, what its checks are on, and its checks. */
type Awaiting = Pick<RunView['steps'][number], 'reason'> & Partial<Frozen<Pick<RunView['steps'][number], 'checking' | 'check' | 'checks'>>>;

/**
 * The checks a step or a try of it is judged by, in their order: each of several, its one, or none.
 * @param step The step or the try: its check and its checks.
 */
export const checksOf = (step: Omit<Awaiting, 'reason' | 'checking'>) => step.checks ?? (step.check ? [step.check] : []);

/** The conditions the checks of `step` wait on, in their order. */
const conditionsOf = (step: Omit<Awaiting, 'reason'>) =>
  checksOf(step).flatMap(({ condition }) => (condition === undefined ? [] : [condition]));

/**
 * The conditions `names` of a wait node, each as its line is drawn; one the step does not serve yet has no state.
 * @param names The conditions, in the node's order.
 * @param step The step as its own answer serves it, or undefined while it is not read.
 */
export const awaitedOf = (names: readonly string[], step: Omit<Awaiting, 'reason'> | undefined) => {
  const served = step ? conditionsOf(step) : [];
  return names.map((name) => {
    const condition = served.find((one) => one.name === name) ?? null;
    return { line: waitLineOf(name, condition), byHand: condition?.byHand ?? null } satisfies Awaited;
  });
};

/**
 * The one condition said of a step whose checks wait on some (`waitShownOf`), as its line is drawn: null for a step at anything else, a
 * command of its checks that runs or has yet to start among them, and where every condition is decided.
 * @param step The step: its reason, what its checks are on, and its checks.
 */
export const awaitedNow = (step: Awaiting) => {
  const waits = step.reason === 'Checking' ? step.checking === 'condition' : step.reason === 'AwaitingCondition';
  if (!waits) return null;
  const conditions = conditionsOf(step);
  const at = waitShownOf(conditions.map(({ status, byHand }) => ({ status, byHand: byHand !== undefined })));
  const shown = at === null ? undefined : conditions[at];
  return shown === undefined ? null : ({ line: waitLineOf(shown.name, shown), byHand: shown.byHand ?? null } satisfies Awaited);
};

/**
 * A writer's reason code as lower-case words: split before a capital that follows a lower-case letter or a digit, and before the last
 * capital of a run of capitals that a lower-case letter follows. No contract proves it: the verifier does not read `replace` or
 * `toLowerCase` (tsverify, docs/reads.md), so the rows of test/wait-line.test.ts hold it.
 * @param code The writer's reason code, whatever the store carries.
 */
export function reasonWords(code: string) {
  return code
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase();
}
