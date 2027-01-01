/**
 * The factories, as the board's pages draw them: each read as a nemia/v1 `Factory` through the objects' client (`objects.ts`), beside
 * the lines a person types for it (`/api/factorycommands`, every factory's in one read), and made the board's view of it in one place
 * (`factoryViewOf`). A factory's rules, what every agent hired into it is told, and its instruction, Nemia's, which no step
 * is told, are its sub-resources; its hires are `Hire` objects named `<workflow>.<step>`; its MCP servers are `McpServer` objects,
 * beside Nemia's builtin ones.
 */
import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { Schema } from 'effect';
import type { FactoryApply } from '../../../contracts/factory-apply.contract.ts';
import { factoryApply } from './factoryApply.ts';
import { UnreadAnswer } from './read.ts';
import { SIGN_IN_HELD } from './signInHeld.ts';
import { askOnMount } from './mounted.ts';
import {
  type AccessMode,
  DEFAULT_NAMESPACE,
  Factory as FactoryObject,
  FactoryAddPlan,
  type FactoryCommands,
  type FactoryCreate,
  factoryDeleteQuery,
  FactoryDeletion,
  type ProductsFate,
  FactoryCreated,
  FactoryUpgraded,
  FactoryUpgradePlan,
  type FactoryUpgradeWrite,
  type FactoryCondition,
  FactoryRetention,
  type FactoryRetentionSet,
  type FactoryWordsWrite,
  type McpServer,
  type McpServerInstall,
  type McpServerWrite,
  type ResourceAttributes,
} from 'objects';
import { call, factories, partOf, read, write, library, hireName, hires, mcpServers, triggers, volumes } from './objects.ts';

export type {
  FactoryCondition,
  FactoryInstruction,
  FactoryPermissions,
  FactoryRules,
  McpServerWrite,
  SignInStarted,
  SignInState,
} from 'objects';

/**
 * The template a factory is made from: where it is, the version wanted and the settings its factory holds; the version its tree was
 * last applied at, null before the daemon renders it; and the conditions the daemon wrote, none before then. `addOns` are those it
 * extends it with, each by name and the version pinned; absent for none.
 */
export type FactoryTemplate = {
  source: string;
  version: string;
  settings: Readonly<Record<string, string | number | boolean>>;
  addOns?: readonly { readonly name: string; readonly version: string }[];
  applied: string | null;
  conditions: readonly FactoryCondition[];
};

/**
 * A place of a factory that a harness does not trust now: the place, the harness by the name a person reads, what is withheld from the
 * place's own settings meanwhile, and why no trust can be kept for it (`never`), null where the factory's `commands.trust` gives it.
 */
export type FactoryUntrusted = { place: string; harness: string; withheld: string; never: string | null };

/**
 * An upgrade waiting on the person: the version it is from and to, and each conflict still without a choice, by its address, with the
 * proposal its resolution waits on (its name and phase, null where the store holds it no more) where one was made.
 */
type FactoryUpgradeWaiting = {
  from: string;
  to: string;
  conflicts: { at: string; proposal: { name: string; phase: string | null } | null }[];
};

/**
 * A volume of a factory: a folder of the person's machine or a repository Nemia cloned (`origin`, its git URL, null where none), by
 * its path, and its stored name (`name`, null where it has none, and its switches are then set by no write); whether it is read-only
 * (`:ro`), mounted for every local step, or writable (`:rw`), a repository the factory works on; its two switches, whether its memory
 * files load into the factory's sessions (`claudeMd`, off where the api says nothing) and its skills are offered to them (`skills`, on
 * where it says nothing).
 */
export type FactoryVolume = {
  path: string;
  name: string | null;
  readOnly: boolean;
  origin: string | null;
  claudeMd: boolean;
  skills: boolean;
};

/**
 * The board's view of a factory (`factoryViewOf`): its name, whether it is the default factory, `worksOn` the repositories it works on
 * (its writable volumes' paths, none for a factory given none yet), the
 * workflows it offers — null for the default factory, which offers every workflow found — its hires, `<workflow>/<step>` to an agent's
 * name. `error` says why its file does not read, null for every other. `template` is the template it is made from,
 * null for one that is not; `untrusted` each of its places a harness does not trust now; `volumes` each folder its runs reach;
 * `upgrade` the upgrade waiting on the person, null where none waits; `costLines` the line it sets per workflow, none where it sets none;
 * `workflowRepos` the repository each workflow it attaches works on, by the workflow's name to the repository's folder name, `{}`
 * where it names none (`startRepo`).
 */
