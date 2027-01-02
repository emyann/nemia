/**
 * Whether an upgrade or a takeover changes a factory's instruction, its tree's `NEMIA.md`, with nobody asked again: what its filer then
 * holds `factory-instruction` for. Pure.
 */
import { DEFAULT_INSTRUCTION } from '../factory.ts';
import type { TreeFile, TreeMerge } from './merge.ts';

/** The bytes of the instruction among `files`, null where they hold none. */
const instructionIn = (files: readonly Pick<TreeFile, 'path' | 'bytes'>[]) =>
  files.find((file) => file.path === DEFAULT_INSTRUCTION)?.bytes ?? null;

/**
 * Whether `merge` changes the instruction cleanly: no conflict on it, and other bytes than the tree's. A conflict on it is settled by a
 * proposal of the Factory, which its approval judges.
 * @param merge The upgrade's merge of the factory's tree.
 * @param tree The tree's files now.
 */
export const instructionMerged = (merge: TreeMerge, tree: readonly TreeFile[]) => {
  const file = merge.files.find((one) => one.path === DEFAULT_INSTRUCTION);
  if (file === undefined || file.conflicts.length > 0) return false;
  const [was, next] = [instructionIn(tree), file.build(new Map())];
  return was === null || next === null ? was !== next : !was.equals(next);
};

/**
 * Whether a takeover by `render` leaves the factory another instruction than the `words` it reads now, blank edges apart: once taken
 * over, its instruction is its tree's.
 * @param words The instruction's words now, null for none.
 * @param render The files the template renders.
 */
export const instructionTaken = (words: string | null, render: readonly Pick<TreeFile, 'path' | 'bytes'>[]) =>
  (words ?? '').trim() !== (instructionIn(render)?.toString('utf8') ?? '').trim();
