/**
 * The factories as objects (`Factory`, `FactoryList`, from `objects`), cluster-scoped: the default factory first, on no repository,
 * offering every workflow, hiring no one and keeping no file; then each factory of the store as `nemia get
 * factories` lists it (`factoriesListed`), a file that does not read listed all the same, its `status.error` saying why, so it hides no
 * other. A factory's parts read it through `factoryFiled`: its spec and its listing, off one read of the store's factories, no status, and
 * no run. A factory's `metadata.generation` is its file's count of changes to its spec (`generationOf`); its status the controller's
 * status record (`/registry/applied/<name>`: its conditions, each with the time it last moved, the generation that pass observed, the
 * version applied and an upgrade
 * waiting) and its places a harness does not trust, read live; its `resourceVersion` the keyspace revision of its last change
 * (`atRevisions`), the highest among the records it is made of: its own, its status's, and the definition index's record of its rules and
 * its instruction, so an edit of either moves it as a write of its spec does. A proposal reads the revision of its spec's records alone
 * (`specOf`), so a controller's pass, which writes only the status, leaves a Factory proposal recorded in that status fresh. And
 * `factoryCommands`, the lines a person types for one factory, built off the command table as the board read them before. And
 * `factoryHomeOf`, a factory's home read whole for a client to render (`GET /api/factories/<name>/home`): every file of its tree's
 * `home/`, read and refused as a run's start reads it (`homeFilesOf`), and the digest a run keeps them in the store under
 * (`Run.frozenHome`).
 *
 * Every kind of a factory's parts is listed the one way (`objectsListed`, `src/object/listed.verb.ts`).
 */
import { Effect } from 'effect';
import {
  API_VERSION,
  COMMAND_WORDS,
  type AllFactoryCommands,
  DEFAULT_NAMESPACE,
  type Factory as FactoryObject,
  type FactoryHome,
  type FactoryList,
  type FactoryStatus,
  type ObjectMeta,
} from 'objects';
import { declaredAt, startingAt } from '../applied/declared.verb.ts';
import type { StartingAddOn, TemplateSetting } from '../../template/index.ts';
import { commandLine } from '../../command/command.ts';
import { generationOf } from '../door/index.ts';
import type { FactoryListing, TemplateAt } from '../factory.ts';
import { doorAt, FactoryDoor } from '../door/factories.store.ts';
import { fromThrow as tried } from '../../door/door.store.ts';
import { homeAt, homeFilesOf } from '../../frozen/frozen.store.ts';
import { workflowFilesDigest } from '../../frozen/files.store.ts';
import { FactoryName, isDefaultFactory } from '../factory.model.ts';
import { untrustedPlaces } from '../../trust/untrusted.verb.ts';
import type { Untrusted } from '../../trust/trust.ts';
import { NotFound } from '../../refusal/refusal.ts';
import { factoryVolumesNamed } from '../volume/volume.ts';
import { atRevisions, bornAt, objectsListed, type AtRevisions, type ObjectQuery } from '../../object/listed.verb.ts';

/** Two texts in the order `<` compares them. */
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * What a factory's object is made of: the store's factories, the places not trusted of those whose status is built, and when the delete of
 * each one being deleted was asked, by its name.
 */
export type FactoryListed = {
  readonly factories: readonly FactoryListing[];
  readonly untrusted: readonly Untrusted[];
  readonly deleting: ReadonlyMap<string, string>;
};

/** A factory as its parts read it: its name and when it was filed, and its spec, with no status. */
export type FiledFactory = {
  readonly metadata: Omit<ObjectMeta, 'resourceVersion'>;
  readonly spec: FactoryObject['spec'];
};

/** A factory as `factoryFiled` answers it: as its parts read it, and its listing in the store, none for the default factory. */
type Filed = { readonly factory: FiledFactory; readonly listing: FactoryListing | undefined };

/** The places of `name` among `untrusted`, as the object says them, `never` left out where any trust can be kept. */
const untrustedOf = (untrusted: readonly Untrusted[], name: string) =>
  untrusted
    .filter((u) => u.factory === name)
    .map(({ place, harness, withheld, never }) => ({ place, harness, withheld, ...(never === null ? {} : { never }) }));

