/**
 * The factories group's handlers (`objects`' `Api`): the factories as objects, cluster-scoped — a page of them (`factoryList`), the
 * default first, on no repository, and one (`factoryObject`) — and a factory's sub-resources over the package's entries the
 * command line runs, each entry called by its `input` through `inRequest`: its rules and its instruction (`nemia factory words`),
 * read, and written or cleared one part at a time; its command
 * lines (`factoryCommandsOf`), built off the command table; the lines of its definitions that match (`definitionsSearched`); its cost
 * line per workflow, set and taken back (`nemia factory cost-line`), its revisions policy (`nemia edit factories/<factory>`), a workflow
 * attached and detached (`nemia edit factories/<factory>`, `detach`) and a harness setting set and taken off (`nemia edit
 * factories/<factory>`), each answered with the factory as it then reads and what the write did (`written`: the file, and what it
 * replaced); its places trusted again where the store runs (`nemia factory trust`), answered with what was asked of each; and the factory
 * removed (`nemia delete factories/<name>`), answered with what was removed.
 *
 * And the writes that name a template or a folder, each answered with what its entry answers: a factory filed (`nemia factory add`), a
 * volume mounted and taken off (`nemia apply -f volume.yaml -n <factory>`, `rm`), a factory made from a template (`nemia
 * factory add --template`), a hand-made one
 * taken over (`nemia factory adopt`), an upgrade filed (`nemia factory upgrade`), either previewed (`--dry-run`, `?dryRun=All`) and a
 * conflict's choice, sent as its text (`nemia factory resolve`); and a factory exported whole and filed from another store's export, the
 * two halves of `nemia factory move`, with the one-use link by which a client with no token reads that export (`exportLinked`), claimed by
 * the caller gate (caller/caller.ts) as the read it is sent with arrives; and a factory's home read whole for a client to render
 * (`factoryHomeOf`, `nemia factory home`). A repository's or a volume's path names a folder of this machine by its whole path, and a
 * repository may be a git URL instead, which this machine clones under its store with its own git credentials (`cloneTarget`, then the
 * verb's clone, refused on the spot with the setup to do); a template sent packed is kept under the store while a factory is made from it
 * (`withTemplateTaken`), and a preview's or a refused request's is removed as the request ends.
 */
import path from 'node:path';
import { Effect } from 'effect';
import { HttpEffect, type HttpServerRequest, HttpServerResponse } from 'effect/http';
import {
  accessSet,
  actorOf,
  cloneTarget,
  definitionsSearched,
  factoryTable,
  factoryCommandsAll,
  factoryCommandsOf,
  factoryHomeOf,
  factoryList,
  factoryObject,
  factorySettings,
  FACTORY_PUT,
  factoryDeleted,
  factoryDeletion,
  FACTORY_TRUST,
  FACTORY_WORDS,
  FACTORY_ADD,
  FACTORY_ADOPT,
  FACTORY_RESOLVE,
  FACTORY_UPGRADE,
  factoryExported,
  factoryExportLinked,
  factoryExportSent,
  factoryImported,
  factoryRetention,
  factoryStorage,
  Invalid as Refused,
  retentionSet,
  withResolutionProposerAs,
  withRequestCaller,
  withTemplateTaken,
  withTemplatesTaken,
} from 'agent-orchestrator';
import {
  Api,
  type ProductsFate,
  DRY_RUN_ALL,
  type FactoryRetentionSet,
  type Factory,
  type FACTORY_INCLUDES,
  type FactoryAdoptWrite,
  type FactoryCreate,
  type FactoryExport,
  type FactoryExportLinkRequest,
  type FactoryImportWrite,
  type MoveCards,
  type FactoryUpgradePlan,
  type FactoryWordsWrite,
  type FactoryResolveWrite,
  type FactoryUpgradeWrite,
  type TemplateGiven,
} from 'objects';
import type { Served } from '../layer.ts';
import { factoryNamed, previewedIf, queryOf } from './parts/index.ts';
import { permissionsRead } from './permissions.ts';
import { answered, answeredWrite } from '../objects/refused.ts';
import { wantsTable } from '../objects/table.ts';
import { jsonLengthPast, readsBounded } from '../objects/answer-bound.ts';
import { reachedAt } from '../address/address.ts';