export type Factory = {
  name: string;
  default: boolean;
  /** Whether its delete is under way (`factoryDeletionQuery`). */
  deleting: boolean;
  worksOn: string[];
  workflows: string[] | null;
  hires: Record<string, string>;
  error: string | null;
  /**
   * The lines a person types for it: a workflow attached, its file removed, filed again, a workflow scheduled, its places trusted, a
   * volume mounted, a card trigger written, and its home opened in a person's own session (`home`, null where it has no home).
   */
  commands: {
    attach: string;
    rm: string;
    add: string;
    trust: string;
    volume: string;
    home: string | null;
  };
  template: FactoryTemplate | null;
  untrusted: FactoryUntrusted[];
  upgrade: FactoryUpgradeWaiting | null;
  volumes: FactoryVolume[];
  /** The cost line of each workflow it sets one for, in dollars: a gate whose caps' bound passes it says so. */
  costLines: Record<string, number>;
  /** The folder name of each workflow's repository, by the workflow's name (`startRepo`). */
  workflowRepos: Record<string, string>;
  /** What it does with a call no role grants: `record` it, or `refuse` it; `record` where its record names none. */
  access: AccessMode;
  /** The workflow a first card on it runs in, null where it names none (`firstWorkflowOf`). */
  firstWorkflow: string | null;
  /** Where the last change filed to it stands: still being applied, held, or applied (`factoryApply`). */
  apply: FactoryApply;
  /** How it comes to land as a clone of its template's followed host would: absent where its template follows none. */
  follow?: NonNullable<FactoryCommands['follow']>;
};

/**
 * The view of `factory` the pages draw, from the object and the lines a person types for it (`commands`): a key the object leaves out is
 * the view's null, a volume's line that takes it back is the one `commands` keeps under its name.
 * @param factory The Factory object as the api serves it.
 * @param commands The lines a person types for it, a volume's line that takes it back by name among them.
 */
export const factoryViewOf = (factory: FactoryObject, commands: FactoryCommands) => {
  const { spec, status } = factory;
  return {
    name: factory.metadata.name,
    default: factory.metadata.name === DEFAULT_NAMESPACE,
    deleting: factory.metadata.deletionTimestamp !== undefined,
    worksOn: spec.volumes.filter((v) => !v.readOnly).map((v) => v.path),
    workflows: spec.workflows ? [...spec.workflows] : null,
    hires: { ...spec.hires },
    error: status.error ?? null,
    commands: {
      attach: commands.attach,
      rm: commands.rm,
      add: commands.add,
      trust: commands.trust,
      volume: commands.volume,
      home: commands.home ?? null,
    },
    template: spec.template
      ? { ...spec.template, settings: spec.settings ?? {}, applied: status.applied ?? null, conditions: status.conditions }
      : null,
    untrusted: status.untrusted.map((u) => ({ place: u.place, harness: u.harness, withheld: u.withheld, never: u.never ?? null })),
    upgrade:
      status.upgrade === undefined
        ? null
        : {
            from: status.upgrade.from,
            to: status.upgrade.to,
            conflicts: status.upgrade.conflicts.map((c) => ({ at: c.at, proposal: c.proposal ?? null })),
          },
    costLines: { ...spec.costLines },
    workflowRepos: { ...spec.workflowRepos },
    access: spec.access ?? 'record',
    firstWorkflow: spec.firstWorkflow ?? null,
    apply: factoryApply({
      templated: spec.template !== undefined,
      generation: factory.metadata.generation ?? 1,
      observed: status.observedGeneration ?? null,
      applied: status.conditions.find((c) => c.type === 'Applied')?.status ?? null,
    }),
    ...(commands.follow === undefined ? {} : { follow: commands.follow }),
    volumes: spec.volumes.map((v) => ({
      path: v.path,
      name: v.name ?? null,
      readOnly: v.readOnly,
      origin: v.origin ?? null,
      claudeMd: v.claudeMd ?? false,
      skills: v.skills ?? true,
    })),
  };
};

/** The lines of every factory by name, in one read, which `signal` aborts. */
const commandsByName = async (signal?: AbortSignal) =>
  new Map((await factories.commandsAll(signal)).items.map((item) => [item.name, item.commands]));