/** The settings a factory's file gives a harness, as the object holds them: each harness's settings an object of its keys. */
const harnessSettingsOf = (settings: Readonly<Record<string, unknown>> | undefined) => {
  const held = Object.entries(settings ?? {}).filter(
    (entry): entry is [string, Record<string, unknown>] => typeof entry[1] === 'object' && entry[1] !== null && !Array.isArray(entry[1]),
  );
  return held.length ? { harnessSettings: Object.fromEntries(held.map(([k, v]) => [k, { ...v }])) } : {};
};

/**
 * A factory's object, of its spec and status and when it was filed: its `resourceVersion` the revision it stands at (see the file's head).
 * @param at The revisions of the Factory kind, read before the objects.
 * @param meta Its name, creation time and generation.
 * @param spec Its spec.
 * @param status Its status.
 */
const objectOf = (at: AtRevisions, meta: Omit<ObjectMeta, 'resourceVersion'>, spec: FactoryObject['spec'], status: FactoryStatus) =>
  ({
    apiVersion: API_VERSION,
    kind: 'Factory',
    metadata: { ...meta, resourceVersion: at.stamp(undefined, meta.name) },
    spec,
    status,
  }) satisfies FactoryObject;

/**
 * The factory `name`'s access mode as the spec says it: `refuse` where its record says so, none where it is at record. A record that
 * does not read says `refuse`, as the api judges a call under it (it fails closed).
 */
const ownAccess = (home: string, name: string) =>
  doorAt(home, (door) => door.access.read(FactoryName.read(name))).pipe(
    Effect.map((mode) => (mode === 'refuse' ? { access: mode } : {})),
    Effect.catch(() => Effect.succeed({ access: 'refuse' as const })),
  );

/**
 * The object of one factory `listing` of the store, read at the store `home`: a file that reads as its spec, its status the controller's
 * file and its places not trusted among `listed`'s; one that does not
 * read with no spec but its name's, its error saying why.
 * @param listing The factory's file as the store listed it, or why it does not read.
 * @param listed The store's listing whole, whose places a harness does not trust are read.
 * @param home The store's root.
 * @param at The revisions of the Factory kind.
 */
const factoryObjectOf = Effect.fn('factoryObjectOf')(function* (
  listing: FactoryListing,
  listed: FactoryListed,
  home: string,
  at: AtRevisions,
) {
  const filed = yield* filedOf(listing, home);
  const deletedAt = listed.deleting.get(listing.name);
  const { spec } = filed;
  const metadata = { ...filed.metadata, ...(deletedAt === undefined ? {} : { deletionTimestamp: deletedAt }) };
  if ('error' in listing)
    return objectOf(at, metadata, spec, {
      conditions: [],
      untrusted: [],
      error: `${listing.file} ${listing.error}`,
    }) satisfies FactoryObject;
  const written = yield* doorAt(home, (door) => door.status.read(FactoryName.read(listing.name)));
  const status: FactoryStatus = {
    ...(written?.observedGeneration === undefined ? {} : { observedGeneration: written.observedGeneration }),
    conditions: (written?.conditions ?? listing.status?.conditions ?? []).map((c) => ({ ...c })),
    ...(written?.version == null ? {} : { applied: written.version }),
    ...(written?.upgrade === undefined
      ? {}
      : { upgrade: { ...written.upgrade, conflicts: written.upgrade.conflicts.map((c) => ({ ...c })) } }),
    untrusted: untrustedOf(listed.untrusted, listing.name),
  };
  return objectOf(at, metadata, spec, status) satisfies FactoryObject;
});

/**
 * The factory of one `listing` of the store as its parts read it, at the store `home`: a file that reads as its spec, its own level among
 * it; one that does not with no spec but its name's. No status: neither the controller's file nor a harness's trust is read.
 * @param listing The factory's file as the store listed it, or why it does not read.
 * @param home The store's root.
 */
