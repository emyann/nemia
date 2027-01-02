/**
 * The volumes group's handlers (`objects`' `Api`): a factory's volumes as objects, in its namespace — a page of them (`volumeList`), one
 * (`volumeObject`) — each with the runs in play that mount it, judged off the app's informer; and one written (`nemia apply`: mounted
 * where the factory has none by the name, its mark and switches set where it has one) and taken off (`nemia delete`), each answered with
 * the file written (`written`). A folder is named by its whole path, or a git URL the machine clones; the name written is the one the
 * add stores it under, or the write is refused before anything is cloned or written; `?dryRun=All` runs every check and answers the Volume
 * the write would leave, with nothing cloned, written or trusted. The reads of the repository a volume is are `repository.ts`'s.
 */
import { Effect } from 'effect';
import {
  Invalid,
  FACTORY_VOLUME_ADD,
  FACTORY_VOLUME_RM,
  withRequestCaller,
  FACTORY_VOLUME_SET,
  informerMemo,
  verifiesRest,
  volumeList,
  volumeObject,
  volumeTable,
} from 'agent-orchestrator';
import { listOrTable } from '../../objects/table.ts';
import path from 'node:path';
import { Api, type VolumeSpec } from 'objects';
import type { Served } from '../../layer.ts';
import { factoryNamed, previewedIf, queryOf } from './parts.ts';
import { repositoryCommits, repositoryContent, repositoryFiles, repositoryLines, repositoryMatches } from './repository.ts';
import { answered } from '../../objects/refused.ts';
import { readsBounded } from '../../objects/answer-bound.ts';

/** How a read of the volumes judges a run that mounts one: off the app's informer. */
const howOf = (s: Served) => ({
  home: s.home,
  memo: s.informer ?? informerMemo(),
  verify: verifiesRest(s.env),
});

/** What a write of a volume the factory does not hold takes: the route, the volume's name and spec, noTrust, and the dry run. */
type Mount = { route: string; namespace: string; name: string; spec: VolumeSpec; noTrust: boolean; dryRun: DryRun | undefined };

/** The request's `dryRun` query, where it gives one. */
type DryRun = Parameters<typeof previewedIf>[0];

/**
 * A volume the factory does not hold, mounted: refused where its path is no whole path or URL, or where its name is not the one it
 * would be stored under, before anything is cloned or written; else added, and answered as the Volume read after, with the file written.
 * Under a dry run nothing is cloned, written or trusted, and the Volume is the one the write would leave.
 * @param s The request's scope.
 * @param mount The route written, the volume's name and spec, whether it is left untrusted, and the dry run.
 */
function mounted(s: Served, { route, namespace, name, spec, noTrust, dryRun }: Mount) {
  if (!path.isAbsolute(spec.path) && !/^[a-z][a-z0-9+.-]*:\/\/|^git@/i.test(spec.path))
    throw new Invalid({
      details: { kind: 'Volume', name, causes: [{ reason: 'FieldValueInvalid', field: 'payload.spec.path' }] },
      message: `${route}: spec.path names a folder of the machine the api runs on by its whole path, or a git URL, and ${spec.path} is neither: give it from /, or as a URL.`,
    });
  return s.inRequest(
    previewedIf(
      dryRun,
      Effect.gen(function* () {
        const added = yield* withRequestCaller(s.caller)(
          FACTORY_VOLUME_ADD.handler({
            factory: namespace,
            volume: `${spec.path}:${spec.readOnly ? 'ro' : 'rw'}`,
            name,
            noTrust,
            dryRun,
            claudeMd: spec.claudeMd,
            skills: spec.skills,
            dependencySkills: spec.dependencySkills,
          }),
        );
        const stored = added.volume.name ?? name;
        return { ...(yield* volumeObject(s.e, howOf(s), namespace, stored)), written: { file: added.file } };
      }),
    ),
  );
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
    .handle('files', ({ params, query }) => repositoryFiles({ ...params, ...query }))
    .handle('lines', ({ params, query }) => repositoryLines({ ...params, ...query }))
    .handle('content', ({ params, query }) => repositoryContent({ ...params, ...query }))
    .handle('search', ({ params, query }) => repositoryMatches({ ...params, ...query }))
    .handle('commits', ({ params, query }) => repositoryCommits({ ...params, ...query }))
    .handle('put', ({ params: { namespace, name }, query, payload: { spec } }) =>
      answered(async (s) => {
        const route = `PUT /api/namespaces/${namespace}/volumes/${name}`;
        factoryNamed(route, namespace, 'params.namespace');
        const held = await s.inRequest(volumeObject(s.e, howOf(s), namespace, name)).then(
          (one) => one,
          () => undefined,
        );
        if (held === undefined)
          return mounted(s, { route, namespace, name, spec, noTrust: query.noTrust === 'true', dryRun: query.dryRun });
        if (spec.path !== held.spec.path && spec.path !== held.spec.origin)
          throw new Invalid({
            details: { kind: 'Volume', name, causes: [{ reason: 'FieldValueInvalid', field: 'payload.spec.path' }] },
            message: `${route}: a volume's path is never changed, and ${name} mounts ${held.spec.path}: take it off with nemia delete volumes/${name} -n ${namespace}, then nemia apply the volume with its new path.`,
          });
        const switches = {
          claudeMd: spec.claudeMd,
          skills: spec.skills,
          dependencySkills: spec.dependencySkills,
        };
        const switched =
          (spec.claudeMd !== undefined && spec.claudeMd !== held.spec.claudeMd) ||
          (spec.skills !== undefined && spec.skills !== held.spec.skills) ||
          (spec.dependencySkills !== undefined && spec.dependencySkills.join('\n') !== (held.spec.dependencySkills ?? []).join('\n'));
        return s.inRequest(
          previewedIf(
            query.dryRun,
            Effect.gen(function* () {
              let file = '';
              if (spec.readOnly !== held.spec.readOnly)
                file = (yield* withRequestCaller(s.caller)(
                  FACTORY_VOLUME_ADD.handler({
                    factory: namespace,
                    volume: `${held.spec.path}:${spec.readOnly ? 'ro' : 'rw'}`,
                    name,
                    noTrust: query.noTrust === 'true',
                    dryRun: query.dryRun,
                    ...switches,
                  }),
                )).file;
              else if (switched) file = (yield* FACTORY_VOLUME_SET.handler({ factory: namespace, volume: name, ...switches })).file;
              return { ...(yield* volumeObject(s.e, howOf(s), namespace, name)), written: { file } };
            }),
          ),
        );
      }),
    )
    .handle('delete', ({ params: { namespace, name } }) =>
      answered(async (s) => {
        factoryNamed(`DELETE /api/namespaces/${namespace}/volumes/${name}`, namespace, 'params.namespace');
        const before = await s.inRequest(volumeObject(s.e, howOf(s), namespace, name));
        const { file } = await s.inRequest(
          withRequestCaller(s.caller)(FACTORY_VOLUME_RM.handler({ factory: namespace, path: before.spec.path })),
        );
        return { ...before, written: { file } };
      }),
    ),
);