/** How often the factories are read again while a change filed to one is being applied, in ms. */
export const APPLY_EVERY_MS = 2_000;

/**
 * The factories: the default factory first, then each in the store, each with its lines. Read again every
 * `APPLY_EVERY_MS` while a change filed to one of them is being applied, since the feed has no line for a clean merge, and not
 * polled otherwise: a factory changes when a person runs the CLI's `factory`. Read again on each visit, unless a
 * loader read it a moment before (`askOnMount`). A factory filed between the list's read and the lines' read has no lines
 * yet, and is left out until the next read.
 */
export const factoriesQuery = queryOptions({
  queryKey: ['factories'],
  queryFn: async ({ signal }) => {
    const [listed, commands] = await Promise.all([factories.listAll(signal), commandsByName(signal)]);
    return listed.items.flatMap((factory) => {
      const lines = commands.get(factory.metadata.name);
      return lines === undefined ? [] : [factoryViewOf(factory, lines)];
    });
  },
  refetchInterval: (query) => (query.state.data?.some((factory) => factory.apply === 'applying') ? APPLY_EVERY_MS : false),
  refetchOnMount: askOnMount,
});

/**
 * The factories as a pane places them, by their name and whether each is the default factory, in the order the api lists them: one read
 * of the list, no factory's lines asked, so a factory's page waits on nothing more. Under `['factories']`, so a write that reads the
 * factories again reads it too.
 */
export const factoryPlacesQuery = queryOptions({
  queryKey: ['factories', 'places'],
  queryFn: async () =>
    (await factories.listAll()).items.map((f) => ({ name: f.metadata.name, default: f.metadata.name === DEFAULT_NAMESPACE })),
});

/**
 * The volume `volume` given to the factory `name`, a writable one left untrusted for the page to ask its trust: what the api answered.
 * Rejects with a `WriteRefusal` in the package's words.
 * @param name The factory's name.
 * @param volume The volume as the factory's volume line spells it: a path or a git URL, marked `:ro` or `:rw`.
 */
export const addVolumeUntrusted = (name: string, volume: string) => addVolume(name, volume, true);

/**
 * The name a volume is given where it is mounted: for a folder of the machine, its basename as a slug, lowercase letters, digits and
 * dashes, as the api names one; for a git URL, its last segment without a `.git` ending.
 * @param where The volume's path or git URL, without its mark.
 */
export const volumeNamed = (where: string) =>
  where.startsWith('/')
    ? (where
        .replace(/\/+$/, '')
        .split('/')
        .pop()
        ?.toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') ??
        '') ||
      'volume'
    : where
        .replace(/\/+$/, '')
        .replace(/\.git$/, '')
        .split(/[/:]/)
        .pop() || 'volume';

/**
 * The volume `volume` given to the factory `name`: a path or a git URL, marked `:ro` or `:rw`, a writable one trusted unless `untrusted`.
 * Rejects with a `WriteRefusal` in the package's words.
 * @param name The factory's name.
 * @param volume The volume as the factory's volume line spells it.
 * @param untrusted Whether to leave a writable volume untrusted for the page to ask its trust.
 */
const addVolume = (name: string, volume: string, untrusted = false) => {
  const mark = /:(ro|rw)$/.exec(volume);
  const where = mark === null ? volume : volume.slice(0, -3);
  return volumes.put(name, volumeNamed(where), { path: where, readOnly: mark?.[1] !== 'rw' }, untrusted);
};

/**
 * The places of the factory `name` trusted, asking each harness that keeps a trust. Rejects with a `WriteRefusal` in the package's words.
 * @param name The factory's name.
 */
export const trustFactory = (name: string) => factories.trust(name);

/**
 * The view of the factory `name` alone, with its lines: what the volume step reads of the factory it gives a volume, its
 * volumes and the places a harness does not trust now. Under `['factories']`, so a write that reads the factories again reads it too.
 * @param name The factory's name.
 */
export const factoryViewQuery = (name: string) =>
  queryOptions({
    queryKey: ['factories', 'view', name],
    queryFn: async () => {
      const [factory, commands] = await Promise.all([factories.get(name), commandsByName()]);
      const lines = commands.get(name);
      if (lines === undefined) throw new Error(`The factory ${name} has no command lines yet: read the page again.`);
      return factoryViewOf(factory, lines);
    },
  });

