/**
 * A factory's volumes as objects (`Volume`, `VolumeList`, from `objects`), in the factory's namespace, each by the name its file keeps
 * or, for an entry written before names were, the one `factoryVolumesNamed` reads it as: its spec the path and its mark; its status
 * whether the folder is there and, where a mount of it would be refused now, why (`volumeRefusal`, the words `nemia apply -f
 * volume.yaml -n <factory>`
 * refuses in), and the runs in play whose record mounts the path (`mountingRuns`, judged through the informer): a run ended is not
 * among them. The default factory mounts none.
 */
import path from 'node:path';
import { Effect } from 'effect';
import { API_VERSION, type Volume, type VolumeList } from 'objects';
import type { FactoryListing } from '../factory.ts';
import { RUN_PHASE_IN_PLAY } from '../../phase/phase.ts';
import { isDirectory as onDisk } from '../../record/record.store.ts';
import { NotFound, type Invalid } from '../../refusal/refusal.ts';
import type { Engine } from '../../runtime-client.ts';
import { mountingRuns, type MountingRun, type SummaryHow } from '../../summary/summary.verb.ts';
import { factoryVolumesNamed, volumeRefusal } from '../volume/volume.ts';
import { factoryFiled } from './factory.verb.ts';
import { atRevisions, objectsListed, type AtRevisions, type ObjectQuery } from '../../object/listed.verb.ts';

/** What a Volume's status is read against: the store's root, whether a path is a folder, and the runs whose records mount a volume. */
export type VolumeWorld = {
  readonly home: string;
  readonly isDirectory: (at: string) => boolean;
  readonly runs: readonly MountingRun[];
  readonly at: AtRevisions;
};

/**
 * The volumes of the factory `listing` as objects, filed at `filedAt`, read against `world`.
 * @param listing The factory's listing, read without error, whose volumes are named.
 * @param filedAt When the factory was filed, each volume's creation timestamp.
 * @param world What each volume's status is read against: the store's root, whether a path is a folder, the runs that mount one,
 *   and the revisions its objects are stamped at.
 */
export const volumesOf = (listing: Exclude<FactoryListing, { error: string }>, filedAt: string, world: VolumeWorld) =>
  factoryVolumesNamed(listing).map((v) => {
    const spec = {
      path: v.path,
      readOnly: v.readOnly,
      ...(v.claudeMd === undefined ? {} : { claudeMd: v.claudeMd }),
      ...(v.skills === undefined ? {} : { skills: v.skills }),
      ...(v.dependencySkills === undefined ? {} : { dependencySkills: [...v.dependencySkills] }),
    };
    const refused = volumeRefusal(listing, v, world.home, world.isDirectory);
    const status: Volume['status'] = {
      present: world.isDirectory(path.resolve(v.path)),
      ...(refused === undefined ? {} : { refused }),
      runs: world.runs
        .filter((r) => RUN_PHASE_IN_PLAY[r.phase] && r.volumes.some((m) => path.resolve(m.path) === path.resolve(v.path)))
        .map((r) => r.id)
        .sort(),
    };
    return {
      apiVersion: API_VERSION,
      kind: 'Volume',
      metadata: {
        name: v.name,
        namespace: listing.name,
        creationTimestamp: filedAt,
        resourceVersion: world.at.stamp(listing.name, v.name),
      },
      spec,
      status,
    };
  }) satisfies Volume[] as Volume[];

/** The volumes of the factory `namespace`, read now; none for the default factory; `NotFound` where no factory has the name. */
const volumesNow = Effect.fn('volumesNow')(function* (
  e: Engine,
  how: SummaryHow,
  namespace: string,
  isDirectory: (at: string) => boolean,
  at: AtRevisions,
) {
  const { factory, listing } = yield* factoryFiled(how.home, namespace);
  if (listing === undefined || 'error' in listing) return [];
  const runs = yield* mountingRuns(e, how);
  return volumesOf(listing, factory.metadata.creationTimestamp, { home: how.home, isDirectory, runs, at });
});

/** A page of the volumes of the factory `namespace` (`VolumeList`), read now. */
export const volumeList = Effect.fn('volumeList')(function* (
  e: Engine,
  how: SummaryHow,
  namespace: string,
  query: ObjectQuery,
  isDirectory: (at: string) => boolean = onDisk,
) {
  const at = yield* atRevisions('Volume', how.home);
  const listed: VolumeList = yield* objectsListed(
    'Volume',
    yield* volumesNow(e, how, namespace, isDirectory, at),
    query,
    'volume',
    at.head,
  );
  return listed;
});

/** The volume `name` of the factory `namespace` as an object; `NotFound` where it mounts none of that name. */
export const volumeObject = Effect.fn('volumeObject')(function* (
  e: Engine,
  how: SummaryHow,
  namespace: string,
  name: string,
  isDirectory: (at: string) => boolean = onDisk,
) {
  const found = (yield* volumesNow(e, how, namespace, isDirectory, yield* atRevisions('Volume', how.home))).find(
    (v) => v.metadata.name === name,
  );
  if (found === undefined)
    return yield* Effect.fail<NotFound | Invalid>(
      new NotFound({
        message: `the factory ${namespace} mounts no volume ${name}: list them with nemia get volumes -n ${namespace}, or mount one with nemia apply -f volume.yaml -n ${namespace} (spec.path, spec.readOnly)`,
        details: { kind: 'Volume', name },
      }),
    );
  return found;
});
