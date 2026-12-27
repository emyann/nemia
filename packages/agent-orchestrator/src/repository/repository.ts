/**
 * The pure half of the reads of a factory's repository: which commit a read is of (`repositoryAsked`, proved by
 * contracts/repository-asked.contract.ts), the one branch a run is read at (`runBranchRead`, proved by
 * contracts/run-branch-read.contract.ts), the token that keeps a later page on its first page's commit (`pageToken`, `pageTokenRead`),
 * where a file's bytes are served (`contentAddress`), whether they are text (`isTextFile`), and a text cut to what a page holds of one
 * (`cutAt`). Pure.
 */
import type { RepositoryAskedOf } from '../../contracts/repository-asked.contract.ts';
import type { RunBranchReadOf } from '../../contracts/run-branch-read.contract.ts';
import { badToken, continuedAfter, continueToken } from '../object/page.ts';
import { Invalid } from '../refusal/refusal.ts';

/**
 * What a read is of: the commit of the page before it, a run's branch, a ref by its name, or the base branch; refused where it names both
 * a run and a ref.
 * @param run The run the read names, or null.
 * @param ref The branch, tag or commit the read names, or null.
 * @param pinned The commit the page before was read at, or null on a first page.
 */
export const repositoryAsked: RepositoryAskedOf = (run, ref, pinned) => {
  if (run !== null && ref !== null) return { refused: 'both' };
  if (pinned !== null) return { at: 'commit', commit: pinned };
  if (run !== null) return { at: 'run', run };
  return ref === null ? { at: 'base' } : { at: 'ref', ref };
};

/**
 * The one branch a run's work is read at, or why there is none to pick: its result's, else, while it has none, its steps'.
 * @param results The branches of its result, each once.
 * @param cut Every branch its steps were cut, each once.
 */
export const runBranchRead: RunBranchReadOf = (results, cut) => {
  const among = results.length > 0 ? results : cut;
  const branch = among.at(0);
  if (branch === undefined) return { refused: 'none' };
  return among.length === 1 ? { branch } : { refused: 'several' };
};

/**
 * The `continue` token of a page that starts at `start` of a read of `commit`.
 * @param commit The commit the page before was read at, by its whole id.
 * @param start The index of the page's first item.
 */
export const pageToken = (commit: string, start: number) => continueToken(`${commit} ${start}`);

/**
 * The commit and the start `token` was made of (`pageToken`), or `Invalid` where it is none.
 * @param token The `continue` token a request passed.
 */
export const pageTokenRead = (token: string) => {
  const text = continuedAfter(token);
  if (text instanceof Invalid) return text;
  const [, commit, start] = /^([0-9a-f]{40,64}) (\d{1,15})$/.exec(text) ?? [];
  return commit === undefined || start === undefined ? badToken(token) : { commit, start: Number(start) };
};

/**
 * Where the api serves a file's bytes at one commit.
 * @param at The volume that holds the file: its factory and its name.
 * @param file The file's path from the repository's root.
 * @param commit The commit, by its whole id.
 */
export const contentAddress = (at: { readonly namespace: string; readonly name: string }, file: string, commit: string) =>
  `/api/namespaces/${encodeURIComponent(at.namespace)}/volumes/${encodeURIComponent(at.name)}/files/${encodeURIComponent(file)}/content?ref=${commit}`;

/** How many of a file's first bytes say whether it is text, as git looks. */
const LOOKED = 8000;

/**
 * Whether a file is text: none of its first bytes is a NUL.
 * @param bytes The file's bytes.
 */
export const isTextFile = (bytes: Uint8Array) => !bytes.subarray(0, LOOKED).includes(0);

/**
 * `text`, its start alone where it is longer than `most`, and whether it was cut, said only where it was.
 * @param text The text of a line or a message.
 * @param most The most characters answered of it.
 */
export const cutAt = (text: string, most: number) => (text.length > most ? { text: text.slice(0, most), cut: true } : { text });