/**
 * Switch the factory `name` to the access mode `mode`, or, under `dryRun`, only preview it: what the api answered, the calls the
 * factory would refuse among it. Rejects with a `WriteRefusal` in the package's words.
 * @param name The factory's name.
 * @param mode The mode to switch to.
 * @param dryRun Whether to preview alone.
 */
export const setAccess = (name: string, mode: AccessMode, dryRun: boolean) => factories.setAccess(name, mode, dryRun);

/** How an upgrade's answer is read: its plan or its filing; a refusal carries its ways out. */
const UPGRADE = write(Schema.Union([FactoryUpgraded, FactoryUpgradePlan]), 'The upgrade may be filed: read the factory again.');

/**
 * Kept here, not in the `factories` group of objects.ts, which is at its line cap. The upgrade `ask` of the factory `name`, filed, or
 * with `dry` only previewed: the api's answer, a plan or the filing.
 */
const asked = (name: string, ask: FactoryUpgradeWrite, dry: boolean) =>
  call((c) => c.factories.upgrade({ params: { factory: name }, query: dry ? { dryRun: 'All' } : {}, payload: ask }), UPGRADE);

/**
 * Preview the upgrade `ask` of the factory `name`: the plan the api answered, with its digest. Rejects with a `WriteRefusal` in the
 * package's words, its ways out with it.
 * @param name The factory's name.
 * @param ask What the upgrade asks: a version, add-ons to attach, move or detach.
 */
export const previewUpgrade = async (name: string, ask: FactoryUpgradeWrite) => {
  const answer = await asked(name, ask, true);
  if (!('kind' in answer)) throw new UnreadAnswer('an upgrade preview', 'A filing, not a plan.');
  return answer;
};

/**
 * File the upgrade `ask` of the factory `name`, holding to the plan its `plan` digest names. Rejects with a `WriteRefusal` in the
 * package's words.
 * @param name The factory's name.
 * @param ask What the upgrade asks, with the digest of the plan previewed.
 */
export const fileUpgrade = async (name: string, ask: FactoryUpgradeWrite) => {
  const answer = await asked(name, ask, false);
  if ('kind' in answer) throw new UnreadAnswer('an upgrade filing', 'A plan, not a filing.');
  return answer;
};

/**
 * File an empty factory named `name`, with no volume: what the filing answered. Rejects with a `WriteRefusal` in the package's words: a
 * name it does not take, or a factory of that name already filed.
 * @param name The factory's name.
 */
export const createFactory = (name: string) => factories.create({ name });

/**
 * Make the factory `name` from the builtin template `template`, with no volume, each setting `sets` gives and every other at its
 * default: what the filing answered. `sets` is sent only where it holds a word, so a make that gives none sends the template alone.
 * Rejects with a `WriteRefusal` in the package's words: a name it does not take, a factory of that name already filed, a template it
 * cannot read, a setting's value it refuses.
 * @param name The factory's name.
 * @param template The builtin template's name.
 * @param sets The template's settings as `--set` words, `<key>=<value>`.
 */
export const applyTemplate = (name: string, template: string, sets: readonly string[] = []) =>
  factories.create(sets.length === 0 ? { name, template: { name: template } } : { name, template: { name: template }, sets: [...sets] });

/** A factory to make from a template a catalog lists: its name, the template as `<name>@<catalog>`, and its settings as `--set` words. */
export type PlannedMake = { readonly name: string; readonly template: string; readonly sets: readonly string[] };

/** How the answer of a make by a plan is read: its preview or its filing; a refusal carries its ways out. */
const MADE = write(Schema.Union([FactoryCreated, FactoryAddPlan]), 'The factory may be filed: read the factories again.');

/** The body that asks `make`; its settings are sent only where there are any. */
const makeBody = ({ name, template, sets }: PlannedMake) =>
  ({ name, template: { name: template }, ...(sets.length === 0 ? {} : { sets }) }) satisfies FactoryCreate;

/**
 * Preview `make`: the plan the api answered, with its digest; nothing is filed. Rejects with a `WriteRefusal` in the package's words, its
 * ways out with it.
 * @param make The factory to make, from a template a catalog lists.
 */
export const previewFactory = async (make: PlannedMake) => {
  const answer = await call((c) => c.factories.create({ query: { dryRun: 'All' }, payload: makeBody(make) }), MADE);
  if (!('kind' in answer)) throw new UnreadAnswer('a factory preview', 'A filing, not a plan.');
  return answer;
};

