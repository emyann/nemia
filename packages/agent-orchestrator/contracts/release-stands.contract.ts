/**
 * Where an installed release stands for the sweep that removes releases (agent-orchestrator, src/retention/retention.ts): `releaseStands`,
 * given the releases installed, newest first, the one the store's pointer names, and the tag asked of. It says what the sweep's rule
 * (`retention`) holds for the release whatever runs now, so a page can say what it waits for with no read of the processes.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { Installed } from './retention.contract.ts';

/**
 * The release in use (`Current`); one kept for being among the two newest (`Newest`); one that goes as soon as nothing runs on it
 * (`Older`); or any, where the store names none in use and so removes none (`Unpointed`).
 */
export type ReleaseStands = 'Current' | 'Newest' | 'Older' | 'Unpointed';

/** Whether `tag` is one of the two newest of `installed`. */
const amongTheNewest = (installed: readonly Installed[], tag: string) => installed.some((r, i) => i < 2 && r.tag === tag);

const releaseStandsSpec = spec<(installed: readonly Installed[], current: string | null, tag: string) => ReleaseStands>({
  /** The installed releases are distinct folders, newest first (`newestFirst`), and the tag asked of is one of them. */
  requires: ({ input: [installed, , tag] }) =>
    installed.every((r, i) => installed.every((o, j) => j <= i || o.tag !== r.tag)) && installed.some((r) => r.tag === tag),
  ensures: {
    noPointerNoStanding: {
      description: 'Every release is unpointed where the store names none in use, and none is otherwise',
      condition: ({ input: [, current], output }) => (output === 'Unpointed') === (current === null),
    },
    theOneInUse: {
      description: 'The release the pointer names is the one in use, and no other is',
      condition: ({ input: [, current, tag], output }) => (output === 'Current') === (tag === current),
    },
    theTwoNewestStay: {
      description: 'A release among the two newest is never said to go once unused',
      condition: ({ input: [installed, , tag], output }) => output !== 'Older' || !amongTheNewest(installed, tag),
    },
    everyOtherGoes: {
      description: 'A release neither in use nor among the two newest goes once nothing runs on it',
      condition: ({ input: [installed, current, tag], output }) =>
        current === null || tag === current || amongTheNewest(installed, tag) || output === 'Older',
    },
  },
});

/** `releaseStands`' type, which the code takes: it then imports nothing of tsverify. */
export type ReleaseStandsOf = Implementation<typeof releaseStandsSpec>;