const filedOf = Effect.fn('filedOf')(function* (listing: FactoryListing, home: string) {
  const meta = { name: listing.name, creationTimestamp: bornAt(listing.file) };
  if ('error' in listing) return { metadata: meta, spec: { workflows: [], hires: {}, volumes: [] } };
  const spec: FactoryObject['spec'] = {
    workflows: [...listing.workflows],
    hires: { ...listing.hires },
    volumes: factoryVolumesNamed(listing).map(({ name, path, readOnly, origin, claudeMd, skills, dependencySkills }) => ({
      name,
      path,
      readOnly,
      ...(origin === undefined ? {} : { origin }),
      ...(claudeMd === undefined ? {} : { claudeMd }),
      ...(skills === undefined ? {} : { skills }),
      ...(dependencySkills === undefined ? {} : { dependencySkills: [...dependencySkills] }),
    })),
    ...harnessSettingsOf(listing.harnessSettings),
    ...(listing.costLines === undefined || Object.keys(listing.costLines).length === 0 ? {} : { costLines: { ...listing.costLines } }),
    ...(listing.workflowRepos === undefined || Object.keys(listing.workflowRepos).length === 0
      ? {}
      : { workflowRepos: { ...listing.workflowRepos } }),
    ...(listing.labelValues === undefined || Object.keys(listing.labelValues).length === 0
      ? {}
      : { labelValues: Object.fromEntries(Object.entries(listing.labelValues).map(([key, values]) => [key, [...values]])) }),
    ...(listing.requiredLabels === undefined || listing.requiredLabels.length === 0 ? {} : { requiredLabels: [...listing.requiredLabels] }),
    ...(listing.radius === undefined
      ? {}
      : {
          radius: {
            agentFacing: [...listing.radius.agentFacing],
            checkAffecting: [...listing.radius.checkAffecting],
            lessons: [...listing.radius.lessons],
          },
        }),
    ...(listing.firstWorkflow === undefined ? {} : { firstWorkflow: listing.firstWorkflow }),
    ...(listing.revisions === undefined ? {} : { revisions: listing.revisions }),
    ...(listing.template === undefined ? {} : { template: { ...listing.template } }),
    ...(listing.settings === undefined ? {} : { settings: { ...listing.settings } }),
    ...(yield* ownAccess(home, listing.name)),
  };
  return { metadata: { ...meta, generation: generationOf(listing) }, spec };
});

/**
 * The default factory's object: with no volume (a volume is a factory's own, given with `nemia apply -f volume.yaml -n
 * <factory>`), offering every
 * workflow (no `workflows`), hiring no one, keeping no file.
 * @param home The store's root, whose time of birth is the default factory's.
 * @param at The revisions of the Factory kind.
 */
const defaultFactoryObject = Effect.fn('defaultFactoryObject')(function* (home: string, at: AtRevisions) {
  return objectOf(
    at,
    { name: DEFAULT_NAMESPACE, creationTimestamp: bornAt(home) },
    { hires: {}, volumes: [], ...(yield* ownAccess(home, DEFAULT_NAMESPACE)) },
    { conditions: [], untrusted: [] },
  ) satisfies FactoryObject;
});

/**
 * Every factory's object: the default, then each of `listed`, read at `home`.
 * @param listed The store's listing of its factories' files.
 * @param home The store's root.
 * @param at The revisions of the Factory kind.
 */
export const factoryObjectsOf = Effect.fn('factoryObjectsOf')(function* (listed: FactoryListed, home: string, at: AtRevisions) {
  const objects: FactoryObject[] = [yield* defaultFactoryObject(home, at)];
  for (const l of listed.factories) objects.push(yield* factoryObjectOf(l, listed, home, at));
  return objects;
});

/**
 * The refusal of a factory no object has the name of: it names the list.
 * @param name The name asked for.
 */
const noFactory = (name: string) =>
  new NotFound({
    message: `no factory ${name}: list them with nemia factory (GET /api/factories), or file one with nemia factory add ${name} --volume <path|url>:rw`,
    details: { kind: 'Factory', name },
  });

/**
 * The store's factories, each factory's file at the store `home` read once, and the places a harness does not trust, read live of the
 * factories `placesOf` keeps — none unless asked, since only a Factory's status says them. No run is read: what a schedule fired is the
 * schedules' own read (`scheduleList`).
 */