/**
 * A body's part as the flag `nemia factory words` says it by: the words, or null a clear; where the instruction is kept, a path, the
 * store or null.
 */
const flagsOf = ({ rules, instruction, place }: FactoryWordsWrite) => ({
  ...(typeof rules === 'string' ? { rules } : {}),
  ...(rules === null ? { clearRules: true } : {}),
  ...(typeof instruction === 'string' ? { instruction } : {}),
  ...(instruction === null ? { clearInstruction: true } : {}),
  ...(place === null ? { clearPlace: true } : {}),
  ...(place !== null && place !== undefined ? ('path' in place ? { path: place.path } : { store: true }) : {}),
});

/** The words of the factory `name`, read, or one part written (`write`, the body of a put) or cleared, as `nemia factory words` does it. */
const words = (method: string, name: string, write?: FactoryWordsWrite) =>
  answered(async (s: Served) => {
    factoryNamed(`${method} /api/factories/${name}/words`, name, 'params.name');
    return s.inRequest(
      withRequestCaller(s.caller)(
        FACTORY_WORDS.handler({ factory: name, ...(write === undefined ? {} : { ...flagsOf(write), put: true }) }),
      ),
    );
  });

/**
 * Each of `values` that `isPath` reads as a path, as a folder of this machine, by its whole path: a relative one is refused `Invalid`,
 * `route` and `key` named, since no folder the caller's command ran from is this machine's. `orElse`, where given, is the other fix a
 * refusal names.
 */
const wholePaths = (
  route: string,
  key: string,
  values: readonly string[] | undefined,
  isPath: (given: string) => boolean = () => true,
  orElse = '',
) => {
  const relative = (values ?? []).filter((given) => isPath(given) && !path.isAbsolute(given));
  if (relative.length)
    throw new Refused({
      details: { causes: [{ reason: 'FieldValueInvalid', field: `payload.${key}` }] },
      message: `${route}: ${key} names a folder of the machine the api runs on by its whole path, and ${relative.join(', ')} is not one: give it from /${orElse}.`,
    });
};

/** Whether a volume given names a folder, as the verb reads it (`cloneTarget`): a URL or a refused one is the verb's to judge. */
const repoPath = (given: string) => cloneTarget(given).kind === 'path';

/** The other fix a refusal of a volume's relative path names. */
const OR_URL = ', or give it by its git URL for this machine to clone';

/** A volume as typed, `<path|url>:ro|:rw`, without its mark: what the whole-path rule reads. */
const unmarked = (volume: string) => (volume.lastIndexOf(':') < 0 ? volume : volume.slice(0, volume.lastIndexOf(':')));

/** `volumes` held to the whole-path rule where they name a path, `route` named in a refusal; a mark is the verb's to judge. */
const wholeVolumes = (route: string, volumes: readonly string[] | undefined) =>
  wholePaths(route, 'volumes', volumes?.map(unmarked), repoPath, OR_URL);

/** The `dryRun` query of an upgrade or a takeover: the one word that previews it. */
type DryRun = typeof DRY_RUN_ALL;

/**
 * The program `run` makes of a template's source, given the template sent (`withTemplateTaken`, the archive kept as `keep` says), or
 * of none where none was sent, for the verb to refuse in its own words.
 */
const withTemplate = <A, E, R>(
  given: TemplateGiven | undefined,
  keep: 'never' | 'made',
  run: (source: string | undefined) => Effect.Effect<A, E, R>,
) => (given === undefined ? run(undefined) : withTemplateTaken(given, keep, run));

/** An upgrade's preview as the Api answers it: its merge without its files' builds, a version no status names left out. */
const planOf = (planned: Extract<Effect.Success<ReturnType<typeof FACTORY_UPGRADE.handler>>, { kind: 'upgrade' }>) => {
  const { name, from, to, merge, next, switched, addOns, first, suggests, relies, installs, breaks, personOnly, unwalled } = planned;
  return {
    kind: 'upgrade',
    name,
    ...(from === undefined ? {} : { from }),
    to,
    merge: { base: merge.base, merged: merge.merged, conflicts: merge.conflicts },
    next: { line: next.line, digest: next.digest, dropped: next.dropped, ...(next.removed === undefined ? {} : { removed: next.removed }) },
    ...(switched === undefined ? {} : { switched }),
    ...(addOns === undefined ? {} : { addOns }),
    ...(first === undefined ? {} : { first }),
    ...(suggests === undefined ? {} : { suggests }),
    ...(relies === undefined ? {} : { relies }),
    ...(installs === undefined ? {} : { installs }),
    ...(personOnly === undefined ? {} : { personOnly }),
    ...(unwalled === undefined ? {} : { unwalled }),
    ...(breaks === undefined ? {} : { breaks }),
  } satisfies FactoryUpgradePlan;
};

