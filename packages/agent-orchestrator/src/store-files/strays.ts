/**
 * What the store keeps that no row names, the pure half (contracts/stray.contract.ts): which names a walk met may be a stray
 * (`strayPlaceOf`), whether the clock may take the strays of a sweep (`strayBound`), and what is done with one (`strayFate`). The rows are
 * `strays.store.ts`'s and the sweep's step `strays.verb.ts`'s.
 */
import type { StrayBound, StrayFated, StrayKind, StrayPlaceOf } from '../../contracts/stray.contract.ts';

export type { StrayBy, StrayFate, StrayHeld, StrayKind, StrayMet, StrayOwner } from '../../contracts/stray.contract.ts';

/** How long a finding waits after the feed said it, before the clock removes it: 7 days, in milliseconds. */
export const STRAY_KEPT = 7 * 24 * 60 * 60 * 1000;

/**
 * The most the strays of one sweep may hold for the clock to take them, as a share of what the store's files take: past a hundredth, the
 * rows are likelier to be wrong than the files, as after a database is put back from an older copy, and a person says. The 18 closeouts
 * measured in a store of years were under 0.1 MB.
 */
export const STRAY_SHARE = 0.01;

/** What the strays of any store may hold for the clock to take them, in bytes, since a hundredth of a small store is nothing: 1 MiB. */
const STRAY_FLOOR = 1024 * 1024;

/**
 * The most bytes the clock may take of a store in one sweep.
 * @param bytes What the store's files take, in bytes.
 */
export const strayMost = (bytes: number) => Math.max(STRAY_FLOOR, Math.floor(bytes * STRAY_SHARE));

/**
 * What a name a walk of the store met may be a stray of, null for one that is never judged (contracts/stray.contract.ts).
 * @param met The name, where it is and what it is.
 */
export const strayPlaceOf: StrayPlaceOf = (met) => {
  const { top, name, is, inside } = met;
  if (top === 'checks') return inside === null && is === 'file' && name.endsWith('.closeout.json') ? 'check-closeout' : null;
  if (name.includes('.')) return null;
  if (inside === null) {
    if (is !== 'folder') return null;
    return top === 'runs' ? 'run-folder' : top === 'worktrees' ? 'run-worktrees' : null;
  }
  if (top !== 'runs' || is !== 'file' || inside.folder !== 'artifacts') return null;
  const ofTheRun = inside.deeper ? inside.first === 'given' || inside.first === 'checks' : inside.first === 'closeout.json';
  return ofTheRun ? null : 'step-file';
};

/**
 * Who lets the strays of a sweep go (contracts/stray.contract.ts).
 * @param met What they come to.
 * @param most The most bytes the clock may take (`strayMost`).
 */
export const strayBound: StrayBound = (met, most) => (met.runFolders > 0 || met.bytes > most ? 'Person' : 'Clock');

/**
 * What is done with bytes looked at now (contracts/stray.contract.ts).
 * @param seen What is known of them now.
 * @param held The row of their finding, or null where they have none.
 * @param by Who lets the strays of this sweep go.
 * @param now The time now, in milliseconds.
 * @param keptFor How long a finding waits, in milliseconds.
 */
export const strayFate: StrayFated = (seen, held, by, now, keptFor) => {
  if (!seen.there) return held === null ? 'leave' : held.removing ? 'say' : 'forget';
  if (seen.owner === 'Unsure') return 'leave';
  if (seen.owner === 'Row') return held === null ? 'leave' : 'forget';
  if (held !== null && held.removing) return seen.checkout ? 'leave' : 'remove';
  if (seen.checkout || by === 'Person') return held !== null && held.waits ? 'leave' : 'wait';
  if (held === null || held.waits) return 'find';
  return now - held.foundMs >= keptFor ? 'remove' : 'leave';
};
