/**
 * Which installed releases go: the rule kept by `retention` and proved by `contracts/retention.contract.ts`. Kept: the release
 * the pointer names, every release a running Nemia process or a session in flight runs on, and the two newest (`RELEASES_KEPT`); the
 * rest removed. Nothing is removed while the store has no pointer, nor while a local session in flight recorded no release, since
 * removing a release under a session would crash it. Pure: `release/release.store.ts` reads and removes the folders, and
 * `retention.verb.ts` sweeps.
 */
import type { ReleaseRetention } from '../../contracts/retention.contract.ts';
import type { Installed, Retention } from '../../contracts/retention.contract.ts';
import type { ReleaseStandsOf } from '../../contracts/release-stands.contract.ts';

export type { Installed, Retention } from '../../contracts/retention.contract.ts';

/** How many of the newest releases are kept whatever runs on them. */
const RELEASES_KEPT = 2;

/**
 * The installed releases newest first: by `builtAt` descending, then by tag descending, so two built at once still order.
 * @param installed The installed releases.
 */
export const newestFirst = (installed: readonly Installed[]) =>
  [...installed].sort((a, b) => (a.builtAt === b.builtAt ? (a.tag < b.tag ? 1 : a.tag > b.tag ? -1 : 0) : a.builtAt < b.builtAt ? 1 : -1));

/**
 * The releases to remove of `installed`, given newest first, by what is in use (`Retention`).
 * @param installed The installed releases, newest first.
 * @param inUse What is in use: the pointer's release, the releases processes pin, and the sessions that recorded none.
 */
export const retention: ReleaseRetention = (installed, inUse) => {
  if (inUse.current === null) return { remove: [], held: 'no pointer' };
  if (inUse.unrecorded > 0) return { remove: [], held: 'unrecorded' };
  const current = inUse.current;
  const remove = installed.filter((r, i) => i >= RELEASES_KEPT && r.tag !== current && !inUse.pinned.includes(r.tag)).map((r) => r.tag);
  return { remove, held: null };
};

/**
 * Where an installed release stands for that rule, whatever runs now (`contracts/release-stands.contract.ts`): what `retention` removes
 * with nothing pinned goes as soon as nothing runs on it.
 * @param installed The installed releases, newest first.
 * @param current The release the store's pointer names, null where it names none.
 * @param tag The installed release asked of.
 */
export const releaseStands: ReleaseStandsOf = (installed, current, tag) => {
  if (tag === current) return 'Current';
  const { remove, held } = retention(installed, { current, pinned: [], unrecorded: 0 });
  if (held === 'no pointer') return 'Unpointed';
  return remove.includes(tag) ? 'Older' : 'Newest';
};

/**
 * What a sweep says: each release removed, and why it held, naming what it waits on.
 * @param answer What the retention answered.
 * @param unrecorded How many local sessions in flight recorded no release.
 */
export function retentionLines(answer: Retention, unrecorded: number) {
  if (answer.held === 'no pointer') return [];
  if (answer.held === 'unrecorded')
    return [
      `no release removed: ${unrecorded} local session${unrecorded === 1 ? '' : 's'} in flight recorded no release, so any release may be under ${unrecorded === 1 ? 'it' : 'them'}; ` +
        'removal waits until they end (nemia version counts them as not recorded).',
    ];
  return answer.remove.map(
    (tag) => `removed the release ${tag}: not current, not among the ${RELEASES_KEPT} newest, and nothing runs on it`,
  );
}