const factoriesListed = Effect.fn('factoriesListed')(function* (
  home: string,
  placesOf: (listing: FactoryListing) => boolean = () => false,
) {
  const factories = yield* doorAt(home, (door) => door.factories.listed());
  const underway = yield* doorAt(home, (door) => door.deletions.underway());
  const listed: FactoryListed = {
    factories,
    untrusted: yield* untrustedPlaces(factories.filter(placesOf), home),
    deleting: new Map(underway.map((one) => [one.factory, one.askedAt])),
  };
  return listed;
});

/**
 * The record the Factory door reads under `name` at the store `home` where no listing of the store's has it: the default factory's, or
 * `NotFound` (`noFactory`) for a name no factory has.
 */
const unlisted = (home: string, name: string) =>
  doorAt(home, (door) => door.factories.read(FactoryName.read(name))).pipe(
    Effect.mapError(() => noFactory(name)),
    Effect.flatMap((record) => (isDefaultFactory(record) ? Effect.succeed(record) : Effect.fail(noFactory(name)))),
  );

/**
 * The factory `name` as its parts read it (`filedOf`), read now at the store `home`, with its listing (none for
 * the default factory, which the door answers as its record): `NotFound` where none has the name. One read of the store's factories, and
 * none of git or of a run.
 */
export const factoryFiled = Effect.fn('factoryFiled')(function* (home: string, name: string) {
  const listing = (yield* factoriesListed(home)).factories.find((l) => l.name === name);
  if (listing !== undefined) {
    const filed: Filed = { factory: yield* filedOf(listing, home), listing };
    return filed;
  }
  yield* unlisted(home, name);
  const filed: Filed = { factory: yield* defaultFactoryObject(home, yield* atRevisions('Factory', home)), listing: undefined };
  return filed;
});

/** A page of the factories (`FactoryList`), the default first, read now at the store `home`. */
export const factoryList = Effect.fn('factoryList')(function* (home: string, query: ObjectQuery) {
  const at = yield* atRevisions('Factory', home);
  const objects = yield* factoryObjectsOf(yield* factoriesListed(home, () => true), home, at);
  const listed: FactoryList = yield* objectsListed('Factory', objects, query, 'factory', at.head);
  return listed;
});

/** The factory `name` as an object, read now at the store `home`; `NotFound` where none has the name. */
export const factoryObject = Effect.fn('factoryObject')(function* (home: string, name: string) {
  const at = yield* atRevisions('Factory', home);
  const listed = yield* factoriesListed(home, (l) => l.name === name);
  const listing = listed.factories.find((l) => l.name === name);
  if (listing !== undefined) return yield* factoryObjectOf(listing, listed, home, at);
  yield* unlisted(home, name);
  return yield* defaultFactoryObject(home, at);
});

/** The words of the command named `name`, which `objects` holds. */
const named = (name: string) => {
  const command = COMMAND_WORDS.find((c) => c.name === name);
  if (command === undefined) throw new Error(`No command '${name}' in objects' COMMAND_WORDS: name one it holds.`);
  return { name: command.name, spec: command.spec };
};

/**
 * The lines a person types for the factory `name`: its object edited and written whole, its record removed and filed again, a workflow
 * scheduled or a card trigger written from a file, its places trusted again, a volume mounted; and of the factory's own parts, each
 * schedule taken back, by its workflow, and each volume unmounted, by its name.
 * @param factory The factory's name and its volumes.
 * @param schedules The workflows the factory schedules, each by its folder name.
 */
export const factoryCommands = (
  factory: {
    readonly metadata: { readonly name: string };
    readonly spec: { readonly volumes: readonly { name?: string; path: string }[] };
  },
  schedules: readonly string[],
) => {
  const name = factory.metadata.name;
  return {
    attach: `nemia edit factories/${name}`,
    rm: `nemia delete factories/${name}`,
    add: commandLine(named('factory add'), { name }, { volumes: '<path|url>:rw' }),
    schedule: `nemia apply -f schedule.yaml -n ${name}`,
    trust: commandLine(named('factory trust'), { factory: name }),
    volume: `nemia apply -f volume.yaml -n ${name}`,
    trigger: `nemia apply -f trigger.yaml -n ${name}`,
    unschedule: Object.fromEntries(schedules.map((workflow) => [workflow, `nemia delete schedules/${workflow} -n ${name}`])),
    volumeRm: Object.fromEntries(
      factory.spec.volumes.map((v) => [v.name ?? v.path, `nemia delete volumes/${v.name ?? v.path} -n ${name}`]),
    ),
  };
};

