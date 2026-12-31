/**
 * The rules a session holds, kept in the frozen store as one file (`RULES.md`, mode 0444) under the digest of their content, empty for no
 * rules, and read back by that digest: what a step's record names once its session holds others than its frozen step says
 * (`StepRecord.rulesHeld`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { frozenDir } from '../record/places.store.ts';
import { workflowFilesDigest, type WorkflowFile } from './files.store.ts';

/** The one file of a frozen folder of rules. */
const RULES_FILE = 'RULES.md';

/**
 * The folder to keep for `rules`: one file, their words, read-only.
 * @param rules The rules' words, empty for none.
 */
export const rulesFilesOf = (rules: string) => [{ path: RULES_FILE, mode: 0o444, bytes: Buffer.from(rules) }] satisfies WorkflowFile[];

/**
 * The rules kept under `hex`: one of `known` where its digest is that, with nothing read, else the file; undefined where the file does not
 * read, as once removed by hand.
 * @param home The store's root folder.
 * @param hex The hex of their digest.
 * @param known Rules the caller already holds, tried first.
 */
export const rulesKept = (home: string, hex: string, known: readonly string[]) => {
  const same = known.find((rules) => workflowFilesDigest(rulesFilesOf(rules)) === hex);
  if (same !== undefined) return same;
  try {
    return fs.readFileSync(path.join(frozenDir(home, hex), RULES_FILE), 'utf8');
  } catch {
    return undefined;
  }
};
