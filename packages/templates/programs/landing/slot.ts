/**
 * The landing's one slot, which the runs of a factory that land one at a time ask for side by side. Who holds it is read from the
 * conditions the api serves and from what this process gave that the api does not serve yet, so a program started again answers as the one
 * before it would. The answer is decided and recorded in one turn of the event loop, so two asks at once are never both given it
 * (`test/landing-orders.test.ts` searches the orders).
 */
import type { SlotOf } from '../../contracts/landing-slot.contract.ts';
import { type ServedRun, ageOf, holds, landingOf } from './served.ts';

/**
 * The run to wait behind, or null where the slot is the asker's.
 * @param asker The run that asks.
 * @param holders The runs that hold the slot.
 * @param line The runs that ask for it, the one started first ahead.
 * @public tsverify proves it by its contract.
 */
export const slotOf: SlotOf = (asker, holders, line) => {
  const other = holders.find((one) => one !== asker);
  if (other !== undefined) return other;
  if (holders.length > 0) return null;
  const first = line.at(0);
  return first === undefined || first === asker ? null : first;
};

/** How long a run that asked keeps its place in the line without asking again, in milliseconds. */
const LINE_MS = 60_000;

/** The landing's slot, as one program keeps it. */
export type Slot = {
  /** Asks for the slot: null where it is the run's, which then holds it; else the run it waits behind. */
  readonly take: (run: ServedRun) => Promise<string | null>;
  /** The run it would wait behind, or null, with nothing given and no place taken in the line. */
  readonly look: (run: ServedRun) => Promise<string | null>;
  /** Takes back what was given to the run and the api does not serve: it was not written, or the run needs it no more. */
  readonly release: (name: string) => void;
};

/**
 * A slot nobody was given yet.
 * @param unfinished Reads the runs of the factory that are not finished, as the api serves them now.
 * @param now The time, in milliseconds.
 */
export const slotAmong = (unfinished: () => Promise<readonly ServedRun[]>, now: () => number = Date.now) => {
  const given = new Map<string, number>();
  const asked = new Map<string, { readonly age: string; readonly at: number }>();
  let reading: Promise<readonly ServedRun[]> | undefined;

  const read = () =>
    (reading ??= unfinished().finally(() => {
      reading = undefined;
    }));

  const settled = (runs: readonly ServedRun[]) => {
    const named = new Map(runs.map((one) => [one.metadata.name, one]));
    for (const [name, tried] of given) {
      const run = named.get(name);
      if (run === undefined || landingOf(run)?.current?.try !== tried || holds(run)) given.delete(name);
    }
    for (const [name, { at }] of asked) if (now() - at > LINE_MS || !named.has(name)) asked.delete(name);
  };

  const behind = async (run: ServedRun) => {
    const { name } = run.metadata;
    const runs = await read();
    settled(runs);
    const holders = [...runs.filter(holds).map((one) => one.metadata.name), ...given.keys()];
    const line = [...new Map(asked).set(name, { age: ageOf(run), at: now() })]
      .sort(([, a], [, b]) => (a.age < b.age ? -1 : 1))
      .map(([one]) => one);
    return slotOf(name, holders, line);
  };

  return {
    take: async (run) => {
      const { name } = run.metadata;
      asked.set(name, { age: ageOf(run), at: now() });
      const other = await behind(run);
      if (other === null) {
        asked.delete(name);
        given.set(name, landingOf(run)?.current?.try ?? 0);
      }
      return other;
    },
    look: behind,
    release: (name) => void given.delete(name),
  } satisfies Slot;
};
