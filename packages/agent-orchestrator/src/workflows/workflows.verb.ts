/**
 * The workflow folders as entries of the command table, each through the Workflow door (`WorkflowDoor`, run at the store's root
 * (`StoreRoot`) its handler is given): a folder of yours written from its steps (`WORKFLOWS_WRITE`) and removed (`WORKFLOWS_REMOVE`), each
 * checked against the version it was read at — the client (`apps/cli`) holds the writes' words (`objects`' `COMMAND_WORDS`) and
 * sends the steps the api read off its draft folder, as the builder sends its own; and one step of a folder (`WORKFLOWS_STEP`), on the api
 * alone. The folders the board lists are loaded by the program the api runs itself (`foldersLoaded`), handed its factory whole. The api
 * resolves which folder a read names, and words the board's answer around what each answers.
 */
import { StoreRoot } from '../config/root.store.ts';
import path from 'node:path';
import { definitionJudged, definitionRevisionNow, definitionsSwept } from '../definition-index/definition-index.store.ts';
import { workflowVersion } from '../folder/version.store.ts';
import { Cause, Effect, Exit, Schema } from 'effect';
import { tried } from '../runtime-client.ts';
import { gateRolesJudged } from './gate-roles.verb.ts';
import { namedServersJudged } from './named-servers.verb.ts';
import { WorkflowDoor, type CarriedFile } from './workflows.store.ts';
import type { Flag, Positional, Spec } from '../command/command.ts';
import type { Command, Handled, Served } from '../command/entry.verb.ts';
import { yoursOrRefused } from '../yours/yours.ts';
import { workflowNameRefusal, workedOn } from '../factory/factory.ts';
import { FactoryDoor, factoryOrNone, templatedOf } from '../factory/door/factories.store.ts';
import { factoryFills } from '../factory/rules/rules.store.ts';
import type { Factory } from '../factory/factory.ts';
import { readInbox } from '../inbox/inbox.store.ts';
import { inboxDir } from '../store-files/paths.store.ts';
import { runsKept } from '../runs/runs.store.ts';
import { isDirectory } from '../record/record.store.ts';
import { Invalid, type Refusal } from '../refusal/refusal.ts';
import type { StepSpec } from '../step/step.ts';
import type { StepDraft } from '../workflow/index.ts';
import type { StepText } from '../step/step.ts';
import { stillNeeded, workflowNameReason, type Fills } from '../folder/folder.ts';
import { workflowDirAt } from '../folder/folder.store.ts';
import type { Places } from '../skills/read.store.ts';
import type { WorkflowRemoved, WorkflowWritten } from '../folder/write.store.ts';

/** Where a writer or a read names a folder: its place (`from`), its name, the repository it is judged on, and the factory it is in. */
type Where = { from?: string; name: string; repo?: string; factory?: string };

/** A text flag under `key`, as the api hands it. */
const keyed = (key: string) => ({ flag: `--${key}`, kind: 'text', key }) satisfies Flag;

/** The spec of an entry served on the api alone: its positionals, and its text flags by key. */
const apiSpec = (positionals: readonly Positional[], keys: readonly string[]) =>
  ({
    positionals,
    flags: keys.map(keyed),
    unknown: (arg) => `the board's workflows take no ${arg}.`,
  }) satisfies Spec;

/** Where a folder's agents and skills are looked for, as a start on `repo` looks, with `home` yours. */
const placesOf = ({ repo }: Pick<Where, 'repo'>, home: string | undefined) => ({
  ...(repo !== undefined && { repo }),
  ...(home !== undefined && { home }),
});

/**
 * How a write of the workflow `workflow` into the tree of the templated factory `name`, in the store `home`, is judged, as a run of it
 * would read it: its agents and skills looked for in the factory's repository, the one a run of it works on — its tree where it names
 * none — and in `home`, and its steps filled with the factory's hires into them and its rules (`factoryFills`). Refused as
 * `templatedOf` refuses the factory.
 * @param home The store's root folder.
 * @param name The templated factory's name.
 * @param workflow The workflow's name.
 */