/**
 * File `make` by the plan previewed. Rejects with a `WriteRefusal` in the package's words, a plan that is the plan no more included.
 * @param make The factory to make, as it was previewed.
 * @param plan The digest of the plan its preview answered.
 */
export const makePlanned = async (make: PlannedMake, plan: string) => {
  const answer = await call((c) => c.factories.create({ query: {}, payload: { ...makeBody(make), plan } }), MADE);
  if ('kind' in answer) throw new UnreadAnswer('a factory filing', 'A plan, not a filing.');
  return answer;
};

/**
 * The names of the factories a person made, the default factory left out, in the order the api lists them: what the welcome's factory
 * step names once the store holds one. Under `['factories']`, so a write that reads the factories again reads it too.
 */
export const factoryNamesQuery = queryOptions({
  queryKey: ['factories', 'names'],
  queryFn: async () => (await factories.listAll()).items.map((f) => f.metadata.name).filter((name) => name !== DEFAULT_NAMESPACE),
});

/**
 * What the runs of the factory `name` hold on the disk, summed, and those that hold the most.
 * @param name The factory's name.
 */
export const factoryStorageQuery = (name: string) =>
  queryOptions({
    queryKey: ['factory-storage', name],
    queryFn: () =>
      call((c) => c.factories.get({ params: { name }, query: { include: 'storage' } }), read(FactoryObject)).then(({ status }) =>
        partOf(status.storage, 'storage'),
      ),
  });

/**
 * Kept here, not in the `factories` group of objects.ts, which is at its line cap. The clocks `set` of the factory `name` written, or
 * with `dry` only previewed.
 */
const retained = (name: string, set: FactoryRetentionSet, dry: boolean) =>
  call(
    (c) => c.factories.setRetention({ params: { name }, query: dry ? { dryRun: 'All' } : {}, payload: set }),
    write(FactoryRetention, 'The days may be set: read the factory again.'),
  );

/**
 * Set how long the factory `name` keeps what its finished runs leave, the clocks `set` names alone: the days that hold after. Rejects with
 * a `WriteRefusal` in the package's words.
 * @param name The factory's name.
 * @param set The clocks to set; one left out stays as it is.
 */
export const setRetention = (name: string, set: FactoryRetentionSet) => retained(name, set, false);

/** How long a count of what is past its days is taken as it is, while it is drawn. */
const COUNTED_FOR_MS = 30_000;

/**
 * What `setRetention` would leave and what is past those days already, by the api's dry run, which writes nothing; with no clock set, of
 * the days that hold now. Dropped once nothing draws it, so a form opened again counts again.
 * @param name The factory's name.
 * @param set The clocks to set.
 */
export const retentionPreviewQuery = (name: string, set: FactoryRetentionSet) =>
  queryOptions({
    queryKey: ['factory-retention', name, set],
    queryFn: () => retained(name, set, true),
    retry: false,
    staleTime: COUNTED_FOR_MS,
    gcTime: 0,
  });

/**
 * The call `setRetention` makes, as the roles are asked of it.
 * @param name The factory's name.
 */
export const retentionAsked = (name: string) =>
  ({ verb: 'update', resource: 'factories', subresource: 'retention', name }) satisfies ResourceAttributes;

/** How often the delete of a factory is read while it goes on. */
const DELETION_EVERY_MS = 1_000;

/**
 * How the delete of the factory `name` stands, read each second while it goes on; the factories are read again once it is over. Asked only
 * where a delete is known to be under way: the api has none to say of any other name.
 * @param name The factory's name.
 */
export const factoryDeletionQuery = (name: string) =>
  queryOptions({
    queryKey: ['factory-deletion', name],
    queryFn: async ({ client }) => {
      const now = await call((c) => c.factories.deletion({ params: { name } }), read(FactoryDeletion));
      if (now.state === 'removed') void client.invalidateQueries({ queryKey: ['factories'] });
      return now;
    },
    refetchInterval: ({ state }) => (state.data?.state === 'removing' ? DELETION_EVERY_MS : false),
  });

/**
 * Ask for the delete of the factory `name`, its runs with it: how it stands, the daemon going on with it. Rejects with a `WriteRefusal`
 * naming its runs that are not finished where `cancelRuns` is not asked.
 * @param name The factory's name.
 * @param products What becomes of the files its runs' steps produced.
 * @param cancelRuns Whether its runs that are not finished are cancelled first.
 */
