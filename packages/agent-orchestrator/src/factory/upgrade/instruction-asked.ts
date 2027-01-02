/**
 * Whether an upgrade or a change of the settings changes a factory's instruction, its tree's `NEMIA.md`, with nobody asked
 * again: what its filer then holds `factory-instruction` for. Pure.
 */
import { DEFAULT_INSTRUCTION } from '../factory.ts';
import type { TreeFile, TreeMerge } from './merge.ts';

/** The bytes of the instruction among `files`, null where they hold none. */
const instructionIn = (files: readonly Pick<TreeFile, 'path' | 'bytes'>[]) =>
  files.find((file) => file.path === DEFAULT_INSTRUCTION)?.bytes ?? null;

/** Whether `was` and `next`, null for no file, are other bytes. */
const differ = (was: Buffer | null, next: Buffer | null) => (was === null || next === null ? was !== next : !was.equals(next));

/**
 * Whether `merge` changes the instruction cleanly: no conflict on it, and other bytes than the tree's. A conflict on it is settled by a
 * proposal of the Factory, which its approval judges.
 * @param merge The upgrade's merge of the factory's tree.
 * @param tree The tree's files now.
 */
export const instructionChanged = (merge: TreeMerge, tree: readonly TreeFile[]) => {
  const file = merge.files.find((one) => one.path === DEFAULT_INSTRUCTION);
  if (file === undefined || file.conflicts.length > 0) return false;
  return differ(instructionIn(tree), file.build(new Map()));
};

/**
 * Whether two renders of a factory's template, over the settings it holds and those it will, give it another instruction.
 * @param was The files rendered over the settings held; undefined where they do not render.
 * @param next The files rendered over the settings as they will be.
 */
export const instructionResettled = (
  was: readonly Pick<TreeFile, 'path' | 'bytes'>[] | undefined,
  next: readonly Pick<TreeFile, 'path' | 'bytes'>[],
) => differ(instructionIn(was ?? []), instructionIn(next));
