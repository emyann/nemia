/**
 * The rules a session holds, kept in the frozen store as one file (`RULES.md`, mode 0444) under the digest of their content, empty for no
 * rules, and read back by that digest: what a step's record names once its session holds others than its frozen step says
 * (`StepRecord.rulesHeld`).
 */
import { frozenDir } from '../store-files/paths.store.ts';
import { workflowFilesDigest, workflowFilesOf, type WorkflowFile } from './files.store.ts';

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
    const kept = workflowFilesOf(frozenDir(home, hex)).find((file) => file.path === RULES_FILE);
    return kept && Buffer.from(kept.bytes).toString('utf8');
  } catch {
    return undefined;
  }
};
