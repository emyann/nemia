/**
 * What a walled session may reach of the disk: the pure decision a wall backend renders (`wall-backend.ts`). Three laws are proved, the rest
 * held by rows (`contracts/wall.contract.ts`).
 */
import type { Grant, WallGiven, WallOf } from '../../contracts/wall.contract.ts';
import { holds } from './wall-holds.ts';

/** The first denied folder the path `p` holds, if any. */
const heldDenied = (g: WallGiven, p: string) => g.denied.find((d) => holds(p, d));

/** How `p` is given back: a mount at its mode, from where it says this machine has it, the session's folder and the writes to write, a read to read. */
const grantOf = (g: WallGiven, p: string) => {
  const mount = g.mounts.find((m) => m.path === p);
  if (mount !== undefined) {
    const mode = mount.readOnly ? 'read' : 'write';
    return (mount.from === undefined ? { path: p, mode } : { path: p, mode, from: mount.from }) satisfies Grant;
  }
  return { path: p, mode: p === g.cwd || g.writes.includes(p) ? 'write' : 'read' } satisfies Grant;
};

/**
 * The wall of one session, or its refusal where a folder it was handed, or one a mount is found at, holds a denied one. Each path is given back once, laid in
 * lexicographic order, where a folder comes before whatever lies inside it, and a mount's mode decides over the session's folder, a
 * write and a read.
 * @param g What the session was given: its folder, mounts, writes, reads and the folders to keep from it.
 */
export const wallOf: WallOf = (g) => {
  const handed: readonly string[] = [g.cwd, ...g.mounts.map((m) => m.path), ...g.writes];
  const sources = g.mounts.flatMap((m) => (m.from === undefined ? [] : [m.from]));
  const bad = [...handed, ...sources].find((p) => heldDenied(g, p) !== undefined);
  if (bad !== undefined) return { kind: 'refused', path: bad, holds: heldDenied(g, bad) ?? '' };
  const wanted: readonly string[] = [...handed, ...g.reads.filter((r) => heldDenied(g, r) === undefined)];
  const once = wanted.flatMap((p, i) => (wanted.findIndex((q) => q === p) === i ? [p] : []));
  const ordered = [...once].sort();
  return { kind: 'walled', grants: ordered.map((p) => grantOf(g, p)) };
};
