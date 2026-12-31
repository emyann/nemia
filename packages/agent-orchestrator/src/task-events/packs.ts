/**
 * When the journals of settled tasks are packed (`packDue`, whose laws `contracts/pack-due.contract.ts` proves), and which go in a pack
 * together (`packsOf`). Pure: the packs are written and read by `packs.store.ts`.
 */
import type { PackDueOf, PackHold } from '../../contracts/pack-due.contract.ts';

/**
 * How long a settled task's journal stays whole: three days, in which most tasks answered or tried again are, and what a person asks of
 * the rows by SQL. And one more day before the oldest is packed, so that a sweep packs a day's journals side by side.
 */
export const JOURNAL_HOLD: PackHold = { wholeMs: 3 * 86_400_000, slackMs: 86_400_000 };

/**
 * How much text a pack holds: 256 KiB. The tasks of a run repeat each other's configuration, so that packed together they take less than
 * half of what they take one by one, and a pack this size is still read back whole in about 2 ms.
 */
export const PACK_BYTES = 256 * 1024;

/**
 * The moment up to which quiet tasks are packed now, or null where none is.
 * @param oldestQuietSince When the task quiet the longest and not packed had its last entry, or null where there is none.
 * @param now The time now, in milliseconds.
 * @param hold How long a journal stays whole.
 */
export const packDue: PackDueOf = (oldestQuietSince, now, hold) =>
  oldestQuietSince !== null && now - oldestQuietSince > hold.wholeMs + hold.slackMs ? now - hold.wholeMs : null;

/** A task a sweep packs: its id and the bytes of its entries. */
type Sized = { readonly id: string; readonly bytes: number };

/**
 * The tasks cut into packs, in the order they are given: each holds as many as fit `most` bytes, and a task larger than that is alone.
 * @param tasks The tasks to pack, by id, so that a run's stand side by side.
 * @param most The most text a pack of several tasks holds, in bytes.
 */
export const packsOf = <A extends Sized>(tasks: readonly A[], most: number) => {
  const packs: A[][] = [];
  let room = 0;
  for (const task of tasks) {
    const last = packs.at(-1);
    if (last !== undefined && task.bytes <= room) last.push(task);
    else {
      packs.push([task]);
      room = most;
    }
    room -= task.bytes;
  }
  return packs;
};
