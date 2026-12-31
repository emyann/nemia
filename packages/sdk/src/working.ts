/** What the two halves of a program at work for a factory share: what was said to it, the api, the time, its log and the call of a hook. */
import type { Api } from './api.ts';
import type { Clock } from './clock.ts';
import type { Said } from './program.ts';
import { settingsFor } from './settings.ts';
import type { Call, SettingTypes } from './types.ts';

/** A program at work for one factory. */
export type Working = {
  readonly said: Said;
  readonly factory: string;
  /** The folder the program keeps the factory's files in. */
  readonly stateDirectory: string;
  readonly api: Api;
  readonly clock: Clock;
  /** Prints one line. */
  readonly log: (line: string) => void;
  /** Takes an error nothing handled: the program ends its work for this factory, and starts it again. */
  readonly failed: (err: unknown) => void;
  /** Aborted when the program is stopped, or leaves the factory. */
  readonly signal: AbortSignal;
  /** The hooks at work now, which a stop waits for. */
  readonly atWork: Set<Promise<void>>;
};

/** How long a hook that could not be called, its settings unread, waits before it is tried. */
export const UNREAD_MS = 5_000;

/** How long after a watch ended it is opened again. */
export const REOPEN_MS = 2_000;

/**
 * What an error says, in a line.
 * @param err What was thrown.
 */
export const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * What every hook is handed, its settings read afresh; or null, said in the log, where they could not be: the hook is not called then,
 * and that is no try of its own.
 * @param about What the hook is called about, as a line of the log says it.
 */
export const callFor = async ({ said, factory, stateDirectory, api, signal, log }: Working, about: string) => {
  try {
    const read = Object.keys(said.settings).length === 0 ? { values: {} } : settingsFor(said.settings, await api.settings());
    if (read.wrong === undefined)
      return { factory, settings: read.values, stateDirectory, nemia: api.nemia, log, signal } satisfies Call<SettingTypes>;
    log(`${about}: not called: ${read.wrong}`);
  } catch (err) {
    if (!signal.aborted) log(`${about}: not called: ${messageOf(err)}`);
  }
  return null;
};

/**
 * Starts work a stop waits for.
 * @param work What is done; an error it does not handle is this factory's alone.
 */
export const start = ({ atWork, failed }: Working, work: () => Promise<void>) => {
  const going = work()
    .catch(failed)
    .finally(() => atWork.delete(going));
  atWork.add(going);
};

/**
 * Says that a watch ended once, and again only after it was well.
 * @param what What is watched, as a line of the log says it.
 */
export const outage = ({ log, signal }: Working, what: string) => {
  let said = false;
  return {
    well: () => {
      said = false;
    },
    ended: (why: string) => {
      if (!said && !signal.aborted) log(`${what} cannot be followed (${why}): trying again`);
      said = true;
    },
  };
};