/**
 * `nemia factory add`: the factory `name` filed with `volumes`, none or several, each by its whole path or a git URL this machine clones,
 * and its mark; made from the template sent, kept under the store once it is filed, where one is; its writable ones trusted unless
 * `noTrust`.
 */
const created = ({ name, volumes, template, sets, noTrust, plan }: FactoryCreate, dryRun: DryRun | undefined) =>
  answeredWrite(async (s: Served) => {
    factoryNamed('POST /api/factories', name, 'payload.name');
    wholeVolumes('POST /api/factories', volumes);
    return s.inRequest(
      withRequestCaller(s.caller)(
        withTemplate(template, dryRun === undefined ? 'made' : 'never', (source) =>
          FACTORY_ADD.handler({ name, volumes, template: source, sets, noTrust, plan, dryRun }),
        ),
      ),
    );
  });

/** The factory `name`, with its settings and what reads each, or what its runs hold on the disk, in its status where `include` asks it. */
const factoryRead = (s: Served, name: string, include: (typeof FACTORY_INCLUDES)[number] | undefined) =>
  Effect.gen(function* () {
    const factory: Factory = yield* factoryObject(s.home, name);
    if (include === undefined) return factory;
    if (include === 'storage') {
      const storage = { ...(yield* factoryStorage(name)), retention: yield* factoryRetention(name) };
      const held: Factory = { ...factory, status: { ...factory.status, storage } };
      return held;
    }
    const settings = yield* factorySettings(s.caller, name, { home: s.home });
    const read: Factory = { ...factory, status: { ...factory.status, settings } };
    return read;
  });

/**
 * A factory's export (`nemia factory move`'s read of the source): the factory `name` whole, its cards following unless `stay`, kept by no
 * cache on its way, since it holds the factory's folder and a link may have asked it.
 */
const exported = (name: string, cards: MoveCards | undefined) =>
  answered((s: Served) => {
    factoryNamed(`GET /api/factories/${name}/export`, name, 'params.name');
    return s.inRequest(factoryExported(name, cards === undefined ? {} : { cards }));
  }).pipe(
    Effect.tap(() =>
      HttpEffect.appendPreResponseHandler((_request, response) =>
        Effect.succeed(HttpServerResponse.setHeader(response, 'cache-control', 'no-store')),
      ),
    ),
  );

/** Refuses the export `sent` of `name` where its read would be past the app's bound (`most`), so a link to it is never made. */
const withinBound = (name: string, sent: FactoryExport, most: number) => {
  if (jsonLengthPast(sent, most) <= most) return;
  throw new Refused({
    message: `The export of ${name} is longer than the api answers (${most} characters of JSON), so no link was made: ask again with cards as stay to leave its cards here, or take the large files out of its folder first.`,
    details: { kind: 'Factory', name },
  });
};

/**
 * A one-use link that reads the export of `name` as the request's caller (`factoryExportLinked`), its url under the base given, else the
 * address the request itself reached the api by (`reachedAt`). What the read would refuse is refused here: a factory no move takes, and an
 * export past the app's bound.
 */
const exportLinked = (name: string, { cards, base }: FactoryExportLinkRequest, request: HttpServerRequest.HttpServerRequest) =>
  answeredWrite((s: Served) => {
    factoryNamed(`POST /api/factories/${name}/export/link`, name, 'params.name');
    const reached = reachedAt(request.headers['x-forwarded-proto'], request.headers['x-forwarded-host'], request.originalUrl);
    return s.inRequest(
      factoryExportLinked({ factory: name, cards, base: base ?? reached, by: s.caller }, (sent) => withinBound(name, sent, s.answerMost)),
    );
  });

