/**
 * The volumes group's handlers (`objects`' `Api`): a factory's volumes as objects, in its namespace — a page of them (`volumeList`), one
 * (`volumeObject`) — each with the runs in play that mount it, judged off the app's informer; and one written (`nemia apply`: mounted
 * where the factory has none by the name, its mark and switches set where it has one) and taken off (`nemia delete`), each answered with
 * the file written (`written`). A folder is named by its whole path, or a git URL the machine clones; the name written is the one the
 * add stores it under, or the write is taken back and refused.
 */
import {
  Invalid,
  FACTORY_VOLUME_ADD,
  FACTORY_VOLUME_RM,
  FACTORY_VOLUME_SET,
  informerMemo,
  verifiesRest,
  volumeList,
  volumeBase,
  volumeObject,
  volumeTable,
} from 'agent-orchestrator';
import { listOrTable } from '../../objects/table.ts';
import path from 'node:path';
import { Api, type VolumeSpec } from 'objects';
import type { Served } from '../../layer.ts';
import { factoryNamed, queryOf } from './parts.ts';
import { answered } from '../../objects/refused.ts';
import { readsBounded } from '../../objects/answer-bound.ts';

/** How a read of the volumes judges a run that mounts one: off the app's informer. */
const howOf = (s: Served) => ({
  home: s.home,
  memo: s.informer ?? informerMemo(),
  verify: verifiesRest(s.env),
});

/** What a write of a volume the factory does not hold takes: the route, the volume's name and spec, and whether to leave it untrusted. */
type Mount = { route: string; namespace: string; name: string; spec: VolumeSpec; noTrust: boolean };

/**
 * A volume the factory does not hold, mounted: refused where its path is no whole path or URL, or where its name is not the one its
 * folder gives; else added, and answered as the Volume read after, with the file written.
 * @param s The request's scope.
 * @param mount The route written, the volume's name and spec, and whether it is left untrusted.
 */
async function mounted(s: Served, { route, namespace, name, spec, noTrust }: Mount) {
  if (!path.isAbsolute(spec.path) && !/^[a-z][a-z0-9+.-]*:\/\/|^git@/i.test(spec.path))
    throw new Invalid({
      details: { kind: 'Volume', name, causes: [{ reason: 'FieldValueInvalid', field: 'payload.spec.path' }] },
      message: `${route}: spec.path names a folder of the machine the api runs on by its whole path, or a git URL, and ${spec.path} is neither: give it from /, or as a URL.`,
    });
  if (path.isAbsolute(spec.path) && name !== volumeBase(spec.path) && !new RegExp(`^${volumeBase(spec.path)}-\\d+$`).test(name))
    throw new Invalid({
      details: { kind: 'Volume', name, causes: [{ reason: 'FieldValueInvalid', field: 'payload.metadata.name' }] },
      message: `${route}: a volume is named by its folder, and ${spec.path} is ${volumeBase(spec.path)}: set metadata.name to ${volumeBase(spec.path)} in the file, and nemia apply it again.`,
    });
  const added = await s.inRequest(
    FACTORY_VOLUME_ADD.handler({
      factory: namespace,
      volume: `${spec.path}:${spec.readOnly ? 'ro' : 'rw'}`,
      noTrust,
      claudeMd: spec.claudeMd,
      skills: spec.skills,
      dependencySkills: spec.dependencySkills,
    }),
  );
  const stored = added.volume.name ?? name;
  if (stored !== name) {
    await s.inRequest(FACTORY_VOLUME_RM.handler({ factory: namespace, path: added.volume.path }));
    throw new Invalid({
      details: { kind: 'Volume', name, causes: [{ reason: 'FieldValueInvalid', field: 'payload.metadata.name' }] },
      message: `${route}: a volume is named by its folder, and ${spec.path} is stored as ${stored}, not ${name}: set metadata.name to ${stored} in the file, and nemia apply it again.`,
    });
  }
  return { ...(await s.inRequest(volumeObject(s.e, howOf(s), namespace, stored))), written: { file: added.file } };
}

export const volumesHandlers = readsBounded(Api, 'volumes', (handlers) =>
  handlers
    .handle('list', ({ params: { namespace }, query }) =>
      listOrTable(
        answered((s) => {
          factoryNamed(`GET /api/namespaces/${namespace}/volumes`, namespace, 'params.namespace');
          return s.inRequest(volumeList(s.e, howOf(s), namespace, queryOf(query)));
        }),
        volumeTable,
      ),
    )
    .handle('get', ({ params: { namespace, name } }) =>
      answered((s) => {
        factoryNamed(`GET /api/namespaces/${namespace}/volumes/${name}`, namespace, 'params.namespace');
        return s.inRequest(volumeObject(s.e, howOf(s), namespace, name));
      }),
    )
    .handle('put', ({ params: { namespace, name }, query, payload: { spec } }) =>
      answered(async (s) => {
        const route = `PUT /api/namespaces/${namespace}/volumes/${name}`;
        factoryNamed(route, namespace, 'params.namespace');
        const held = await s.inRequest(volumeObject(s.e, howOf(s), namespace, name)).then(
          (one) => one,
          () => undefined,
        );
        if (held === undefined) return mounted(s, { route, namespace, name, spec, noTrust: query.noTrust === 'true' });
        if (spec.path !== held.spec.path && spec.path !== held.spec.origin)
          throw new Invalid({
            details: { kind: 'Volume', name, causes: [{ reason: 'FieldValueInvalid', field: 'payload.spec.path' }] },
            message: `${route}: a volume's path is never changed, and ${name} mounts ${held.spec.path}: take it off with nemia delete volumes/${name} -n ${namespace}, then nemia apply the volume with its new path.`,
          });
        let file = '';
        if (spec.readOnly !== held.spec.readOnly)
          file = (
            await s.inRequest(
              FACTORY_VOLUME_ADD.handler({
                factory: namespace,
                volume: `${held.spec.path}:${spec.readOnly ? 'ro' : 'rw'}`,
                noTrust: query.noTrust === 'true',
              }),
            )
          ).file;
        if (
          (spec.claudeMd !== undefined && spec.claudeMd !== held.spec.claudeMd) ||
          (spec.skills !== undefined && spec.skills !== held.spec.skills) ||
          (spec.dependencySkills !== undefined && spec.dependencySkills.join('\n') !== (held.spec.dependencySkills ?? []).join('\n'))
        )
          file = (
            await s.inRequest(
              FACTORY_VOLUME_SET.handler({
                factory: namespace,
                volume: name,
                claudeMd: spec.claudeMd,
                skills: spec.skills,
                dependencySkills: spec.dependencySkills,
              }),
            )
          ).file;
        return { ...(await s.inRequest(volumeObject(s.e, howOf(s), namespace, name))), written: { file } };
      }),
    )
    .handle('delete', ({ params: { namespace, name } }) =>
      answered(async (s) => {
        factoryNamed(`DELETE /api/namespaces/${namespace}/volumes/${name}`, namespace, 'params.namespace');
        const before = await s.inRequest(volumeObject(s.e, howOf(s), namespace, name));
        const { file } = await s.inRequest(FACTORY_VOLUME_RM.handler({ factory: namespace, path: before.spec.path }));
        return { ...before, written: { file } };
      }),
    ),
);