export const factoryWriteOf = Effect.fn('factoryWriteOf')(function* (home: string, name: string, workflow: string) {
  const { factory, tree } = yield* templatedOf(name, 'nemia apply -f workflow.yaml').pipe(Effect.provideService(StoreRoot, home));
  return { places: { repo: workedOn(factory)[0] ?? tree, home }, fills: factoryFills(home, factory, workflow).fills };
});

/**
 * Where `nemia apply -f workflow.yaml` reads the draft folder of the workflow `workflow` for the templated factory `name`
 * from, in the store
 * `home`: as `factoryWriteOf` judges the write, but with the factory's tree as the store, whose `workflows/` holds the agents its hires
 * name.
 * @param home The store's root folder.
 * @param name The templated factory's name.
 * @param workflow The workflow's name.
 */
export const factoryDraftOf = Effect.fn('factoryDraftOf')(function* (home: string, name: string, workflow: string) {
  const { factory } = yield* templatedOf(name, 'nemia apply -f workflow.yaml').pipe(Effect.provideService(StoreRoot, home));
  return factoryDraftIn(home, factory, workflow);
});

/**
 * Where a draft folder of the workflow `workflow`, read in the factory `factory` of the store `home`, looks for its agents and skills,
 * and the hires it is filled with, as a run of it in that factory would read it (`factoryFills`): each step the factory hires an agent
 * into read as if its file named that agent. A factory made from a template looks in its tree, as the store, whose `workflows/` holds the
 * agents its hires name, and in the repository `repo` — else its first, else its tree; any other in `repo` and `home`. What
 * `POST /api/workflows/read` reads a draft with under `?factory=`, and `factoryDraftOf` for a templated factory named.
 * @param home The store's root folder.
 * @param factory The factory: its name, its hires, its tree and its repositories.
 * @param workflow The workflow's name.
 * @param repo The repository the draft is read in; undefined: a templated factory's first, else its tree, and none for any other factory.
 */
export function factoryDraftIn(
  home: string,
  factory: Pick<Factory, 'name' | 'hires' | 'tree' | 'volumes'>,
  workflow: string,
  repo?: string,
) {
  const { fills } = factoryFills(home, factory, workflow);
  if (factory.tree === undefined) return { places: repo === undefined ? { home } : { repo, home }, fills };
  return { places: { repo: repo ?? workedOn(factory)[0] ?? factory.tree, home: factory.tree }, fills };
}

/** Where a write's folder looks for its agents and skills, and the hires it is filled with: for the place `factory`, `factoryWriteOf`. */
const writeJudgedOf = (where: Where, home: string) =>
  (where.from === 'factory' && where.factory !== undefined
    ? factoryWriteOf(home, where.factory, where.name)
    : Effect.succeed({ places: placesOf(where, home) })) satisfies Effect.Effect<
    { places: Places; fills?: Fills },
    Refusal
  > as Effect.Effect<{ places: Places; fills?: Fills }, Refusal>;

/**
 * The folder of yours a writer (`who`) names, `<home>/workflows/<name>`, or of a factory's tree, `<tree>/workflows/<name>`, as the
 * Workflow door's id: refused, as `Invalid`, for a place but those (`yoursOrRefused`), for a name no folder of yours has
 * (`workflowNameRefusal`), and for a folder that is no workflow's (`workflowDirAt`). Minted here, where a writer's folder is resolved,
 * rather than in `yoursOrRefused`, which resolves the holders of agents and skills too.
 */
