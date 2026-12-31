/**
 * Where a hook of the landing's programs works. Hooks of different runs run side by side, each in a folder of its own, and those of
 * different factories in one process, so neither the folder nor the factory is ever the process's: a hook does its work `within` one, and
 * every command it starts from there, however deep, runs in it, takes its factory's turn, says its lines in its factory's log and ends
 * when the program is stopped or leaves the factory.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Nemia } from '@nemia/sdk';

/** Where a hook works: the folder its commands run in, what stops them, and what it was handed of the factory it serves. */
export type Here = {
  readonly cwd: string;
  readonly signal: AbortSignal;
  readonly nemia: Nemia;
  readonly factory: string;
  readonly log: (line: string) => void;
};

const place = new AsyncLocalStorage<Here>();

/** Where the hook at work here works. */
export const here = () => {
  const at = place.getStore();
  if (at === undefined) throw new Error('no hook is at work here: call this within one (`within`)');
  return at;
};

/**
 * Does `work` in a folder: every command it starts runs there.
 * @param at The folder, what stops the commands, and the calls of Nemia the work may make.
 * @param work What is done there.
 */
export const within = <T>(at: Here, work: () => T) => place.run(at, work);

/**
 * Does `work` in the folder `cwd`, the rest as it is.
 * @param cwd The folder.
 * @param work What is done there.
 */
export const inFolder = <T>(cwd: string, work: () => T) => within({ ...here(), cwd }, work);

/**
 * Does `work` whose commands go on though the program is stopped: what puts back a folder that must not be left half changed.
 * @param work What is done.
 */
export const toItsEnd = <T>(work: () => T) => within({ ...here(), signal: new AbortController().signal }, work);