/**
 * The line that opens a person's own session in the home of the factory `name`, typed in the folder it adds beside it: its optional
 * repository left unsaid. `nemia factory home` is the client's own verb, whose words `objects` holds and this table does not.
 * @param name The factory's name.
 */
const homeLine = (name: string) => {
  const home = COMMAND_WORDS.find((c) => c.name === 'factory home');
  if (home === undefined) throw new Error("No command 'factory home' in objects' COMMAND_WORDS: name one it holds.");
  const positionals = home.spec.positionals.filter((p) => p.takes === 'required');
  return commandLine({ name: home.name, spec: { ...home.spec, positionals } }, { factory: name });
};

/**
 * The lines of the factory `name` (`factoryCommands`), read now at `home`, each schedule its file holds taken back by its workflow, by
 * name, and the line that opens its home where its tree holds one (`homeAt`): none for the default factory or a file that does not
 * read. `NotFound` where no factory has the name.
 */
export const factoryCommandsOf = Effect.fn('factoryCommandsOf')(function* (home: string, name: string) {
  const { factory, listing } = yield* factoryFiled(home, name);
  return yield* commandsBuilt(factory, listing, (template) => followedAt(template));
});

/** What a template declares that a factory follows a host by: its settings, and the add-ons it starts with, each read as it opens. */
const followedAt = (template: TemplateAt) =>
  Effect.all({
    declared: declaredAt(template).pipe(Effect.orElseSucceed(() => ({}))),
    starting: startingAt(template).pipe(Effect.orElseSucceed(() => [])),
  });

/**
 * The lines of one factory, off its filed parts and its listing, the settings its template declares read by `declaredOf`.
 * @param factory The factory's name and its volumes.
 * @param listing The factory's listing in the store, none for the default factory.
 * @param declaredOf Reads the settings the template at a source, pinned where a catalog's, declares, by name.
 */
const commandsBuilt = <E, R>(
  factory: Parameters<typeof factoryCommands>[0],
  listing: FactoryListing | undefined,
  declaredOf: (template: TemplateAt) => Effect.Effect<Followed, E, R>,
) =>
  Effect.gen(function* () {
    const name = factory.metadata.name;
    const scheduled = listing === undefined || 'error' in listing ? [] : Object.keys(listing.schedules).sort(byText);
    const tree = listing === undefined || 'error' in listing ? undefined : listing.tree;
    const commands = { ...factoryCommands(factory, scheduled), ...(homeAt(tree) === undefined ? {} : { home: homeLine(name) }) };
    const template = listing === undefined || 'error' in listing ? undefined : listing.template;
    if (template === undefined) return commands;
    const declared = yield* declaredOf(template);
    const follow = followOf(name, template.version, declared.declared, declared.starting);
    return follow === undefined ? commands : { ...commands, follow };
  });

/**
 * The lines of every factory (`AllFactoryCommands`), read now at the store `home`: the default factory and each of the store's
 * factories, by name as `factoryList` gives them, the store listed once and each template's declared settings read once however many
 * factories it makes. Each factory's lines are what `factoryCommandsOf` answers for it.
 */
export const factoryCommandsAll = Effect.fn('factoryCommandsAll')(function* (home: string) {
  const { factories } = yield* factoriesListed(home);
  const declared = new Map<string, Followed>();
  const declaredOnce = (template: TemplateAt) =>
    Effect.gen(function* () {
      const key = `${template.source}\0${template.from?.commit ?? ''}`;
      const known = declared.get(key);
      if (known !== undefined) return known;
      const read: Followed = yield* followedAt(template);
      declared.set(key, read);
      return read;
    });
  const items: { name: string; commands: Effect.Success<ReturnType<typeof commandsBuilt>> }[] = [];
  items.push({
    name: DEFAULT_NAMESPACE,
    commands: yield* commandsBuilt({ metadata: { name: DEFAULT_NAMESPACE }, spec: { volumes: [] } }, undefined, declaredOnce),
  });
  for (const listing of factories) {
    const volumes = 'error' in listing ? [] : factoryVolumesNamed(listing);
    items.push({
      name: listing.name,
      commands: yield* commandsBuilt({ metadata: { name: listing.name }, spec: { volumes } }, listing, declaredOnce),
    });
  }
  return { items: items.sort((a, b) => byText(a.name, b.name)) } satisfies AllFactoryCommands;
});