const yoursWorkflowDir = Effect.fn('yoursWorkflowDir')(function* (
  who: string,
  { from = '', name, repo = '', factory }: Where,
  home: string,
) {
  const tree =
    from === 'factory' && factory !== undefined ? (yield* templatedOf(factory, who).pipe(Effect.provideService(StoreRoot, home))).tree : '';
  return yield* tried(() => {
    const yours = yoursOrRefused(who, 'workflows', from, name, repo, home, { factory, treeOf: () => tree });
    const badName = workflowNameRefusal(name);
    if (badName)
      throw new Invalid({
        message: `${who}: ${badName}`,
        details: { kind: 'Workflow', name, causes: [{ reason: workflowNameReason(name), field: 'name' }] },
      });
    return workflowDirAt(path.resolve(yours, name));
  });
});

/** The steps of a draft as the writer hands them, read by the command line off its draft folder and drafted by the builder. */
const StepDrafts = Schema.declare((u: unknown): u is (StepDraft | StepText)[] => Array.isArray(u));

/**
 * What `nemia apply -f workflow.yaml`'s handler takes: the place it writes (`from`, `yours` or `factory`, and the `factory`
 * whose tree), the folder's `name`, the repository it is judged on, the `version` it was read at, its steps (`draft`), its
 * WORKFLOW.md, and the other files the
 * draft folder carries (`files`, a script, a schema), each by its path and with its text; `whole` where they are the whole set of the
 * folder's other text files, as a Workflow's `spec.files` is, which the api sets and the command line's `--folder` never does; `dryRun`
 * where every check is made and nothing is written. A step of `draft` may be sent as its file's text (`StepText`).
 */
export const WorkflowWriteInput = Schema.Struct({
  from: Schema.String,
  name: Schema.String,
  factory: Schema.optionalKey(Schema.String),
  repo: Schema.optionalKey(Schema.String),
  version: Schema.optionalKey(Schema.String),
  draft: StepDrafts,
  page: Schema.optionalKey(Schema.String),
  files: Schema.optionalKey(Schema.Array(Schema.Struct({ path: Schema.String, text: Schema.String }))),
  whole: Schema.optionalKey(Schema.Boolean),
  dryRun: Schema.optionalKey(Schema.Boolean),
});
export type WorkflowWriteInput = typeof WorkflowWriteInput.Type;

/**
 * What `nemia delete workflows/<name>`'s handler takes: the place (`yours`), the folder's name, the `version` it was read at,
 * and the repository.
 */
export const WorkflowRemoveInput = Schema.Struct({
  from: Schema.String,
  name: Schema.String,
  version: Schema.optionalKey(Schema.String),
  repo: Schema.optionalKey(Schema.String),
  factory: Schema.optionalKey(Schema.String),
});
export type WorkflowRemoveInput = typeof WorkflowRemoveInput.Type;

/**
 * What `workflows step`'s handler takes: the workflow's name and folder (`dir`, as the api resolved it), the step, the repository its
 * agents and skills are looked for on, and the factory whose hires fill it.
 */
export const WorkflowStepInput = Schema.Struct({
  name: Schema.String,
  step: Schema.String,
  dir: Schema.String,
  repo: Schema.optionalKey(Schema.String),
  factory: Schema.optionalKey(Schema.String),
});
export type WorkflowStepInput = typeof WorkflowStepInput.Type;

/**
 * A folder of yours, `<home>/workflows/<name>`, or of the tree of the factory `--factory` names (the place `factory`), written from its
 * steps through the Workflow door, which judges the whole folder before a byte is written and checks it against the version it was read at
 * (`workflowVersionRefusal`): `draft`, the steps as JSON text, which the api reads off the client's `--folder`; `page`, the folder's
 * WORKFLOW.md where one is given; `files`, the other files the draft folder carries — a script, a schema — read off `--folder` too,
 * and a file the folder holds that the draft does not carry is left, but where `whole` says the files are the whole set of its other
 * text files, as the api's write of a Workflow's `spec.files` does: then a text file not carried is removed. Answers what was
 * written, and the version the folder is at now.
 */
