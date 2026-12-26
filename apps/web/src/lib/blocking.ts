/**
 * What stops a step now, off its checks: each check whose `blocker` the api says can be acted on (`pressable`), with the try it is of. The
 * api says what a person may do about it; nothing here reads the check's one-word move. Pure.
 */
import type { Blocker } from 'objects';
import type { StepView } from './runView.ts';
import type { StepTry } from './api/tries.ts';
import type { Frozen } from './frozen.ts';

/** The checks of a step's current try, as a row and a run's detail both give them. */
type Checked = Partial<Pick<StepView, 'check' | 'checks' | 'current'>>;

/** A check that stops its step: its name, the try it is of, and what blocks with the ways out of it. */
export type Blocking = {
  readonly check: string;
  readonly try: number | null;
  readonly blocker: Blocker;
};

/** What blocks a check, as `objects` takes one: a run's view holds it read only, and nothing here writes it. */
const blockerOf = (check: { readonly blocker?: Frozen<Blocker> | undefined }) => check.blocker as Blocker | undefined;

/** Every check of a try: its list where it has several, else the one. */
const checksOf = <C>({ check, checks }: { readonly check?: C | null | undefined; readonly checks?: readonly C[] | null | undefined }) =>
  checks ?? (check ? [check] : []);

/**
 * The checks that stop a step and can be acted on now, in the step's order; none for one that passed, or whose fixes are a record.
 * @param step The step: its current try, and its checks.
 */
export const blockingOf = (step: Checked) =>
  checksOf(step).flatMap((check) => {
    const blocker = blockerOf(check);
    return blocker?.pressable ? [{ check: check.name, try: step.current?.try ?? null, blocker } satisfies Blocking] : [];
  });

/**
 * What the try shown of a step was offered and can no longer be acted on, for each of its checks: the record an earlier try leaves; empty
 * where it was offered nothing, or its fixes can be pressed.
 * @param step The step opened: its tries, and the one it shows.
 */
export const offeredIn = (step: { readonly tries: readonly Frozen<StepTry>[]; readonly shown: number | null }) => {
  const shown = step.tries.find((one) => one.try === step.shown);
  return (shown ? checksOf(shown) : []).flatMap((check) => {
    const blocker = blockerOf(check);
    return blocker && !blocker.pressable ? [blocker] : [];
  });
};

/**
 * Whether a check of the step's current try was given a fix of commands, pressable or not: a new try asked of it is a fix pressed.
 * @param step The step: its checks.
 */
export const fixedBy = (step: Checked) => checksOf(step).some((check) => blockerOf(check)?.remedies.some((one) => 'acts' in one) ?? false);

/**
 * Whether a person has something to press: a way out of one of them is commands to run, and not a hint alone.
 * @param blocking What stops the step now (`blockingOf`).
 */
export const hasFix = (blocking: readonly Blocking[]) => blocking.some(({ blocker }) => blocker.remedies.some((one) => 'acts' in one));

/**
 * Whether one of their ways out runs a check again: where one does, no other button for it stands beside.
 * @param blocking What stops the step now (`blockingOf`).
 */
export const rechecksIn = (blocking: readonly Blocking[]) =>
  blocking.some(({ blocker }) =>
    blocker.remedies.some(
      (one) =>
        'acts' in one &&
        one.acts.some(({ command, args }) => command === 'retry' && args.mode && 'value' in args.mode && args.mode.value === 'recheck'),
    ),
  );