/** A factory's home (`nemia factory home`'s read): every file of the home of `name`'s tree, and their digest, for a client to render. */
const homeRead = (name: string) =>
  answered((s: Served) => {
    factoryNamed(`GET /api/factories/${name}/home`, name, 'params.name');
    return s.inRequest(factoryHomeOf(name));
  });

/**
 * A factory's import (`nemia factory move`'s write on the target): the export the File `file` holds filed here as `name`, its template kept
 * under the store once it is filed, each volume given by its whole path or a git URL this machine clones.
 */
const imported = (name: string, { file, ...write }: FactoryImportWrite) =>
  answeredWrite(async (s: Served) => {
    const route = `POST /api/factories/${name}/import`;
    factoryNamed(route, name, 'params.name');
    wholePaths(route, 'volumes', Object.values(write.volumes ?? {}), repoPath, OR_URL);
    return s.inRequest(
      Effect.flatMap(factoryExportSent(file), (sent) =>
        withTemplate(sent.template, 'made', (source) => factoryImported(name, { ...write, export: sent }, source)),
      ),
    );
  });

/**
 * `nemia factory adopt`: the hand-made `factory` taken over by the template sent, by the plan its preview printed; under `dryRun`, its
 * takeover previewed, nothing written and nothing sent kept.
 */
const adopted = (factory: string, { template, sets, plan }: FactoryAdoptWrite, dryRun: DryRun | undefined) =>
  answeredWrite(async (s: Served) => {
    factoryNamed(`POST /api/factories/${factory}/adopt`, factory, 'params.factory');
    return s.inRequest(
      withRequestCaller(s.caller)(
        withTemplate(template, dryRun === undefined ? 'made' : 'never', (source) =>
          FACTORY_ADOPT.handler({ factory, template: source, sets, plan, dryRun }),
        ),
      ),
    );
  });

/**
 * `nemia factory upgrade`: `factory`'s upgrade filed, from the template sent where one was; under `dryRun`, the upgrade previewed, nothing
 * written and nothing sent kept.
 */
const upgraded = (
  factory: string,
  { to, template, addOns = [], detach, renames, accept, decline, sets, plan, downgrade }: FactoryUpgradeWrite,
  dryRun: DryRun | undefined,
) =>
  answeredWrite(async (s: Served) => {
    factoryNamed(`POST /api/factories/${factory}/upgrade`, factory, 'params.factory');
    const keep = dryRun === undefined ? 'made' : 'never';
    const answer = await s.inRequest(
      withRequestCaller(s.caller)(
        withTemplate(template, keep, (source) =>
          withTemplatesTaken(addOns, keep, (sources) =>
            FACTORY_UPGRADE.handler({
              factory,
              to,
              template: source,
              addOns: sources,
              detach,
              renames: renames?.map(({ block, name }) => `${block}=${name}`),
              accept,
              decline,
              sets,
              plan,
              downgrade,
              dryRun,
            }),
          ),
        ),
      ),
    );
    if ('kind' in answer) return planOf(answer);
    const { from, ...filed } = answer;
    return { ...filed, ...(from === undefined ? {} : { from }) };
  });

/** `nemia factory resolve`: the choice for one conflict of `factory`'s upgrade, an owner's resolution proposed by the request's caller. */
const resolved = (factory: string, { conflict, ours, theirs, both, text }: FactoryResolveWrite) =>
  answeredWrite(async (s: Served) => {
    factoryNamed(`POST /api/factories/${factory}/resolve`, factory, 'params.factory');
    const proposing = withResolutionProposerAs(s.caller, { home: s.home });
    return s.inRequest(proposing(FACTORY_RESOLVE.handler({ factory, conflict, ours, theirs, both, text })));
  });

/** `nemia delete factories`: `name`'s delete asked by the request's caller, and how it stands; the daemon goes on with it. */
const deletionAsked = (name: string, { products, cancelRuns }: { readonly products?: ProductsFate; readonly cancelRuns?: string }) =>
  answeredWrite(async (s: Served) => {
    factoryNamed(`DELETE /api/factories/${name}`, name, 'params.name');
    const by = actorOf(s.caller);
    return s.inRequest(
      factoryDeleted(name, {
        cancelRuns: cancelRuns === 'true',
        ...(products === undefined ? {} : { products }),
        ...(by === undefined ? {} : { by }),
      }),
    );
  });