export const WORKFLOWS_WRITE: Handled<WorkflowWritten & { version: string }, WorkflowWriteInput> = {
  input: WorkflowWriteInput,
  handler: ({ draft: steps, page, files, whole, version, dryRun, ...where }) =>
    Effect.flatMap(StoreRoot, (home) =>
      Effect.gen(function* () {
        const dir = yield* yoursWorkflowDir('nemia apply -f workflow.yaml', where, home);
        const { places, fills } = yield* writeJudgedOf(where, home);
        const carried: CarriedFile[] | undefined = files && files.map((f) => ({ ...f }));
        const door = yield* WorkflowDoor;
        const named = path.basename(dir);
        const held = version === undefined ? undefined : yield* workflowVersion(dir, places);
        yield* definitionJudged('Workflow', where.from === 'factory' ? where.factory : undefined, named, version, 'write');
        if (where.from === 'factory' && where.factory !== undefined) {
          yield* gateRolesJudged(where.factory, named, steps);
          yield* namedServersJudged(where.factory, { name: named, dir, steps, places, fills });
        }
        const written = yield* door.workflows.write(
          dir,
          {
            steps,
            ...(page !== undefined && { page }),
            ...(carried !== undefined && { files: carried }),
            ...(whole !== undefined && { whole }),
            ...(dryRun === true && { dryRun }),
          },
          held,
          places,
          fills,
        );
        if (dryRun === true) return { ...written, version: version ?? '' };
        yield* definitionsSwept();
        return {
          ...written,
          version: String(yield* definitionRevisionNow('Workflow', where.from === 'factory' ? where.factory : undefined, named)),
        };
      }),
    ),
};

/**
 * What still needs the workflow folder `dir`, one sentence each (`stillNeeded`): every run that froze no steps at its start and reads them
 * from the folder; every card queued to start on it, by its `workflow:` — the folder's name, which its factory finds it by, or an old
 * card's path read from the inbox — but one a record says was started, which the
 * tick never starts again; and every factory that attaches its name while none of its repositories has a workflow of that name, with its
 * hires into it. A run that froze its steps, a card not queued and a factory with a repository's workflow of the name go on without it.
 */
const usersOf = Effect.fn('usersOf')(function* (dir: string) {
  const home = yield* StoreRoot;
  const name = path.basename(dir);
  const runs = yield* runsKept(
    {},
    (run) => (run.stepsFiles === undefined && path.resolve(run.workflowDir) === dir ? [stillNeeded.run(run.id, dir)] : []),
    () => {},
  );
  const cards = (yield* readInbox())
    .filter(
      (card) =>
        card.queued?.place != null &&
        card.workflow !== null &&
        (card.workflow === name || path.resolve(inboxDir(home), card.workflow) === dir),
    )
    .map((card) => stillNeeded.card(card.name, dir));
  const factories = (yield* (yield* FactoryDoor).factories.listed()).flatMap((factory) => {
    if ('error' in factory || !factory.workflows.includes(name)) return [];
    if (workedOn(factory).some((repo) => isDirectory(path.join(repo, 'workflows', name)))) return [];
    const hires = Object.keys(factory.hires).filter((step) => step.startsWith(`${name}/`));
    return [stillNeeded.factory(factory.name, name, hires.sort())];
  });
  return [...runs, ...cards, ...factories];
});

/**
 * A folder of yours, `<home>/workflows/<name>`, removed whole through the Workflow door, checked first against the version it was read at
 * (`workflowVersionRefusal`). Refused, with nothing removed, while a run, a queued card or a factory still needs it (`usersOf`), each
 * named with the command that frees it.
 */
