/**
 * What a walk of the store met that may be named by no row, gathered as it is told of each name (`metIn`), so the sweep that finds strays
 * reads no name of its own: the files in the steps' files folders by run, the closeouts of checks, the bytes and parts of uploads, and the
 * folders of runs and of their worktrees; and which of those folders hold a git checkout, at any depth. Which names those are is
 * `strayPlaceOf`'s. Pure.
 */
import type { StrayKind } from '../../contracts/stray.contract.ts';
import { strayPlaceOf, uploadName, type FilesMet } from './strays.ts';

/** A folder, a closeout or an upload met, by what it may be a stray of and its name. */
type NameMet = { readonly kind: Exclude<StrayKind, 'step-file' | 'transcript'>; readonly name: string; readonly size: number };

/** The name git gives what makes a folder a checkout: a folder in a clone, a file in a worktree. */
export const GIT_NAME = '.git';

/** The end of a check's closeout, after its task. */
const CLOSEOUT_END = '.closeout.json';

/** The name of what was met as a stray: a closeout by its check's task, an upload by its namespace and its own, a folder by its own. */
const nameMet = (kind: NameMet['kind'], name: string, inside = '') => {
  if (kind === 'check-closeout') return name.slice(0, -CLOSEOUT_END.length);
  return kind === 'upload' ? uploadName(name, inside) : name;
};

/**
 * Gathers what a walk of the store tells: `tell` is handed to the walk, and the rest is what it met once it is over.
 * @param home The store's root.
 */
export const metIn = (home: string) => {
  const files = new Map<string, FilesMet>();
  const names: NameMet[] = [];
  const checkouts = new Set<string>();
  const tell = (at: string, is: 'folder' | 'file' | 'other', size: number, writtenMs: number) => {
    const [top = '', name = '', folder, step = '', first = '', ...rest] = at.slice(home.length + 1).split('/');
    if (at.endsWith(`/${GIT_NAME}`)) checkouts.add(`${top}/${name}`);
    const kind = strayPlaceOf({ top, name, is, inside: folder === undefined ? null : { folder, step, first, deeper: rest.length > 0 } });
    if (kind === null) return;
    if (kind !== 'step-file') {
      names.push({ kind, name: nameMet(kind, name, folder), size: is === 'file' ? size : 0 });
      return;
    }
    const steps = files.get(name) ?? new Map<string, Map<string, { size: number; writtenMs: number }>>();
    files.set(name, steps);
    const inStep = steps.get(step) ?? new Map<string, { size: number; writtenMs: number }>();
    steps.set(step, inStep.set([first, ...rest].join('/'), { size, writtenMs }));
  };
  return { files, names, checkouts, tell };
};