export const deleteFactory = (name: string, products: ProductsFate, cancelRuns: boolean) =>
  call(
    (c) => c.factories.delete({ params: { name }, query: factoryDeleteQuery({ products, cancelRuns }) }),
    write(FactoryDeletion, 'Reload before deleting it again.'),
  );

/**
 * The rules of the factory `name`, read from its file on each request (with its instruction, one read of its words).
 * @param name The factory's name.
 */
export const factoryRulesQuery = (name: string) =>
  queryOptions({ queryKey: ['factory-rules', name], queryFn: async () => (await factories.words(name)).rules });

/**
 * Write `words` as the rules of the factory `name`: the rules as they then read. Rejects with a `WriteRefusal` in the package's words: no
 * such factory (404), the default factory (409), blank words or words that open with a frontmatter block (422).
 * @param name The factory's name.
 * @param words The rules to write.
 */
export const writeRules = (name: string, words: string) => factories.putWords(name, { rules: words }).then((now) => now.rules);

/**
 * Remove the rules of the factory `name`: the rules as they then read, none.
 * @param name The factory's name.
 */
export const clearRules = (name: string) => factories.putWords(name, { rules: null }).then((now) => now.rules);

/**
 * The instruction of the factory `name`, read where its file says it is kept, on each request (with its rules, one read of its words).
 * @param name The factory's name.
 */
export const factoryInstructionQuery = (name: string) =>
  queryOptions({ queryKey: ['factory-instruction', name], queryFn: async () => (await factories.words(name)).instruction });

/** Where an instruction is to be kept: a file in the factory's first folder, by its path from it, or the store. */
type InstructionPlace = NonNullable<FactoryWordsWrite['place']>;

/**
 * Keep the instruction of the factory `name` at `place`: the instruction as it then reads. Rejects with a `WriteRefusal` in the package's
 * words: no such factory (404), the default factory (409), a path that is not a file inside the folder (422).
 * @param name The factory's name.
 * @param place Where the instruction is to be kept: a file in its first folder, by its path from it, or the store.
 */
export const placeInstruction = (name: string, place: InstructionPlace) =>
  factories.putWords(name, { place }).then((now) => now.instruction);

/**
 * Read the instruction of the factory `name` from `NEMIA.md` in its first folder again: the instruction as it then reads.
 * @param name The factory's name.
 */
export const resetInstructionPlace = (name: string) => factories.putWords(name, { place: null }).then((now) => now.instruction);

/**
 * Write `words` as the instruction the store keeps for the factory `name`: the instruction as it then reads. Rejects with a `WriteRefusal`
 * in the package's words: an instruction read from the factory's folder (409), blank words (422).
 * @param name The factory's name.
 * @param words The instruction to keep.
 */
export const writeInstruction = (name: string, words: string) =>
  factories.putWords(name, { instruction: words }).then((now) => now.instruction);

/**
 * Remove the instruction the store keeps for the factory `name`: the instruction as it then reads.
 * @param name The factory's name.
 */
export const clearInstruction = (name: string) => factories.putWords(name, { instruction: null }).then((now) => now.instruction);

/**
 * Set the cost line of `workflow` in the factory `name` to `usd` dollars: the factory as it then reads. A run started from then on keeps
 * it, and its gates say when their caps' bound passes it. Rejects with a `WriteRefusal` in the package's words: no such factory, an
 * amount not above zero, a workflow it does not offer, the default factory.
 * @param name The factory's name.
 * @param workflow The workflow whose cost line is set.
 * @param usd The cost line, in dollars.
 */
export const setCostLine = (name: string, workflow: string, usd: number) => costed(name, (lines) => ({ ...lines, [workflow]: usd }));

/** The factory `name` read, its cost lines changed by `change`, and written back at the version it was read at. */
async function costed(name: string, change: (lines: Readonly<Record<string, number>>) => Record<string, number>) {
  const read = await factories.get(name);
  const { costLines: _was, ...rest } = read.spec;
  const costLines = change(read.spec.costLines ?? {});
  return factories.put(name, {
    metadata: { resourceVersion: read.metadata.resourceVersion },
    spec: Object.keys(costLines).length === 0 ? rest : { ...rest, costLines },
  });
}

