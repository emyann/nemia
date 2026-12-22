/**
 * The backend the engine hands its runners, which chooses at each start where the session runs (`docs/backends.md`): inside the wall where
 * the machine can wall, on the host where it cannot and the layer above lets the session run bare, or nowhere (`startsOn`, proved,
 * `contracts/wall-start.contract.ts`). Nothing is kept of a choice: a machine given bubblewrap while the engine runs walls its next
 * session, and leave taken back starts no other.
 */
import type { StartsOnOf } from '../../contracts/wall-start.contract.ts';
import type { Backend } from './backend.ts';
import { hostBackend } from './host.ts';
import { UNREAD, wallBackend, wallLast, type WallAt, type WallRead } from './wall-backend.ts';

/** Leave to run bare, the layer above's: whether a session of a harness may, asked at each start, and what a refused one is told to do. */
export type BareLeave = { readonly allowed: (harness: string | undefined) => boolean; readonly words: string };

/** Where the two backends are built, the leave to run bare, and how the machine's wall is read (`wallLast` where a test gives none). */
export type ChosenAt = WallAt & { readonly bare?: BareLeave | undefined; readonly read?: () => WallRead | undefined };

/**
 * Where one session starts: in the wall wherever the machine makes one, else bare where it may, else nowhere.
 * @param wall The machine's wall, as read now.
 * @param mayRunBare Whether the layer above lets this session run bare.
 * @public Read by tsverify, which proves it.
 */
export const startsOn: StartsOnOf = (wall, mayRunBare) => (wall === 'walls' ? 'wall' : mayRunBare ? 'host' : 'refused');

/**
 * The backend that chooses at each start between the wall's and the host's. A start refused says what the machine lacks, then the
 * leave's own words. A machine nobody has read yet starts nothing: the engine reads it before its first pass.
 * @param at Where the two are built, whether a session may run bare (absent: every session may), and the wall's read.
 */
export const chosenBackend = (at: ChosenAt) => {
  const { bare, read = wallLast, ...where } = at;
  const wall = wallBackend(where);
  const host = hostBackend(where);
  return {
    get declared() {
      return read()?.kind === 'walls' ? wall.declared : host.declared;
    },
    place: (r, own) => {
      const found = read();
      if (found === undefined) return { refused: UNREAD };
      const on = startsOn(found.kind, bare?.allowed(r.harness) ?? true);
      if (on === 'wall') return wall.place(r, own);
      if (on === 'host') return host.place(r);
      return { refused: [found.kind === 'missing' ? found.words : '', bare?.words ?? ''].filter(Boolean).join(' ') };
    },
  } satisfies Backend;
};
