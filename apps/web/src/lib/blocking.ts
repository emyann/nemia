/**
 * What stops a step now, or holds a run behind others: each `blocker` the api serves that can be acted on (`pressable`), of a step's
 * checks and of the step itself, with the try it is of. The api says what a person may do about it; nothing here reads the check's
 * one-word move. Pure.
 */
import type { Blocker } from 'objects';
import type { RunDetail, StepView } from './runView.ts';
import type { StepTry } from './api/tries.ts';
import type { Frozen } from './frozen.ts';

/** A step's checks and what stops it for itself, as a row and a run's detail both give them. */
type Checked = Partial<Pick<StepView, 'check' | 'checks' | 'current' | 'blocker'>>;

/** What stops a step: its check's name, null where the step stops for itself, the try it is of, and what blocks with the ways out of it. */
export type Blocking = {
  readonly check: string | null;
  readonly try: number | null;
  readonly blocker: Blocker;
};

/** What blocks a check, as `objects` takes one: a run's view holds it read only, and nothing here writes it. */
const blockerOf = (check: { readonly blocker?: Frozen<Blocker> | undefined }) => check.blocker as Blocker | undefined;

/** Every check of a try: its list where it has several, else the one. */
const checksOf = <C>({ check, checks }: { readonly check?: C | null | undefined; readonly checks?: readonly C[] | null | undefined }) =>
  checks ?? (check ? [check] : []);

/**
 * What stops a step and can be acted on now: each of its checks in the step's order, then the step itself; none for a check that passed,
 * or whose fixes are a record.
 * @param step The step: its current try, its checks, and what stops it for itself.
 */
export const blockingOf = (step: Checked) =>
  [...checksOf(step).map((check) => ({ check: check.name as string | null, of: check })), { check: null, of: step }].flatMap(
    ({ check, of }) => {
      const blocker = blockerOf(of);
      return blocker?.pressable ? [{ check, try: step.current?.try ?? null, blocker } satisfies Blocking] : [];
    },
  );

/** A blocker as a page draws and presses it: what it is known by from a read of the run to the next, and what blocks. */
export type Stop = { readonly key: string; readonly blocker: Blocker };

/**
 * What a step's blocker is known by, from a read of the run to the next.
 * @param step The step's name.
 * @param of The try it is of.
 * @param check The check that stopped it, null where the step stops for itself.
 */
export const stopKey = (step: string, of: number | null, check: string | null) => `${step}/${of}/${check ?? ''}`;

/**
 * What stops a step now, each known by its try and its check.
 * @param step The step, by its name.
 */
export const stopsIn = (step: Checked & { readonly name: string }) =>
  blockingOf(step).map(({ check, try: of, blocker }) => ({ key: stopKey(step.name, of, check), blocker }) satisfies Stop);

/**
 * What stops each run another waits on, or is held until, that never succeeds without a person: each known by its place.
 * @param wait The wait on them, null where the run waits on none.
 */
export const waitStopsIn = (wait: Pick<NonNullable<RunDetail['waiting' | 'holding']>, 'blockers'> | null | undefined) =>
  (wait?.blockers ?? []).map((blocker, at) => ({ key: `run/${at}`, blocker: blocker }) satisfies Stop);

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
 * Whether a person has something to press: a way out of one of them is commands to run, and not a hint alone.
 * @param stops What stops the step or holds the run (`blockingOf`, `waitStopsIn`).
 */
export const hasFix = (stops: readonly { readonly blocker: Blocker }[]) =>
  stops.some(({ blocker }) => blocker.remedies.some((one) => 'acts' in one));

/**
 * What a run's wait on others says on hover: what it waits for, or why each that never succeeds without a person does not.
 * @param wait The wait, null where the run waits on none.
 */
export const waitTitle = (wait: Pick<NonNullable<RunDetail['waiting' | 'holding']>, 'message' | 'blockers'> | null | undefined) =>
  [wait?.message, ...(wait?.blockers ?? []).map((one) => one.message)].filter(Boolean).join('\n') || undefined;