/**
 * Take the cost line of `workflow` off the factory `name`: the factory as it then reads. Rejects with a `WriteRefusal` where it sets
 * none.
 * @param name The factory's name.
 * @param workflow The workflow whose cost line is taken off.
 */
export const clearCostLine = (name: string, workflow: string) =>
  costed(name, (lines) => Object.fromEntries(Object.entries(lines).filter(([key]) => key !== workflow)));

/** The name of the hire into `step`, `<workflow>/<step>`: the two joined by a dot, the Hire's name. */
const hireNamed = (step: string) => {
  const at = step.indexOf('/');
  return at < 0 ? step : hireName(step.slice(0, at), step.slice(at + 1));
};

/**
 * Hire the agent `agent` into `step`, `<workflow>/<step>`, in the factory `name`: replacing the one hired there, if any, and answering
 * the Hire as it then reads. Rejects with a `WriteRefusal` in the package's words: no such factory or step (404), the default factory or
 * a name two steps join to (409), a workflow the factory does not offer (422).
 * @param name The factory's name.
 * @param step The step hired into, as `<workflow>/<step>`.
 * @param agent The name of the agent hired.
 */
export const hireAgent = (name: string, step: string, agent: string) => hires.put(name, hireNamed(step), agent);

/**
 * Fire the agent the factory `name` hires into `step`, `<workflow>/<step>`. Rejects with a `WriteRefusal` where it hires none.
 * @param name The factory's name.
 * @param step The step whose hire is fired, as `<workflow>/<step>`.
 */
export const fireAgent = (name: string, step: string) => hires.delete(name, hireNamed(step));

/** What an MCP server is, by its name: remote, by its `url`, each header plain or naming a key of a Secret, or local, by its `package`. */
export type BuiltinServer = { name: string } & McpServer['spec'];

/**
 * One MCP server a factory records or adds, from its `McpServer`. `state` is the harness's own word, or null where the state could not be
 * read, which is not an absence; `error` says why. `install` is where a local one's package stands, whose state no read asks.
 */
export type FactoryServer = BuiltinServer & {
  state: string | null;
  tools?: number;
  error?: string;
  install?: McpServerInstall;
};

/** What the board reads of a factory's MCP servers: its record and what it added, each with its state, and Nemia's builtin servers. */
export type FactoryServers = {
  factory: string;
  servers: readonly FactoryServer[];
  /** The servers the factory added from your library (`status.origin`), each with its state, apart from its own record in `servers`. */
  added: readonly FactoryServer[];
  builtin: readonly BuiltinServer[];
};

/** `server` as the board draws it: its spec beside its name, and what its status says. */
const serverViewOf = (server: McpServer) => ({
  name: server.metadata.name,
  ...server.spec,
  state: server.status?.state ?? null,
  ...(server.status?.tools === undefined ? {} : { tools: server.status.tools }),
  ...(server.status?.error === undefined ? {} : { error: server.status.error }),
  ...(server.status?.install === undefined ? {} : { install: server.status.install }),
});

/** A builtin server as the form offers it: its name and its spec. */
const builtinViewOf = (server: McpServer) => ({ name: server.metadata.name, ...server.spec });

/**
 * The MCP servers of the factory `name`, with the state its harness reports of each, and Nemia's builtin ones. **Not polled**: the read
 * spawns a short-lived harness session to ask the states, so it is made when a person opens the page, when they press to read again,
 * once after a sign-in or sign-out completes
 * (`ServerSignIn`), and once after an add from the library (`AddServer`),
 * never on the board's minute poll — a chip may be a few minutes old, and a press is how it is refreshed. Its answer never goes stale, so
 * neither a mount after the loader's read nor a window's focus reads it again: the MCP route's loader reads it once per visit
 * (`OPENED`, `routes/factories.$factory_.mcp.tsx`).
 * @param name The factory's name.
 */
export const factoryServersQuery = (name: string) =>
  queryOptions({
    queryKey: ['factory-servers', name],
    queryFn: async () => {
      const [listed, offered] = await Promise.all([mcpServers.list(name), library.mcpServers()]);
      const own = listed.items.filter((server) => server.status?.origin === undefined);
      const added = listed.items.filter((server) => server.status?.origin !== undefined);
      return {
        factory: name,
        servers: own.map(serverViewOf),
        added: added.map(serverViewOf),
        builtin: offered.items.map(builtinViewOf),
      };
    },
    staleTime: Infinity,
  });

