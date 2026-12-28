/**
 * The ways out Nemia offers of a run that waits on another which never succeeds without a person (agent-orchestrator,
 * src/waited-ways/waited-ways.ts, `waitedWays`), the recommended one first. The run waited on failed, was called off or is not in the store
 * (`waitStanding`), and the run that waits follows it (`--after`), is held until it succeeds (`nemia hold --until`), or joins it as a part
 * its split started, which is no hold.
 *
 * Whether the run waited on takes another try is read off the refusal `nemia retry` asks (`retryRefusal`), step by step: a failed run whose
 * files are gone takes none, and neither does one no step of which a plain try would go on from.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The run waited on as this choice reads it. */
export type DeadWait = {
  /** Why it never succeeds on its own. */
  readonly why: 'failed' | 'cancelled' | 'missing';
  /** Whether a step of it takes another try now. */
  readonly tried: boolean;
  /** Whether what waits is a hold a person put, which they can lift. */
  readonly held: boolean;
};

/**
 * One way out, which src/waited-ways/waited-ways.ts writes as a remedy: try the run waited on again (`retry`), let what waits on it go on
 * (`release`), lift the hold (`lift`), call off the run that waits (`cancel`); `restart` is no command but what to do in words, starting
 * the work again, since the run that is not there never comes.
 */
export type WaitedWay = 'retry' | 'release' | 'lift' | 'cancel' | 'restart';

/** How far down each way stands: the less of the work it keeps, the further. */
const PLACE: Readonly<Record<WaitedWay, number>> = { retry: 0, release: 1, lift: 2, cancel: 3, restart: 4 };

const waitedWaysSpec = spec<(wait: DeadWait) => readonly WaitedWay[]>({
  ensures: {
    onlyAFailedRunIsTriedAgain: {
      description:
        'The run waited on is tried again exactly where it failed and a step of it takes a try: one called off or missing takes none',
      condition: ({ input: [w], output }) => output.includes('retry') === (w.why === 'failed' && w.tried),
    },
    onlyARunThereIsReleased: {
      description: 'What waits is let go exactly where the store has the run waited on: a missing one has nothing to release',
      condition: ({ input: [w], output }) => output.includes('release') === (w.why !== 'missing'),
    },
    onlyAHoldIsLifted: {
      description: 'A lift is offered exactly where a person holds the run: one started after another has no hold to lift',
      condition: ({ input: [w], output }) => output.includes('lift') === w.held,
    },
    itCanAlwaysBeCalledOff: {
      description: 'The run that waits can always be called off',
      condition: ({ output }) => output.includes('cancel'),
    },
    startedAgainOnlyWithNoOtherWayOn: {
      description: 'Starting the work again is said exactly where nothing else lets it go on: it follows a run that is missing',
      condition: ({ input: [w], output }) => output.includes('restart') === (w.why === 'missing' && !w.held),
    },
    mostWorkKeptFirst: {
      description:
        'The ways stand by how much of the work they keep, the most first and so recommended, each once: calling the run off comes after every command that lets it go on',
      condition: ({ output }) => output.every((a, i) => output.every((b, j) => i >= j || PLACE[a] < PLACE[b])),
    },
  },
});

/** `waitedWays`' type, which src/waited-ways/waited-ways.ts takes. */
export type WaitedWaysOf = Implementation<typeof waitedWaysSpec>;
