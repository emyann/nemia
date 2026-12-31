/**
 * The store's pause composed onto a run read (`paused`), and the inbox's folder (`inboxDir`). A run's files directory is the layer's
 * (`src/store-files/paths.store.ts`). A run's record, its claim, its asks and its person's markers (cancellation, pruning,
 * hold, labels, what was said before a step was filed, a refresh ask, `nemia delete runs`'s marker) are records of the keyspace
 * (`src/runs/records.store.ts`): the Run door (`src/runs/runs.store.ts`) is the one way src reads and writes a run
 * (`test/run-store.test.ts`).
 */
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { readPause } from '../pause/pause.store.ts';
import type { Pause } from '../pause/pause.ts';
import type { Run } from './record.ts';

/**
 * The run as it reads with the store's pause (`readPause`) composed onto it — the one given, read where none is — or without one while
 * none stands: a run the tick's memo kept is read with the pause as it stands now, so the pause is in no run's stamp: a run at rest has
 * nothing due for it to hold, and one it holds anything of is `running`, never at rest. A run that already reads with the pause as it
 * stands now, or with none while none does, is the very run given, which the memo knows by identity (`keptOf`). Never written into the
 * record.
 * @param home The store's root folder.
 * @param run The run as its record reads.
 * @param pause The store's pause, read where none is given.
 */
export function paused(home: string, run: Run, pause: Pause | null = readPause(home)) {
  if (isDeepStrictEqual(run.pause ?? null, pause)) return run;
  const { pause: _, ...bare } = run;
  return pause ? { ...bare, pause } : bare;
}

/**
 * The inbox: cards before they are started, one `<name>.md` per card (`parseInboxCard` in inbox.ts), in the store beside `runs/` — not in a
 * repository, since a card's `repo:` says which one the idea is about.
 * @param home The store's root folder.
 */
export const inboxDir = (home: string) => path.join(home, 'inbox');