/**
 * Record `server` for the factory `name`, a second of one name replacing the first. Rejects with a `WriteRefusal` in the package's words:
 * no such factory (404), a name that is no factory's or no server's (400), and a server it refuses (422) — a package at no exact version,
 * an `Authorization` header in plain text, a `url` that is no address, a transport the harness loads nothing from.
 * @param name The factory's name.
 * @param server The server's name.
 * @param body What is recorded of it: a remote one's transport, address, headers and OAuth client, or a local one's package, program,
 * arguments and environment.
 */
export const recordServer = (name: string, server: string, body: McpServerWrite) => mcpServers.put(name, server, body);

/**
 * Take the server `server` off the factory `name`'s record. Rejects as `recordServer` does, and 404 for a server it does not record.
 * @param name The factory's name.
 * @param server The server's name.
 */
export const removeServer = (name: string, server: string) => mcpServers.delete(name, server);

/**
 * Start a sign-in to the factory `name`'s server `server`: resolves with a code to type at the provider's page, or the address the person
 * opens. Rejects with a `WriteRefusal`: no such server (404), a sign-in to it or another on its callback port waiting (409), a
 * server with no OAuth client or whose provider could not be asked (422).
 * @param name The factory's name.
 * @param server The server's name.
 */
export const signInServer = (name: string, server: string) => mcpServers.signIn(name, server);

/**
 * The state of `server`'s last sign-in, from the engine's memory: it spawns nothing, so the board reads it on every load and polls it
 * while a sign-in waits, every 2 seconds, and stops once it settles. A waiting one carries what it answered when it started.
 * @param name The factory's name.
 * @param server The server's name.
 */
export const signInStateQuery = (name: string, server: string) =>
  queryOptions({
    queryKey: ['factory-server-sign-in', name, server],
    queryFn: () => mcpServers.signInState(name, server),
    refetchInterval: (query) => {
      const held = query.state.data?.state;
      return held !== undefined && SIGN_IN_HELD[held].polls ? 2_000 : false;
    },
  });

/**
 * Complete the waiting sign-in to the factory `name`'s server `server` with `url`, the address the person's browser was sent to once they
 * approved — `http://localhost:<callbackPort>/callback?code=…&state=…`, which fails to load where the daemon runs on another machine:
 * resolves with the sign-in's state, which reads `connected` once the harness took it. Rejects with a `WriteRefusal`: no such server
 * (404), no sign-in waiting (409), an address that is not the sign-in's redirect with a code and a state (422), a body with no `url`
 * (400).
 * @param name The factory's name.
 * @param server The server's name.
 * @param url The address the person's browser was sent to once they approved.
 */
export const completeSignIn = (name: string, server: string, url: string) => mcpServers.signInCallback(name, server, url);

/**
 * End the sign-in of the factory `name`'s `server`: a waiting one is cancelled, otherwise what was held is removed, so its state reads
 * needs-auth on the next read.
 * @param name The factory's name.
 * @param server The server's name.
 */
export const signOutServer = (name: string, server: string) => mcpServers.signOut(name, server);

/**
 * The triggers of the factory `name`, each with whether it can spend quota and what it does now: the cards it queues, or its next fire.
 * Read by a factory's Settings (its schedules are its triggers of the time kind) and its workflow pages.
 * @param name The factory's name.
 */
export const factoryTriggersQuery = (name: string) =>
  queryOptions({ queryKey: ['factory-triggers', name], queryFn: () => triggers.list(name) });

/**
 * Reads the card triggers and schedules of the factory `name` ahead of its page, where the api lists a factory of that name; for one it
 * does not list, nothing is asked.
 * @param client The query client the page's loader holds.
 * @param name The factory's name.
 */
export const prefetchTriggers = async (client: QueryClient, name: string) => {
  await client.prefetchQuery(factoriesQuery);
  if (client.getQueryData(factoriesQuery.queryKey)?.some((factory) => factory.name === name))
    await client.prefetchQuery(factoryTriggersQuery(name));
};

/**
 * The permission rules of the factory `name`'s settings files and what each step of its workflows can reach: the Permissions page's read.
 * @param name The factory's name.
 */
export const factoryPermissionsQuery = (name: string) =>
  queryOptions({ queryKey: ['factory-permissions', name], queryFn: () => factories.permissions(name) });