/** The settings a template declares and the add-ons it starts with: what `followOf` reads. */
type Followed = { declared: Readonly<Record<string, TemplateSetting>>; starting: readonly StartingAddOn[] };

/**
 * What the factory `name` at `version` does to follow a host its template names, with the line that previews it (`nemia factory
 * upgrade --dry-run`, which prints the upgrade's line to type): the first boolean setting of `declared` that follows a host
 * (`whenOrigin`), set true, else the first of the add-ons `starting` that is attached on a host (`whenOrigin`), attached, and detached
 * the add-ons it clashes with on that host (`unlessOrigin`). None where nothing of the template follows a host.
 * @param name The factory's name.
 * @param version The template's version the factory is applied at.
 * @param declared The settings its template declares, by name.
 * @param starting The add-ons its template starts a factory with, in order.
 */
export const followOf = (
  name: string,
  version: string,
  declared: Readonly<Record<string, TemplateSetting>>,
  starting: readonly StartingAddOn[] = [],
) => {
  const found = Object.entries(declared)
    .sort(([a], [b]) => byText(a, b))
    .find(([, p]) => p.type === 'boolean' && p.whenOrigin !== undefined);
  if (found !== undefined && found[1].whenOrigin !== undefined) {
    const [setting, { whenOrigin: host }] = found;
    return {
      host,
      setting,
      line: `${commandLine(named('factory upgrade'), { factory: name }, { to: version, sets: `${setting}=true` })} --dry-run`,
    };
  }
  const attached = starting.find((one) => one.whenOrigin !== undefined);
  if (attached?.whenOrigin === undefined) return undefined;
  const host = attached.whenOrigin;
  const detached = starting.filter((one) => one.unlessOrigin === host).map((one) => ` --detach ${one.name}`);
  return {
    host,
    setting: attached.name,
    line: `${commandLine(named('factory upgrade'), { factory: name }, { to: version })}${detached.join('')} --add-on ${attached.name} --dry-run`,
  };
};

/**
 * The home of the factory `name`: its files sorted by path, each its permission bits and its bytes in base64, and their digest. Refused
 * `NotFound` where no factory has the name, where it has no tree (made by hand, or the default factory) and where its tree holds no
 * `home/`, each naming what to type; `Invalid` where the home holds a link or what is neither a file nor a folder, as a run's start is.
 */
export const factoryHomeOf = Effect.fn('factoryHomeOf')(function* (name: string) {
  const door = yield* FactoryDoor;
  const record = yield* door.factories.read(FactoryName.read(name));
  const tree = isDefaultFactory(record) ? undefined : record.tree;
  if (tree === undefined)
    return yield* Effect.fail(
      new NotFound({
        message: `${name} has no home: it was not made from a template, and a home is a template's. Take it over by one that gives a home/ (nemia factory adopt ${name} --dry-run --template <folder|archive>, then nemia factory adopt), then open it again.`,
        details: { kind: 'Factory', name },
      }),
    );
  const files = yield* tried(() => homeFilesOf(tree));
  if (files === undefined)
    return yield* Effect.fail(
      new NotFound({
        message: `${name} has no home: its tree (${tree}) holds no home/, which its template does not give. Upgrade it onto a version of its template that does (nemia factory upgrade ${name} --to <x.y.z>), then open it again.`,
        details: { kind: 'Factory', name },
      }),
    );
  return {
    name,
    digest: workflowFilesDigest(files),
    files: files.map((f) => ({ path: f.path, mode: f.mode, content: Buffer.from(f.bytes).toString('base64') })),
  } satisfies FactoryHome;
});
