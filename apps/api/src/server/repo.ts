/**
 * The folder the daemon's pass ticks in (`repoOf`, read by main.ts), and the checkout this api's source is in (`HOME_REPO`): never a
 * request's place, which its factory alone gives (`placeFor`, factory/place.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Running } from 'agent-orchestrator';

/** The checkout this api's source is in: the repository a person started it from. */
export const HOME_REPO = path.resolve(import.meta.dirname, '..', '..', '..', '..');

/**
 * The folder the daemon's pass ticks in (main.ts), and never a request's place: no route reads it, a request being placed by its factory
 * alone (`placeFor`, factory/place.ts). `HKB_REPO` when set — how the tests and `npm run e2e` give it a fixture — else, where the api runs
 * an install (`running`), the repository it was built from where that is a folder on disk, and its own checkout otherwise. None where the
 * install's `source` is no folder — an install unpacked from a published archive, whose source is the address it was downloaded from: an
 * address is never a folder, so it is never joined into one.
 * @param env The api's environment, read for HKB_REPO.
 * @param running The install the api runs from, or undefined where it runs no install.
 */
export const repoOf = (env: NodeJS.ProcessEnv, running?: Running) => {
  const given = env.HKB_REPO?.trim();
  if (given) return path.resolve(given);
  if (running?.kind !== 'install') return HOME_REPO;
  return isFolder(running.source) ? path.resolve(running.source) : undefined;
};

/** Whether `at` is a folder on disk, as written: an address (`https://…`) is not. */
const isFolder = (at: string) => {
  if (!path.isAbsolute(at)) return false;
  try {
    return fs.statSync(at).isDirectory();
  } catch {
    return false;
  }
};
