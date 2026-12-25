/**
 * What a factory's line of the sidebar says of it (`factorySigns`, src/lib/sidebar.ts), from the store-wide read of the runs not finished
 * (`openRunsQuery()`, every run carrying its factory): how many of its runs wait on the person, how many are in flight, how many wait
 * on the parts they started, and whether a session of it is at work.
 * A run belongs to the factory it names, and a run naming none to the default factory, as every list of the board reads it.
 * No read is asked per factory: the sidebar and Home group the one read itself.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A factory as the sidebar lists it: its name, and whether it is the default factory, which holds every run naming none. */
export type SidebarFactory = { readonly name: string; readonly default: boolean };

/**
 * A run of the store-wide read, as the sidebar counts it: the factory it names (null for none), where the read has it (`stands`: it
 * `waits` on the person, `flies`, or is `onParts`, open on the runs it started), and whether a session of it is at work (a step working or
 * checking, of a run judged and not called off, as `atWork` counts one).
 */
export type SidebarRun = { readonly factory: string | null; readonly stands: 'waits' | 'flies' | 'onParts'; readonly working: boolean };

/**
 * What a factory's line says: how many of its runs wait on the person, how many are in flight (which Home says as `5 in flight`), how
 * many wait on their parts, each part counted as the run it is, and whether a session of it is at work.
 */
export type FactorySigns = { readonly waiting: number; readonly inFlight: number; readonly onParts: number; readonly alive: boolean };

/** Whether `run` is in `factory`: it names it, or it names none and `factory` is the default. */
const isIn = (run: SidebarRun, factory: SidebarFactory) => (factory.default ? run.factory === null : run.factory === factory.name);

const factorySignsSpec = spec<(factory: SidebarFactory, runs: readonly SidebarRun[]) => FactorySigns>({
  ensures: {
    countsWhatWaitsInIt: {
      description: "A factory counts something waiting on the person exactly where one of its own runs waits, never another factory's",
      condition: ({ input: [factory, runs], output }) =>
        output.waiting > 0 === runs.some((run) => isIn(run, factory) && run.stands === 'waits'),
    },
    aliveExactlyWhenItsSessionWorks: {
      description: 'A factory shows the at-work sign exactly where a session of one of its own runs is at work',
      condition: ({ input: [factory, runs], output }) => output.alive === runs.some((run) => isIn(run, factory) && run.working),
    },
    inFlightExactlyWhereOneFlies: {
      description: "A factory counts a run in flight exactly where one of its own runs is in flight, never another factory's",
      condition: ({ input: [factory, runs], output }) =>
        output.inFlight > 0 === runs.some((run) => isIn(run, factory) && run.stands === 'flies'),
    },
    onPartsExactlyWhereOneWaitsOnItsParts: {
      description: "A factory counts a run on its parts exactly where one of its own runs waits on them, never another factory's",
      condition: ({ input: [factory, runs], output }) =>
        output.onParts > 0 === runs.some((run) => isIn(run, factory) && run.stands === 'onParts'),
    },
    aRunIsCountedOnce: {
      description:
        'A factory holding exactly one run of its own counts it once: waiting, in flight or on its parts, never two of them and never none',
      condition: ({ input: [factory, runs], output }) =>
        runs.filter((run) => isIn(run, factory)).length !== 1 || output.waiting + output.inFlight + output.onParts === 1,
    },
    neverBelowNothing: {
      description: 'A factory never counts fewer than nothing waiting on the person, in flight or on its parts',
      condition: ({ output }) => output.waiting >= 0 && output.inFlight >= 0 && output.onParts >= 0,
    },
  },
});

/** `factorySigns`' type, which src/lib/sidebar.ts takes. */
export type FactorySignsOf = Implementation<typeof factorySignsSpec>;
