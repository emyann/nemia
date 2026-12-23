/**
 * How many story files the stories' Vitest runs at once: the storybook project's `maxWorkers` (`vitest.config.ts`), said by the pinned
 * place's runner before it starts them (`test/e2e/stories/pinned.ts`). Proved by `contracts/stories-workers.contract.ts`.
 */
import type { StoriesWorkersOf } from '../contracts/stories-workers.contract.ts';
import { askedCount } from './asked.ts';

/** The variable a person sets to ask for as many story files at once. */
export const STORIES_WORKERS = 'STORIES_WORKERS';

/** The most story files at once where the machine's memory is shared: at two the whole run held 4.9 GB, at four 6.8 (23 Dec). */
const SHARED_MOST = 2;

/**
 * The bound: under CI as many as `STORIES_WORKERS` asks, else one a core; anywhere else as many as it asks up to `SHARED_MOST`, else one
 * at a time. An ask that is no whole number of one or more is refused, naming what to set.
 * @param asked Whether this runs under CI, what `STORIES_WORKERS` holds, and the machine's cores.
 */
export const storiesWorkersOf: StoriesWorkersOf = (asked) => {
  if (asked.asked === undefined || asked.asked === '') return { kind: 'workers', workers: asked.ci ? asked.cores : 1 };
  const count = askedCount(asked.asked);
  if (count !== undefined) return { kind: 'workers', workers: asked.ci || count < SHARED_MOST ? count : SHARED_MOST };
  return {
    kind: 'refused',
    message: `${STORIES_WORKERS}=${asked.asked} is no whole number of one or more: set it to how many story files to run at once (${STORIES_WORKERS}=2), or unset it`,
  };
};