export const WORKFLOWS_REMOVE: Handled<WorkflowRemoved, WorkflowRemoveInput> = {
  input: WorkflowRemoveInput,
  handler: ({ version, ...where }) =>
    Effect.flatMap(StoreRoot, (home) =>
      Effect.gen(function* () {
        const dir = yield* yoursWorkflowDir('nemia delete workflows/<name>', where, home);
        const users = yield* usersOf(dir);
        const { places } = yield* writeJudgedOf(where, home);
        const door = yield* WorkflowDoor;
        const held = version === undefined ? undefined : yield* workflowVersion(dir, places);
        yield* definitionJudged('Workflow', undefined, path.basename(dir), version, 'remove');
        const removed = yield* door.workflows.remove(dir, held, users, places);
        yield* definitionsSwept();
        return removed;
      }),
    ),
};

/** Why a folder does not load, in the loader's words: what it was refused or died of. */
const unloaded = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** A folder loaded (`steps`), or why it does not load (`error`, the loader's words). */
export type FolderLoaded = { steps: StepSpec[] } | { error: string };

/**
 * Each folder of `dirs`, loaded as a start in `places` would load it, in `factory` with its hires and its rules where one is given
 * (`factoryFills`), by folder (`FolderLoaded`). The factory is given whole, not named, so one the store does not hold loads alike: a
 * template's render, read as a factory applied from it is.
 */
export const foldersLoaded = Effect.fn('foldersLoaded')(function* (
  dirs: readonly string[],
  places: Places,
  factory?: Pick<Factory, 'name' | 'hires' | 'tree'> & { volumes?: Factory['volumes'] },
) {
  const home = yield* StoreRoot;
  const door = yield* WorkflowDoor;
  const loads: Array<[string, FolderLoaded]> = [];
  for (const dir of dirs) {
    const read = Effect.flatMap(
      tried(() => workflowDirAt(path.resolve(dir))),
      (at) => door.workflows.read(at, places, factory && factoryFills(home, factory, path.basename(dir)).fills),
    );
    const loaded = yield* Effect.exit(read);
    loads.push([dir, Exit.isSuccess(loaded) ? { steps: loaded.value } : { error: unloaded(Cause.squash(loaded.cause)) }]);
  }
  return Object.fromEntries(loads);
});

/**
 * One step of the folder `dir`, the workflow `name`, loaded as a start would load it, in the factory named with its hires: the step, or
 * null where the folder has none of that name, and the names of the steps it has.
 */
export const WORKFLOWS_STEP: Command<{ step: StepSpec | null; steps: string[] }, WorkflowStepInput> = {
  name: 'workflows step',
  served: [{ endpoint: 'workflows.step' }],
  usage: '<from> <name> <step>',
  help: ['one step of a workflow folder, loaded'],
  spec: apiSpec(
    [
      { key: 'from', takes: 'required', kind: 'name' },
      { key: 'name', takes: 'required', kind: 'name' },
      { key: 'step', takes: 'required', kind: 'name' },
    ],
    ['dir', 'repo', 'factory'],
  ),
  writes: false,
  class: 'read',
  only: {
    side: 'api',
    why: "the board's page of a step reads it as the builder shows it, through the Workflow's `step` verb of `objects`' Api; at the command line a person reads the step's file",
  },
  input: WorkflowStepInput,
  handler: (where) =>
    Effect.flatMap(StoreRoot, (home) =>
      Effect.gen(function* () {
        const dir = yield* tried(() => workflowDirAt(path.resolve(where.dir)));
        const factory = yield* factoryOrNone(where.factory);
        const fills = yield* tried(() => factory && factoryFills(home, factory, where.name).fills);
        const door = yield* WorkflowDoor;
        const steps = yield* door.workflows.read(dir, placesOf(where, home), fills);
        return { step: steps.find((s) => s.name === where.step) ?? null, steps: steps.map((s) => s.name) };
      }),
    ),
  print: () => [],
};

/** The board's workflow entries, in the order the table lists them. */
export const WORKFLOW_ENTRIES: readonly (Command | Served)[] = [WORKFLOWS_STEP] as readonly (Command | Served)[];