/** How the delete of `name` stands, one under way or the last one of the name. */
const deletionRead = (name: string) =>
  answered((s: Served) => {
    factoryNamed(`GET /api/factories/${name}/deletion`, name, 'params.name');
    return s.inRequest(factoryDeletion(name));
  });

/** The days of the factory `name` set, or previewed under a dry run. */
const retentionPut = (name: string, set: FactoryRetentionSet, dryRun: boolean) =>
  answeredWrite((s: Served) => s.inRequest(retentionSet(name, set, dryRun)));

export const factoriesHandlers = readsBounded(Api, 'factories', (handlers) =>
  handlers
    .handle('listAll', ({ query }) =>
      Effect.flatMap(wantsTable, (table) =>
        answered(async (s) => {
          const list = await s.inRequest(factoryList(s.home, queryOf(query)));
          return table ? factoryTable(list) : list;
        }),
      ),
    )
    .handle('get', ({ params: { name }, query: { include } }) =>
      answered((s) => {
        factoryNamed(`GET /api/factories/${name}`, name, 'params.name');
        return s.inRequest(factoryRead(s, name, include));
      }),
    )
    .handle('put', ({ params: { name }, payload, query }) =>
      answeredWrite(async (s: Served) => {
        factoryNamed(`PUT /api/factories/${name}`, name, 'params.name');
        return s.inRequest(
          previewedIf(
            query.dryRun,
            Effect.gen(function* () {
              const { file, was } = yield* withRequestCaller(s.caller)(
                FACTORY_PUT.handler({
                  factory: name,
                  spec: payload.spec,
                  resourceVersion: payload.metadata.resourceVersion,
                }),
              );
              return { ...(yield* factoryObject(s.home, name)), written: { file, was } };
            }),
          ),
        );
      }),
    )
    .handle('setAccess', ({ params: { name }, payload, query }) =>
      answeredWrite((s: Served) => s.inRequest(accessSet(name, payload.mode, query.dryRun !== undefined))),
    )
    .handle('setRetention', ({ params: { name }, payload, query }) => retentionPut(name, payload, query.dryRun !== undefined))
    .handle('words', ({ params: { name } }) => words('GET', name))
    .handle('putWords', ({ params: { name }, payload }) => words('PUT', name, payload))
    .handle('delete', ({ params: { name }, query }) => deletionAsked(name, query))
    .handle('deletion', ({ params: { name } }) => deletionRead(name))
    .handle('trust', ({ params: { name } }) =>
      answeredWrite(async (s: Served) => {
        factoryNamed(`POST /api/factories/${name}/trust`, name, 'params.name');
        return s.inRequest(FACTORY_TRUST.handler({ factory: name }));
      }),
    )
    .handle('commandsAll', () => answered((s) => s.inRequest(factoryCommandsAll(s.home))))
    .handle('commands', ({ params: { name } }) =>
      answered((s) => {
        factoryNamed(`GET /api/factories/${name}/commands`, name, 'params.name');
        return s.inRequest(factoryCommandsOf(s.home, name));
      }),
    )
    .handle('permissions', ({ params: { name } }) =>
      answered((s) => {
        factoryNamed(`GET /api/factories/${name}/permissions`, name, 'params.name');
        return permissionsRead(s, name);
      }),
    )
    .handle('search', ({ params: { name }, query }) =>
      answered((s) => {
        factoryNamed(`GET /api/factories/${name}/search`, name, 'params.name');
        return s.inRequest(definitionsSearched({ home: s.home }, name, query));
      }),
    )
    .handle('create', ({ payload, query }) => created(payload, query.dryRun))
    .handle('export', ({ params: { name }, query }) => exported(name, query.cards))
    .handle('home', ({ params: { name } }) => homeRead(name))
    .handle('exportLink', ({ params: { name }, payload, request }) => exportLinked(name, payload, request))
    .handle('import', ({ params: { name }, payload }) => imported(name, payload))
    .handle('adopt', ({ params: { factory }, payload, query }) => adopted(factory, payload, query.dryRun))
    .handle('upgrade', ({ params: { factory }, payload, query }) => upgraded(factory, payload, query.dryRun))
    .handle('resolve', ({ params: { factory }, payload }) => resolved(factory, payload)),
);
