/**
 * The package's boundary, as a test rather than a sentence in the README (`docs/architecture.md` says the same rules in prose).
 *
 * **Every file is of one of five kinds, named below.** `PURE` files hold the judgement — `assess` in `tick/assess.ts`, the verdict in
 * `check.ts`, the format in `workflow.ts` and the folders it re-exports — and import no runtime, read no disk and spawn nothing, which is
 * what lets them be tested as data. `STORE` files are the I/O beneath the verbs: they import no runtime, never a verb and never
 * the client, and load as a tree with no cycle; only the client and the verbs beneath the CLI import them. `VERB` files use the
 * runtime through the client: `runner.ts`, the package's root, the verbs it re-exports, one feature each, and the CLI above them, which
 * parses, calls and prints, and so reaches the package through `runner.ts` and the format through `workflow.ts` alone — as each bin
 * reaches it through the CLI. The client and the verbs import one another with no cycle. `MODEL` files are a layer's declaration
 * of its entities as Effect Schemas, beside each context's glossary (`modelBreaks`): they import Effect, the objects' entry (`OBJECTS`),
 * other model files and pure files alone, and no pure file imports one but for its types alone (`TYPES_OF`), so the pure entries load
 * none. A file in `src/` or `bin/` that no kind names fails the suite: a new file is sorted when it is written.
 *
 * **A file in a feature folder takes its kind from its name** (`kindOf`): `<name>.store.ts` is a store, `<name>.verb.ts` a verb,
 * `<name>.model.ts` a model, any other `<name>.ts` pure, and every file under `src/cli/` is the CLI. A file at the root of `src` or in
 * `bin` is named in a list below. Tests beside the code (`*.test.ts`) are of no kind and are not read.
 *
 * **A pure file reaches nothing outside the process**: no disk, no process, no network (`http`, `https`, `net`), nothing of the machine
 * (`os`), bare or as `node:` (`IMPURE`), and it reads neither `process.env` nor `fetch` outside its comment lines (`globalsIn`).
 *
 * **A place's code stands beside the package, behind one door** (`placeBreaks`): a file under `place/<name>/` imports node's built-ins,
 * `effect`, the files of its own place, and what a place is (`PLACE_REACHES`, the files of `src/place/` that say it), and nothing else; and
 * of `src` and `bin`, one file alone imports a place's code, `PLACE_DOOR`, so every other file asks the place it is given.
 *
 * **The runtime is reached through one client**, `CLIENT`, `runtime-client.ts`: of the package's files, it alone imports agent-runtime,
 * a type included; every verb beneath the CLI imports it, or imports a verb that reaches it, and it imports no verb.
 * The runtime's vocabulary, `agent-runtime/vocabulary` (`VOCABULARY`), pure, is the one entry any file imports, a pure one included.
 *
 * Each rule is a pure function over a map of each file's imports, run first on planted sources it must refuse (`REFUSED`), so that none
 * passes by seeing nothing, and then on the package. A rule a session can re-break is a rule this suite refuses.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';
import { importsIn as erasedIn, resolved, specifiersIn, withoutComments } from 'test-kit/imports';
import { cycles } from 'test-kit/layout';

const PKG = path.join(import.meta.dirname, '..');

/** Judgement at the root of `src`: no runtime, no disk, no process, and no file of the other three kinds. */
const PURE = ['run', 'workflow'].map((f) => `src/${f}.ts`);

/**
 * The I/O beneath the verbs at the root of `src`: none, as every store sits in a feature folder under a `.store.ts` name. A store
 * imports no runtime, never a verb or the client, and loads as a tree (`STORE_BOTTOM`, `STORE_SHARED`).
 */
const STORE: readonly string[] = [];

/**
 * What uses the runtime at the root of `src` and in `bin`, through the client: the root, the verbs it re-exports, and the CLI
 * above them.
 */
const VERB = ['src/runner.ts', 'bin/nemia.ts', 'bin/wf.ts'];

/** The package's bins: `nemia`, and `nemia`, its alias. */
const BINS = ['bin/nemia.ts', 'bin/wf.ts'];

/** The CLI's folder: every file in it is a verb, and the CLI. */
const CLI_FOLDER = 'src/cli/';

/** The CLI's files, which reach the package through the root (`CLI_REACHES`, `BIN_REACHES`), never the client or the store. */
const isCli = (file: string) => BINS.includes(file) || file.startsWith(CLI_FOLDER);

/** The one file that imports agent-runtime. */
const CLIENT = 'src/runtime-client.ts';

type Kind = 'PURE' | 'STORE' | 'VERB' | 'CLIENT' | 'MODEL';

/** The folder of the printer and the whole diagram: every file in it is a model file. */
const MODEL_FOLDER = 'src/model/';

/** The kinds a file is named in: a root file by the lists above, a file in a folder by its name, and a test beside the code by none. */
function kindsOf(file: string) {
  const listed = Object.entries({ PURE, STORE, VERB, CLIENT: [CLIENT] })
    .filter(([, files]) => files.includes(file))
    .map(([kind]) => kind as Kind);
  if (listed.length || !/^src\/.+\/[^/]+\.ts$/.test(file) || file.endsWith('.test.ts')) return listed satisfies Kind[];
  if (file.startsWith(CLI_FOLDER) || file.endsWith('.verb.ts')) return ['VERB'] satisfies Kind[];
  if (file.endsWith('.model.ts')) return ['MODEL'] satisfies Kind[];
  return (file.endsWith('.store.ts') ? ['STORE'] : ['PURE']) satisfies Kind[];
}

/** The files of each kind among `sources`, each file of one kind. */
function kinds(sources: Sources) {
  const out: Record<Kind, string[]> = { PURE: [], STORE: [], VERB: [], CLIENT: [], MODEL: [] };
  for (const file of Object.keys(sources).sort()) {
    const of = kindsOf(file);
    if (of.length === 1) out[of[0]].push(file);
  }
  return out satisfies Record<Kind, string[]>;
}

/** The verbs beneath the CLI: each reaches the client, and they and the client alone import the store. */
const beneathCli = (sources: Sources) => kinds(sources).VERB.filter((f) => !isCli(f)) satisfies string[];

/**
 * The bottom of the store's tree: they import no store file but the pace (the keyspace's tables, its shared write, are a part of the
 * keyspace and imported by it alone; the run store and a folder run's place are over `store-files/`'s paths and a run's files). Among them
 * the walk of a folder's markdown files (`frontmatter/markdown.store.ts`), and the three mechanics every store may use, a file written
 * whole (`whole-file.store.ts`), whether a process is there (`alive.store.ts`) and what the store's writes wake (`pace.store.ts`).
 */
const STORE_BOTTOM = [
  'src/record/places.store.ts',
  'src/store-files/paths.store.ts',
  'src/frozen/files.store.ts',
  'src/skills/read.store.ts',
  'src/skills/listed.store.ts',
  'src/frontmatter/markdown.store.ts',
  'src/real-path/real-path.store.ts',
  'src/meter/tally.store.ts',
  'src/config/config.store.ts',
  'src/whole-file/whole-file.store.ts',
  'src/process/alive.store.ts',
  'src/pace/pace.store.ts',
  'src/keyspace/keyspace.store.ts',
  'src/keyspace/former-records.store.ts',
  'src/keyspace/unconverted-runs.store.ts',
  'src/keyspace/tables.store.ts',
  'src/keyspace/schema.store.ts',
  'src/keyspace/deletions.store.ts',
  'src/keyspace/folder-retention.store.ts',
  'src/keyspace/strays-table.store.ts',
  'src/keyspace/journals-imported.store.ts',
  'src/keyspace/runs-converted.store.ts',
  'src/keyspace/read-indexes.store.ts',
  'src/keyspace/daemon-state.store.ts',
  'src/keyspace/chat-tables.store.ts',
  'src/keyspace/last-pass.store.ts',
  'src/keyspace/state-files.store.ts',
];

/** A migration that moves records of other stores: a part of the keyspace, imported by it alone, and over the stores of those records. */
const MIGRATION = 'src/keyspace/headers-moved.store.ts';

/**
 * The store files another store file may import, each with the store files it may import itself: the bottom, the skills read
 * (`skills/read.store.ts`) among it, then the agents read on it with a person's custom instructions (`agents/read.store.ts`), the folders
 * on both (`folder.store.ts`), the run store on them and the store's pause on the bottom, the schedules' cron and tries on the run store, a
 * templated factory's tree, base and status on it (`applied.store.ts`), a factory's card triggers on that
 * (`card-triggers.store.ts`), the factories on the run store and both, and the run store's files
 * on them and on the configuration (`record/files.store.ts`, whose `keptRuns` reads `WF_VERIFY_REST`), the door's pattern on the store's
 * root (`door.store.ts`) and each door on it and the stores it is over — the Run door on its records in the keyspace
 * (`runs/records.store.ts`, on the pattern, the keyspace, the pause, the run store and its files, and on the
 * deletes of factories, which start no run), a factory's delete on the runs' rows and the files kept (`deletion.store.ts`), the Factory
 * door on that, on the factories and a factory's rules and servers, each on the run store, and its folder whole (`folder.store.ts`, on no
 * store file), the Workflow door on the folders, their versions (`version.store.ts`, on the skills read and the Agent and Skill doors it
 * reads a folder's agents and skills through), the folder written and the Agent and Skill doors it finds a workflow's agents and skills
 * through, and the Template door on the pattern alone, a template being a folder outside the store, the Card door on the pattern
 * and the keyspace, which looks for the records a release of before left as files (`former-records.store.ts`, on none) and the runs it left
 * unconverted (`unconverted-runs.store.ts`, on those and the store's paths), the Feed door on the pattern beside the feed's own two, and
 * the Subscription door on the pattern, the feed's file, the run store, the tally and the keyspace — what a place is and how its processes
 * are stopped, on no store file (`place.store.ts`),
 * then a step's workspace, cut by the place, a workflow folder written on the run store, the two reads, the folders and the factories, and
 * where a run looks and a place's workflow folders (`lookup.store.ts`) on the run store and the skills read; what a branch changed, as the
 * place says, on the place (`changes.store.ts`), a step's own agent read for a hire (`own-agent.store.ts`), on no store file, and where the
 * branches stood on the run store and the place (`standing.store.ts`), and a run's result branches (`branches.store.ts`). And
 * the feed's file on the run store and the tally (`feed.store.ts`), whose one schema for a
 * line of it the deliverer's file decodes a kept digest with, so the two cannot drift; and the releases' folders, on no store file
 * (`release.store.ts`), which an archive's download and the store's floor are kept beside (`archive.store.ts`); and the skills a factory's
 * steps and agents name (`fills.store.ts`), on the skills read and the folders, which the definition index numbers; and the library's
 * files, a factory's adds among them (`library.store.ts`, on the run store, a factory's servers and its list of skills), whose adds the
 * definition index numbers too; and the files a step hands over (`artifacts.store.ts`, on the run store and the place) and how each is
 * served (`resource/files.store.ts`, on the run store), which the pairs of a closeout's pictures are read off (`file-before.store.ts`);
 * and the packed journals of settled tasks (`packs.store.ts`, on the keyspace), which the rows layer reads with a task's rows; and the
 * migration that takes the headers out of a store of before (`headers-moved.store.ts`), on the stores of each record that held one, none of
 * which opens the keyspace, the one that ends the journals' import beside it (`journals-imported.store.ts`) and the one that
 * makes the daemon's own files rows (`daemon-state.store.ts`), the one that makes Nemia's chat rows (`chat-tables.store.ts`) and the one
 * that makes rows of what the last pass left (`last-pass.store.ts`), which take from it whose store is
 * opened and share their steps (`state-files.store.ts`), and the headers it let go of
 * (`headers-dropped.store.ts`, on the library's files). No other
 * store file is imported by another but the layer's reader of what runs froze, now and in the layout of before
 * (`store-files/frozen-files.store.ts`, on the frozen folders' files, the skills a folder lists and the kept paths), so the tree has no
 * cycle; outside the store, the client and the verbs beneath the CLI alone import them.
 */
const STORE_SHARED: Record<string, readonly string[]> = {
  'src/record/places.store.ts': ['src/store-files/run-files.store.ts'],
  'src/store-files/paths.store.ts': [],
  'src/store-files/products.store.ts': [
    'src/door/door.store.ts',
    'src/keyspace/keyspace.store.ts',
    'src/runs/marks.store.ts',
    'src/runs/rows.store.ts',
    'src/store-files/folders.store.ts',
    'src/store-files/paths.store.ts',
    'src/store-files/product-list.store.ts',
    'src/store-files/products-gone.store.ts',
    'src/store-files/strays.store.ts',
  ],
  'src/store-files/products-gone.store.ts': [
    'src/keyspace/keyspace.store.ts',
    'src/runs/rows.store.ts',
    'src/store-files/folders.store.ts',
    'src/store-files/product-list.store.ts',
  ],
  'src/store-files/folders.store.ts': [
    'src/keyspace/keyspace.store.ts',
    'src/runs/marks.store.ts',
    'src/runs/rows.store.ts',
    'src/store-files/paths.store.ts',
  ],
  'src/store-files/product-list.store.ts': ['src/runs/rows.store.ts'],
  'src/store-files/strays.store.ts': [
    'src/feed/feed.store.ts',
    'src/keyspace/keyspace.store.ts',
    'src/runs/marks.store.ts',
    'src/runs/rows.store.ts',
    'src/store-files/folders.store.ts',
    'src/store-files/paths.store.ts',
  ],
  'src/store-files/imported-folder.store.ts': [
    'src/config/root.store.ts',
    'src/feed/feed.store.ts',
    'src/file-reads/file-reads.store.ts',
    'src/keyspace/keyspace.store.ts',
    'src/store-files/paths.store.ts',
  ],
  'src/store-files/upload-files.store.ts': ['src/store-files/paths.store.ts', 'src/whole-file/whole-file.store.ts'],
  'src/store-files/uploads.store.ts': ['src/door/door.store.ts', 'src/keyspace/keyspace.store.ts', 'src/store-files/upload-files.store.ts'],
  'src/store-files/step-files.store.ts': ['src/store-files/paths.store.ts'],
  'src/store-files/run-files.store.ts': [
    'src/frontmatter/markdown.store.ts',
    'src/real-path/real-path.store.ts',
    'src/store-files/paths.store.ts',
    'src/whole-file/whole-file.store.ts',
  ],
  'src/store-files/frozen-files.store.ts': ['src/frozen/files.store.ts', 'src/skills/listed.store.ts', 'src/store-files/paths.store.ts'],
  'src/frozen/files.store.ts': [],
  'src/skills/read.store.ts': [],
  'src/skills/listed.store.ts': [],
  'src/frontmatter/markdown.store.ts': [],
  'src/real-path/real-path.store.ts': [],
  'src/skills/skill-list.store.ts': ['src/record/record.store.ts', 'src/whole-file/whole-file.store.ts', 'src/skills/read.store.ts'],
  'src/library/library.store.ts': [
    'src/record/record.store.ts',
    'src/whole-file/whole-file.store.ts',
    'src/factory/servers/servers.store.ts',
    'src/skills/skill-list.store.ts',
  ],
  'src/meter/tally.store.ts': [],
  'src/config/config.store.ts': [],
  'src/whole-file/whole-file.store.ts': [],
  'src/process/alive.store.ts': [],
  'src/pace/pace.store.ts': [],
  'src/keyspace/keyspace.store.ts': [
    'src/keyspace/tables.store.ts',
    'src/keyspace/access-tables.store.ts',
    'src/keyspace/schema.store.ts',
    'src/keyspace/former-records.store.ts',
    'src/keyspace/unconverted-runs.store.ts',
    MIGRATION,
    'src/pace/pace.store.ts',
  ],
  'src/keyspace/former-records.store.ts': [],
  'src/keyspace/unconverted-runs.store.ts': ['src/keyspace/former-records.store.ts', 'src/store-files/paths.store.ts'],
  'src/keyspace/tables.store.ts': [],
  'src/keyspace/schema.store.ts': [
    MIGRATION,
    'src/keyspace/deletions.store.ts',
    'src/keyspace/folder-retention.store.ts',
    'src/keyspace/strays-table.store.ts',
    'src/keyspace/journals-imported.store.ts',
    'src/keyspace/runs-converted.store.ts',
    'src/keyspace/read-indexes.store.ts',
    'src/keyspace/daemon-state.store.ts',
    'src/keyspace/chat-tables.store.ts',
    'src/keyspace/last-pass.store.ts',
  ],
  'src/keyspace/deletions.store.ts': [],
  'src/keyspace/folder-retention.store.ts': [],
  'src/keyspace/strays-table.store.ts': [],
  'src/keyspace/journals-imported.store.ts': [MIGRATION],
  'src/keyspace/runs-converted.store.ts': [],
  'src/keyspace/read-indexes.store.ts': [],
  'src/keyspace/daemon-state.store.ts': [MIGRATION, 'src/keyspace/state-files.store.ts'],
  'src/keyspace/chat-tables.store.ts': [MIGRATION, 'src/keyspace/state-files.store.ts'],
  'src/keyspace/last-pass.store.ts': [MIGRATION, 'src/keyspace/state-files.store.ts'],
  'src/keyspace/state-files.store.ts': [],
  [MIGRATION]: [
    'src/factory/servers/servers.store.ts',
    'src/library/headers-dropped.store.ts',
    'src/library/library.store.ts',
    'src/secret/secret.store.ts',
    'src/store-files/upload-files.store.ts',
    'src/task-events/packs.store.ts',
    'src/whole-file/whole-file.store.ts',
  ],
  'src/library/headers-dropped.store.ts': [
    'src/library/library.store.ts',
    'src/record/record.store.ts',
    'src/whole-file/whole-file.store.ts',
  ],
  'src/keyspace/access-tables.store.ts': [],
  'src/keyspace/rows.store.ts': ['src/keyspace/keyspace.store.ts'],
  'src/task-events/packs.store.ts': ['src/keyspace/keyspace.store.ts'],
  'src/config/root.store.ts': ['src/config/config.store.ts'],
  'src/agents/read.store.ts': ['src/skills/read.store.ts'],
  'src/folder/folder.store.ts': ['src/agents/read.store.ts', 'src/skills/read.store.ts'],
  'src/record/record.store.ts': [...STORE_BOTTOM, 'src/folder/folder.store.ts'],
  'src/pause/pause.store.ts': STORE_BOTTOM,
  'src/factory/schedule/schedule.store.ts': ['src/keyspace/keyspace.store.ts'],
  'src/factory/applied/applied.store.ts': ['src/record/record.store.ts', 'src/whole-file/whole-file.store.ts'],
  'src/factory/trigger/card-triggers.store.ts': ['src/factory/applied/applied.store.ts'],
  'src/factory/wiring/own-agent.store.ts': [],
  'src/factory/factory.store.ts': [
    'src/record/record.store.ts',
    'src/factory/schedule/schedule.store.ts',
    'src/factory/applied/applied.store.ts',
    'src/factory/wiring/own-agent.store.ts',
    'src/whole-file/whole-file.store.ts',
  ],
  'src/record/files.store.ts': [
    'src/record/record.store.ts',
    'src/pause/pause.store.ts',
    'src/config/config.store.ts',
    'src/whole-file/whole-file.store.ts',
  ],
  'src/place/place.store.ts': [],
  'src/workspace/worktree.store.ts': [
    'src/store-files/run-files.store.ts',
    'src/record/record.store.ts',
    'src/record/places.store.ts',
    'src/store-files/paths.store.ts',
    'src/meter/tally.store.ts',
    'src/place/place.store.ts',
  ],
  'src/folder/write.store.ts': [
    'src/record/record.store.ts',
    'src/agents/read.store.ts',
    'src/skills/read.store.ts',
    'src/folder/folder.store.ts',
    'src/folder/known.store.ts',
    'src/harness/models.store.ts',
  ],
  'src/folder/lookup.store.ts': ['src/record/record.store.ts', 'src/skills/read.store.ts'],
  'src/branches/branches.store.ts': [
    'src/meter/tally.store.ts',
    'src/record/files.store.ts',
    'src/record/record.store.ts',
    'src/workspace/worktree.store.ts',
  ],
  'src/branches/changes.store.ts': ['src/place/place.store.ts'],
  'src/feed/feed.store.ts': ['src/door/door.store.ts', 'src/keyspace/keyspace.store.ts'],
  'src/setup/brought-back.store.ts': ['src/runs/runs.store.ts'],
  'src/standing/standing.store.ts': ['src/keyspace/keyspace.store.ts'],
  'src/door/door.store.ts': ['src/config/root.store.ts'],
  'src/runs/duties.store.ts': ['src/keyspace/keyspace.store.ts', 'src/runs/marks.store.ts', 'src/runs/rows.store.ts'],
  'src/runs/events.store.ts': [
    'src/feed/feed.store.ts',
    'src/keyspace/keyspace.store.ts',
    'src/runs/marks.store.ts',
    'src/runs/rows.store.ts',
  ],
  'src/runs/marks.store.ts': [
    'src/door/door.store.ts',
    'src/keyspace/keyspace.store.ts',
    'src/pause/pause.store.ts',
    'src/record/files.store.ts',
    'src/record/record.store.ts',
    'src/runs/duties.store.ts',
    'src/runs/events.store.ts',
    'src/runs/rows.store.ts',
    'src/store-files/paths.store.ts',
    'src/store-files/products.store.ts',
    'src/task-events/task-events.store.ts',
  ],
  'src/keyspace/labels.store.ts': ['src/keyspace/keyspace.store.ts'],
  'src/runs/asks-beside.store.ts': ['src/runs/rows.store.ts'],
  'src/runs/rows.store.ts': ['src/keyspace/keyspace.store.ts'],
  'src/runs/kept-runs.store.ts': ['src/keyspace/keyspace.store.ts'],
  'src/run-status/asks-moved.store.ts': [
    'src/config/root.store.ts',
    'src/keyspace/keyspace.store.ts',
    'src/run-status/run-status.store.ts',
    'src/runs/asks-beside.store.ts',
  ],
  'src/run-status/run-status.store.ts': [
    'src/config/root.store.ts',
    'src/keyspace/keyspace.store.ts',
    'src/keyspace/labels.store.ts',
    'src/runs/asks-beside.store.ts',
    'src/runs/rows.store.ts',
  ],
  'src/runs/records.store.ts': [
    'src/store-files/run-files.store.ts',
    'src/config/config.store.ts',
    'src/runs/kept-runs.store.ts',
    'src/door/door.store.ts',
    'src/factory/deletion/deletion.store.ts',
    'src/frozen/steps.store.ts',
    'src/keyspace/keyspace.store.ts',
    'src/pause/pause.store.ts',
    'src/record/files.store.ts',
    'src/record/record.store.ts',
    'src/runs/claims.store.ts',
    'src/runs/duties.store.ts',
    'src/runs/events.store.ts',
    'src/runs/marks.store.ts',
    'src/runs/rows.store.ts',
    'src/runs/run-lists.store.ts',
    'src/runs/run-pages.store.ts',
    'src/runs/tries.store.ts',
    'src/store-files/paths.store.ts',
    'src/store-files/products-gone.store.ts',
  ],
  'src/runs/claims.store.ts': [
    'src/door/door.store.ts',
    'src/keyspace/keyspace.store.ts',
    'src/runs/marks.store.ts',
    'src/runs/rows.store.ts',
  ],
  'src/frozen/steps.store.ts': ['src/frozen/files.store.ts', 'src/store-files/frozen-files.store.ts'],
  'src/runs/runs.store.ts': [
    'src/door/door.store.ts',
    'src/door/repository.store.ts',
    'src/keyspace/keyspace.store.ts',
    'src/runs/records.store.ts',
  ],
  'src/door/repository.store.ts': ['src/keyspace/keyspace.store.ts'],
  'src/runs/run-pages.store.ts': ['src/door/repository.store.ts', 'src/runs/marks.store.ts', 'src/runs/runs.store.ts'],
  'src/factory/rules/rules.store.ts': ['src/record/record.store.ts'],
  'src/factory/servers/servers.store.ts': ['src/record/record.store.ts', 'src/whole-file/whole-file.store.ts'],
  'src/factory/home/home.store.ts': ['src/file-reads/file-reads.store.ts'],
  'src/factory/door/factories.store.ts': [
    'src/factory/home/home.store.ts',
    'src/door/door.store.ts',
    'src/factory/factory.store.ts',
    'src/factory/rules/rules.store.ts',
    'src/factory/servers/servers.store.ts',
    'src/factory/instruction.store.ts',
    'src/factory/door/folder.store.ts',
    'src/config/root.store.ts',
    'src/factory/door/records.store.ts',
    'src/factory/door/layer.store.ts',
    'src/audit/ledger.store.ts',
  ],
  'src/factory/door/layer.store.ts': [
    'src/factory/factory.store.ts',
    'src/factory/door/retention.store.ts',
    'src/factory/door/folder.store.ts',
    'src/factory/rules/rules.store.ts',
    'src/factory/instruction.store.ts',
    'src/factory/applied/applied.store.ts',
    'src/factory/deletion/deletion.store.ts',
  ],
  'src/factory/deletion/deletion.store.ts': [
    'src/keyspace/keyspace.store.ts',
    'src/keyspace/rows.store.ts',
    'src/runs/rows.store.ts',
    'src/store-files/products-gone.store.ts',
  ],
  'src/factory/instruction.store.ts': ['src/record/record.store.ts'],
  'src/factory/own-instruction.store.ts': ['src/factory/door/factories.store.ts'],
  'src/factory/door/folder.store.ts': [],
  'src/folder/known.store.ts': ['src/factory/door/factories.store.ts'],
  'src/factory/door/records.store.ts': [
    'src/door/door.store.ts',
    'src/keyspace/keyspace.store.ts',
    'src/factory/factory.store.ts',
    'src/factory/servers/servers.store.ts',
    'src/factory/applied/applied.store.ts',
    'src/factory/door/layer.store.ts',
    'src/factory/door/access.store.ts',
    'src/factory/door/retention.store.ts',
    'src/runs/rows.store.ts',
    'src/skills/skill-list.store.ts',
    'src/factory/deletion/deletion.store.ts',
    'src/store-files/products-gone.store.ts',
  ],
  'src/factory/door/retention.store.ts': [],
  'src/factory/door/access.store.ts': ['src/record/record.store.ts'],
  'src/cards/cards.store.ts': [
    'src/store-files/paths.store.ts',
    'src/store-files/run-files.store.ts',
    'src/door/door.store.ts',
    'src/keyspace/keyspace.store.ts',
    'src/keyspace/labels.store.ts',
    'src/keyspace/rows.store.ts',
  ],
  'src/folder/version.store.ts': [
    'src/door/door.store.ts',
    'src/skills/read.store.ts',
    'src/agents/agent-door.store.ts',
    'src/skills/skill-door.store.ts',
  ],
  'src/workflows/workflows.store.ts': [
    'src/door/door.store.ts',
    'src/folder/folder.store.ts',
    'src/folder/version.store.ts',
    'src/folder/write.store.ts',
    'src/skills/read.store.ts',
    'src/agents/agent-door.store.ts',
    'src/skills/skill-door.store.ts',
    'src/folder/known.store.ts',
    'src/harness/models.store.ts',
    'src/audit/ledger.store.ts',
  ],
  'src/template/door/templates.store.ts': ['src/door/door.store.ts'],
  'src/subscription/subscription.store.ts': [
    'src/record/record.store.ts',
    'src/meter/tally.store.ts',
    'src/feed/feed.store.ts',
    'src/door/door.store.ts',
    'src/keyspace/keyspace.store.ts',
    'src/keyspace/rows.store.ts',
    'src/keyspace/tables.store.ts',
  ],
  'src/skills/skills.store.ts': [
    'src/skills/read.store.ts',
    'src/folder/write.store.ts',
    'src/whole-file/whole-file.store.ts',
    'src/folder/known.store.ts',
  ],
  'src/skills/skill-door.store.ts': [
    'src/door/door.store.ts',
    'src/skills/read.store.ts',
    'src/skills/skills.store.ts',
    'src/folder/known.store.ts',
    'src/audit/ledger.store.ts',
  ],
  'src/agents/agent-door.store.ts': [
    'src/door/door.store.ts',
    'src/agents/read.store.ts',
    'src/agents/agents.store.ts',
    'src/custom/custom.store.ts',
    'src/skills/read.store.ts',
    'src/folder/known.store.ts',
    'src/audit/ledger.store.ts',
  ],
  'src/agents/agent-memory.store.ts': [
    'src/agents/agent-door.store.ts',
    'src/custom/custom.store.ts',
    'src/agents/read.store.ts',
    'src/skills/read.store.ts',
  ],
  'src/script/script.store.ts': [],
  'src/proposal/proposal.store.ts': [
    'src/door/door.store.ts',
    'src/feed/feed.store.ts',
    'src/record/record.store.ts',
    'src/keyspace/keyspace.store.ts',
    'src/store-files/uploads.store.ts',
  ],
  'src/role/role.store.ts': [
    'src/door/door.store.ts',
    'src/record/record.store.ts',
    'src/keyspace/keyspace.store.ts',
    'src/keyspace/access-tables.store.ts',
  ],
  'src/role/role-ref.store.ts': ['src/role/role.store.ts'],
  'src/role/tree-access.store.ts': [],
  'src/role/ungranted.store.ts': ['src/door/door.store.ts', 'src/keyspace/keyspace.store.ts'],
  'src/audit/audit.store.ts': ['src/door/door.store.ts', 'src/keyspace/keyspace.store.ts', 'src/role/role.store.ts'],
  'src/audit/ledger.store.ts': ['src/keyspace/keyspace.store.ts', 'src/audit/audit.store.ts'],
  'src/release/release.store.ts': [],
  'src/roster/fills.store.ts': ['src/skills/read.store.ts', 'src/folder/lookup.store.ts', 'src/folder/folder.store.ts'],
  'src/harness/models.store.ts': [],
  'src/artifacts/artifacts.store.ts': [
    'src/record/record.store.ts',
    'src/store-files/paths.store.ts',
    'src/store-files/step-files.store.ts',
    'src/branches/changes.store.ts',
    'src/place/place.store.ts',
  ],
  'src/resource/files.store.ts': ['src/record/record.store.ts', 'src/store-files/paths.store.ts'],
  'src/secret/secret.store.ts': ['src/door/door.store.ts', 'src/pace/pace.store.ts', 'src/whole-file/whole-file.store.ts'],
};

/**
 * The doors' memory stand-ins: store files no file of `src` imports, only a test, so the shipped program never holds its runs in
 * memory.
 */
const STAND_INS: readonly string[] = [
  'src/runs/memory.store.ts',
  'src/runs/planted.store.ts',
  'src/factory/door/memory.store.ts',
  'src/cards/memory.store.ts',
  'src/workflows/memory.store.ts',
  'src/template/door/memory.store.ts',
  'src/subscription/memory.store.ts',
  'src/feed/memory.store.ts',
  'src/skills/skill-memory.store.ts',
  'src/agents/agent-memory.store.ts',
  'src/proposal/memory.store.ts',
  'src/store-files/uploads-memory.store.ts',
  'src/role/memory.store.ts',
  'src/audit/memory.store.ts',
];

/** The package's files the CLI may import, beside the files of its own folder. */
const CLI_REACHES = ['src/runner.ts', 'src/workflow.ts'];

/** What the exit file may import besides: a refusal's ways out, pure, since a bin prints them before the package loads. */
const EXIT_REACHES = ['src/fixes/index.ts'];

/** The package's files a bin may import: the CLI, and what it exits with, imported before the package loads. */
const BIN_REACHES = ['src/cli/main.ts', 'src/cli/exit.ts'];

/** The node modules a pure file never imports, bare or as `node:`: the disk, a process, the network and the machine. */
const IMPURE = ['fs', 'fs/promises', 'child_process', 'http', 'https', 'net', 'os'].flatMap((m) => [m, `node:${m}`]);

/** The globals a pure file never reads, named in its sources as a module is: the environment and the network. */
const IMPURE_GLOBALS = ['global:process.env', 'global:fetch'];

type Sources = Record<string, readonly string[]>;

/** Every module a piece of source names: imports and re-exports, type-only included, and a whole `import()`. */
const importsIn = (text: string) => specifiersIn(text, { calls: ['import'], closed: true }) satisfies string[];

/** `process.env` however a file reaches it: read off `process`, by `['env']`, or destructured from it (`const { env } = process`). */
const PROCESS_ENV = /\bprocess\s*(?:\.\s*env\b|\[\s*['"`]env['"`]\s*\])|\{[^}]*\benv\b[^}]*\}\s*=\s*(?:globalThis\s*\.\s*)?process\b/;

/**
 * The global `fetch` however a file reaches it: called, passed, aliased, destructured or typed off; never a method of another object
 * (`client.fetch`), a longer name (`prefetch`, `sec-fetch-site`), a quoted word or an object's key (`{ fetch: x }`).
 */
const FETCH = /(?:^|[^.\w$'"`-])fetch(?![\w$-])(?!\s*:)|\bglobalThis\s*\.\s*fetch\b/m;

/** The impure globals a piece of source reads outside its comment lines, each as `IMPURE_GLOBALS` names it. */
function globalsIn(text: string) {
  const code = withoutComments(text);
  const found: string[] = [];
  if (PROCESS_ENV.test(code)) found.push('global:process.env');
  if (FETCH.test(code)) found.push('global:fetch');
  return found satisfies string[];
}

/** A relative module as the package path it names (`../runner.ts` in `src/cli/main.ts` is `src/runner.ts`); any other as written. */
const packagePath = (file: string, mod: string) => resolved(file, mod) ?? mod;

/** Each source file's imports, resolved, and the impure globals it reads: `src/` and `bin/`, every `.ts`. */
/**
 * A model file a pure file imports for its types alone, as the scan names it: erased as the file loads, it loads no Effect, so a pure
 * file may name the model's types by it (record.ts's `Run`, the model's encoded run) and the pure rules do not count it.
 */
const TYPES_OF = 'types:';

/** The modules `file` names, a model file a pure file imports for its types alone named under `TYPES_OF`. */
function modulesOf(file: string, text: string) {
  const valued = new Set(
    erasedIn(text)
      .filter((i) => !i.typeOnly)
      .map((i) => i.spec),
  );
  const erased = (m: string) => kindsOf(file)[0] === 'PURE' && m.endsWith('.model.ts') && !valued.has(m);
  return importsIn(text).map((m) => (erased(m) ? `${TYPES_OF}${packagePath(file, m)}` : packagePath(file, m))) satisfies string[];
}

function sourcesOf(texts: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(texts).map(([file, text]) => [file, [...modulesOf(file, text), ...globalsIn(text)]]),
  ) satisfies Sources;
}

let scanned: Sources | undefined;

/**
 * Every `.ts` under `src` and `bin`, in folders too, but the tests beside the code: read and scanned once for the whole file, and
 * each call given its own copy, its lists too, so a test that changes one changes no other's.
 */
const packageSources = () =>
  Object.fromEntries(
    Object.entries(
      (scanned ??= sourcesOf(
        Object.fromEntries(
          ['src', 'bin'].flatMap((dir) =>
            fs
              .readdirSync(path.join(PKG, dir), { recursive: true, encoding: 'utf8' })
              .map((f) => `${dir}/${f.split(path.sep).join('/')}`)
              .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
              .map((f) => [f, fs.readFileSync(path.join(PKG, f), 'utf8')]),
          ),
        ),
      )),
    ).map(([file, imports]) => [file, [...imports]]),
  ) satisfies Sources;

/** The runtime's pure door to its vocabulary, which any file may import: by that exact name, and no subpath of it. */
const VOCABULARY = 'agent-runtime/vocabulary';

/** The runtime by any entry but its vocabulary (`VOCABULARY`): what the client alone imports. */
const isRuntime = (m: string) => m !== VOCABULARY && (m === 'agent-runtime' || m.startsWith('agent-runtime/'));

/**
 * Effect, by any subpath. A pure file takes what a store file decoded, and the api loads `agent-orchestrator/run` and
 * `agent-orchestrator/workflow`, which are pure and load no Effect but the modules `PURE_EFFECT` names: a schema lives beside the
 * read it decodes.
 */
const isEffect = (m: string) => m === 'effect' || m.startsWith('effect/') || m.startsWith('@effect/');

/**
 * The modules of Effect a pure file may import, each by that exact name: `effect/Data`, for the tagged refusals' `TaggedError`
 * (`src/refusal/refusal.ts`), and `effect/Predicate`, for Effect's own guards (`isObject`) in place of hand-written ones. Neither
 * loads Effect's runtime: Predicate imports only Effect's Function module, and its HKT and Types modules as types.
 */
const PURE_EFFECT: readonly string[] = ['effect/Data', 'effect/Predicate'];

/** Every file is of exactly one kind, and every file a kind names is there. */
function unsorted(sources: Sources) {
  const out: string[] = [];
  for (const file of Object.keys(sources).sort()) {
    const of = kindsOf(file);
    if (!of.length)
      out.push(
        `${file} is of no kind: put it in a feature folder under a name that says its kind, or name it in PURE, STORE, VERB or CLIENT in test/boundary.test.ts`,
      );
    if (of.length > 1) out.push(`${file} is named in ${of.join(' and ')}: a file is of one kind`);
  }
  for (const [kind, files] of Object.entries({ PURE, STORE, VERB, CLIENT: [CLIENT] }))
    for (const file of files) if (!(file in sources)) out.push(`${kind} names ${file}, which is not there`);
  return out satisfies string[];
}

/**
 * A pure file imports no runtime, no disk, no process, no network, nothing of the machine, no Effect but the modules `PURE_EFFECT`
 * names, and no store, verb, client or model file, and reads neither the environment nor `fetch`.
 */
function impurities(sources: Sources) {
  const of = kinds(sources);
  return of.PURE.flatMap((file) =>
    (sources[file] ?? [])
      .filter(
        (m) =>
          isRuntime(m) ||
          (isEffect(m) && !PURE_EFFECT.includes(m)) ||
          IMPURE.includes(m) ||
          IMPURE_GLOBALS.includes(m) ||
          of.STORE.includes(m) ||
          of.VERB.includes(m) ||
          of.MODEL.includes(m) ||
          m === CLIENT,
      )
      .map((m) => `${file} is pure and imports ${m}`),
  ) satisfies string[];
}

/**
 * The objects' one entry (`packages/objects`), the Schemas every layer above the runtime shares: a model file re-exports what it
 * declares of them from here, by this exact name, never a path into the package.
 */
const OBJECTS = 'objects';

/**
 * A model file imports Effect (any of its modules), the objects' entry (`OBJECTS`), other model files and pure files, and nothing
 * else — no store, verb or client file, no runtime, no node module, no global of the process — so a model is a declaration a
 * door adopts, never a door itself; and `src/model/` holds model files alone.
 */
function modelBreaks(sources: Sources) {
  const of = kinds(sources);
  const out = of.MODEL.flatMap((file) =>
    (sources[file] ?? [])
      .filter((m) => !isEffect(m) && m !== OBJECTS && !of.MODEL.includes(m) && !of.PURE.includes(m))
      .map((m) => `${file} is a model file and imports ${m}: a model imports effect, ${OBJECTS}, other model files and pure files alone`),
  );
  for (const file of Object.keys(sources).sort())
    if (file.startsWith(MODEL_FOLDER) && kindsOf(file)[0] !== 'MODEL')
      out.push(
        `${file} is in ${MODEL_FOLDER}, which holds model files alone: name it <name>.model.ts, or put it beside the feature it serves`,
      );
  return out satisfies string[];
}

/**
 * A store file imports no runtime, no verb and not the client, and store files import each other only as the tree has it; outside
 * the store, only the client and the verbs beneath the CLI import a store file — never a bin or a file of `src/cli/`, which
 * reach the package through the root — and some one of them imports each, or a door does: a store a door is over is its files layer's,
 * read and written through it alone (a door's store file being one that imports `DOOR`).
 */
/** The door every door of the store is made by (`doorOf`). */
const DOOR = 'src/door/door.store.ts';

/**
 * What a reading request takes from the disk (`fileReads`), which any store file reads through, as it would `node:fs`: it stands
 * beneath the whole tree, on the configuration alone, so the configuration is the one store file that does not import it.
 */
const READS = 'src/file-reads/file-reads.store.ts';
const READS_ON = 'src/config/config.store.ts';

function treeBreaks(sources: Sources) {
  const { STORE: stores, VERB: verbs } = kinds(sources);
  const beneath = beneathCli(sources);
  const out: string[] = [];
  for (const file of stores) {
    for (const m of sources[file] ?? []) {
      if (isRuntime(m)) out.push(`${file} is a store file and imports ${m}`);
      if (verbs.includes(m) || m === CLIENT)
        out.push(`${file} is a store file and imports ${m}, ${m === CLIENT ? 'the client' : 'a verb'}: a cycle`);
      if (!stores.includes(m) || (m === READS && file !== READS_ON)) continue;
      const allowed = file === READS ? [READS_ON] : (STORE_SHARED[file] ?? Object.keys(STORE_SHARED));
      if (!allowed.includes(m))
        out.push(
          `${file} imports ${m}, which the tree does not let it: ${allowed.length ? `of the store it imports ${allowed.join(', ')}` : 'it is the bottom, and imports no store file'}`,
        );
    }
    if (STAND_INS.includes(file)) {
      for (const [user, imports] of Object.entries(sources))
        if (imports.includes(file))
          out.push(`${user} imports ${file}, a stand-in: a test gives it to its program, and no file of src imports it`);
      continue;
    }
    const doors = stores.filter((door) => door !== file && (sources[door] ?? []).includes(DOOR));
    const wholes = STORE_BOTTOM.includes(file) || file === MIGRATION ? STORE_BOTTOM.filter((part) => part !== file) : [];
    if (![CLIENT, ...beneath, ...doors, ...wholes].some((user) => (sources[user] ?? []).includes(file)))
      out.push(`${file} is imported by no verb, no door and not by the client: a store file is the verbs' I/O`);
  }
  for (const [file, imports] of Object.entries(sources)) {
    if (stores.includes(file) || file === CLIENT || beneath.includes(file)) continue;
    for (const m of imports)
      if (stores.includes(m))
        out.push(`${file} imports ${m}, a store file: only the client and the verbs beneath the CLI import the store`);
  }
  return out satisfies string[];
}

/**
 * The CLI reaches the package only through `runner.ts`, `workflow.ts` and its own folder, and each bin only through the CLI and what it
 * exits with.
 */
function cliBreaks(sources: Sources) {
  const reaching = (file: string, reaches: readonly string[], own: (m: string) => boolean) =>
    (sources[file] ?? [])
      .filter((m) => (m.startsWith('src/') || m.startsWith('bin/')) && !reaches.includes(m) && !own(m))
      .map((m) => `${file} imports ${m}: it reaches the package through ${reaches.join(' and ')}`);
  const cli = Object.keys(sources)
    .filter((f) => isCli(f) && !BINS.includes(f))
    .sort();
  return [
    ...cli.flatMap((file) =>
      reaching(file, file === 'src/cli/exit.ts' ? [...CLI_REACHES, ...EXIT_REACHES] : CLI_REACHES, (m) => m.startsWith(CLI_FOLDER)),
    ),
    ...BINS.flatMap((bin) => reaching(bin, BIN_REACHES, () => false)),
  ] satisfies string[];
}

/**
 * The verbs that reach the store through doors alone and the runtime not at all, so they have no use for the client: the feed's
 * verb, whose every read and append is the Feed door's (`src/feed/feed.store.ts`), the Event objects' verb, on the Feed door, and the
 * Subscription objects'
 * verb, on the Subscription door (`src/subscription/subscription.store.ts`); the wait (`src/await/await.verb.ts`), which follows the feed
 * through the Feed door and its hub alone; and the listing of objects (`src/object/listed.verb.ts`),
 * which reads no store and no runtime, only a page of the objects its caller read and the time a file was made; and the machine's
 * needs read (`src/needs/needs.verb.ts`), which runs each declared check as a short shell command of its own,
 * beside the engine and never on it, and reads the factories and folders; and the revisions of a kind's objects
 * (`src/list-watch/kind-revisions.verb.ts`), read off the keyspace and the definition index alone; the watch of a kind and the runs' list
 * (`src/list-watch/kind-watch.verb.ts`, `src/run-list/run-list.verb.ts`), read off the keyspace's tables alone; and the roles' judgement
 * (`src/role/grant.verb.ts`), who may answer a gate that names a role (`src/gate/answer.verb.ts`), the calls no role granted
 * (`src/role/ungranted.verb.ts`), the record of writes (`src/audit/audit.verb.ts`), the look for edits made outside Nemia
 * (`src/audit/outside-edit.verb.ts`) and a factory's access mode (`src/role/access.verb.ts`), on the Role, Ungranted, Audit and Factory
 * doors alone; and the users (`src/token/user-list.verb.ts`), folded from the Token and Role doors alone; and the sweeps' beat
 * (`src/pace/paced.verb.ts`), a clock and the store's own writes, with the two sweeps that ask the runtime nothing: the clones
 * (`src/factory/clones/clones.verb.ts`) and the keyspace's compaction (`src/keyspace/compact.verb.ts`); the output's sweep, whose
 * own process asks the runtime in its place (`src/engine-output/compact.verb.ts`, which reaches the client); and the place as an object
 * (`src/place/object/place.verb.ts`), read off what the place declares and the Factory door; and what a program waits for
 * (`src/program/awaits.verb.ts`), on the Secret, Role and Factory doors alone; and a view's preview (`src/view-preview/`: the preview, the
 * check of its sample and the worker that runs it), which reads no store and no runtime, only what its request holds. Named one by one,
 * so any other verb that stops reaching the client is still refused.
 */
const DOORED_ONLY: readonly string[] = [
  'src/feed/feed.verb.ts',
  'src/role/role.verb.ts',
  'src/role/grant.verb.ts',
  'src/gate/answer.verb.ts',
  'src/role/ungranted.verb.ts',
  'src/audit/audit.verb.ts',
  'src/audit/outside-edit.verb.ts',
  'src/role/access.verb.ts',
  'src/token/user-list.verb.ts',
  'src/event-object/event.verb.ts',
  'src/subscription-object/subscription.verb.ts',
  'src/object/listed.verb.ts',
  'src/list-watch/kind-revisions.verb.ts',
  'src/list-watch/kind-watch.verb.ts',
  'src/run-list/run-list.verb.ts',
  'src/await/await.verb.ts',
  'src/needs/needs.verb.ts',
  'src/pace/paced.verb.ts',
  'src/factory/clones/clones.verb.ts',
  'src/keyspace/compact.verb.ts',
  'src/engine-output/sweep.verb.ts',
  'src/place/object/place.verb.ts',
  'src/program/awaits.verb.ts',
  'src/view-preview/preview.verb.ts',
  'src/view-preview/sample-check.verb.ts',
  'src/view-preview/sample-worker.verb.ts',
  'src/scan/scan-worker.verb.ts',
];

/**
 * Only the client imports agent-runtime, a type included — and it does; every verb beneath the CLI imports the client or a
 * verb that reaches it, followed through verb imports, but those of `DOORED_ONLY`; and the client imports no verb.
 */
function clientBreaks(sources: Sources) {
  const verbs = kinds(sources).VERB;
  const out = Object.entries(sources)
    .filter(([file, imports]) => file !== CLIENT && imports.some(isRuntime))
    .map(([file]) => `${file} imports agent-runtime, and only ${CLIENT} may`);
  if (!(sources[CLIENT] ?? []).some(isRuntime)) out.push(`${CLIENT} imports no agent-runtime: CLIENT names the wrong file`);
  // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
  const reaches = (file: string, seen: Set<string>): boolean => {
    const imports = sources[file] ?? [];
    if (imports.includes(CLIENT)) return true;
    seen.add(file);
    return imports.some((m) => verbs.includes(m) && !seen.has(m) && reaches(m, seen));
  };
  for (const file of beneathCli(sources))
    if (!DOORED_ONLY.includes(file) && !reaches(file, new Set()))
      out.push(`${file} is a verb and reaches ${CLIENT} through none of its imports: the verbs reach the runtime through the client`);
  for (const m of sources[CLIENT] ?? [])
    if (verbs.includes(m)) out.push(`${CLIENT} imports ${m}, a verb: the client is beneath every verb`);
  return out satisfies string[];
}

/**
 * The cycles among the client and the verbs, each its files sorted: an ES module read in a cycle can be read before it has run,
 * and a name it exports is then not yet there.
 */
function verbCycles(sources: Sources) {
  const nodes = new Set([CLIENT, ...kinds(sources).VERB]);
  return cycles(new Map([...nodes].map((file) => [file, (sources[file] ?? []).filter((m) => nodes.has(m))]))) satisfies string[][];
}

/** Each file of a place's code (`place/<name>/`, in folders too) with its imports, the relative ones resolved from the package. */
const placeSources = () => {
  const dir = path.join(PKG, 'place');
  return Object.fromEntries(
    fs
      .readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .map((f) => `place/${f.split(path.sep).join('/')}`)
      .filter((f) => /^place\/[^/]+\/.+\.ts$/.test(f) && !f.endsWith('.test.ts'))
      .map((f) => [f, importsIn(fs.readFileSync(path.join(PKG, f), 'utf8')).map((m) => packagePath(f, m))]),
  ) satisfies Sources;
};

/** A node built-in, bare or as `node:`. */
const isBuiltin = (m: string) => m.startsWith('node:') || builtinModules.includes(m);

/** The files of `src` a place's code may import: what a place is, its contract, its service and the one judgement every place asks. */
const PLACE_REACHES = ['src/place/place.ts', 'src/place/place.store.ts', 'src/place/worktree-make/worktree-make.ts'];

/**
 * A contract of the package (`contracts/<name>.contract.ts`), which a place's pure code takes its type from with `import type`, as
 * `src` does: the spec that proves it, erased when the place runs.
 */
const isContract = (m: string) => /^contracts\/[^/]+\.contract\.ts$/.test(m);

/** The one file of `src` that imports a place's code, and gives it to whoever composes a program. */
const PLACE_DOOR = 'src/place/builtin.verb.ts';

/** The one place the door gives: the shipped program is handed no other, and no test place. */
const DOOR_GIVES = 'place/git/';

/**
 * A place's code stands beside the package: a file of `place/<name>/` imports node's built-ins, `effect`, the files of its own place,
 * `PLACE_REACHES` and a contract that proves it (`isContract`), never another package, another place or the rest of `src`; and of
 * `packageFiles`, the package's `src` and `bin`, `PLACE_DOOR` alone imports a file under `place/`, and of those only one under
 * `DOOR_GIVES`.
 */
function placeBreaks(sources: Sources, packageFiles: Sources = {}) {
  const own = (file: string) => `${file.split('/').slice(0, 2).join('/')}/`;
  const inPlace = Object.entries(sources).flatMap(([file, imports]) =>
    imports
      .filter((m) => !isBuiltin(m) && !isEffect(m) && !m.startsWith(own(file)) && !PLACE_REACHES.includes(m) && !isContract(m))
      .map(
        (m) => `${file} imports ${m}: a place's code imports node's built-ins, effect, its own files and ${PLACE_REACHES.join(', ')} alone`,
      ),
  );
  const throughDoor = Object.entries(packageFiles).flatMap(([file, imports]) =>
    file === PLACE_DOOR
      ? imports
          .filter((m) => m.startsWith('place/') && !m.startsWith(DOOR_GIVES))
          .map((m) => `${file} imports ${m}: the door gives the place under ${DOOR_GIVES} alone, and a test gives its own`)
      : imports
          .filter((m) => m.startsWith('place/'))
          .map((m) => `${file} imports ${m}: ${PLACE_DOOR} alone imports a place's code, and every other file asks the place it is given`),
  );
  return [...inPlace, ...throughDoor] satisfies string[];
}

/** The controllers' folder: the control loops, one verb per kind they own. */
const CONTROLLER_FOLDER = 'src/controller/';
/** The one file that starts the controllers. */
const CONTROLLER_STARTER = 'src/daemon/up.verb.ts';

/**
 * The controllers' folder holds verbs alone, and no file of `src` or `bin` but the daemon's `up` imports one: no feature leans on a loop.
 * @param sources Each file of `src` and `bin` with the files it imports.
 */
function controllerFolderBreaks(sources: Sources) {
  const named = Object.keys(sources)
    .filter((f) => f.startsWith(CONTROLLER_FOLDER) && !f.endsWith('.verb.ts'))
    .map((f) => `${f} is in ${CONTROLLER_FOLDER} and is no verb: the folder holds the control loops, each a \`.verb.ts\``);
  const imported = Object.entries(sources).flatMap(([file, imports]) =>
    file === CONTROLLER_STARTER
      ? []
      : imports
          .filter((m) => m.startsWith(CONTROLLER_FOLDER))
          .map((m) => `${file} imports ${m}, a control loop: ${CONTROLLER_STARTER} alone starts the controllers`),
  );
  return [...named, ...imported] satisfies string[];
}

/** The package's sources with `file`'s imports changed by `change`: a copy, so each plant breaks one thing. */
const planted = (file: string, change: (imports: readonly string[]) => readonly string[]) => {
  const sources: Sources = { ...packageSources() };
  sources[file] = change(sources[file] ?? []);
  return sources satisfies Sources;
};
const adding = (file: string, mod: string) => planted(file, (imports) => [...imports, mod]) satisfies Sources;
/** The package's sources with `mod` imported by no file. */
const unimported = (mod: string) =>
  Object.fromEntries(Object.entries(packageSources()).map(([file, imports]) => [file, imports.filter((m) => m !== mod)])) satisfies Sources;

test('the scanner sees every way a file can name a module — or the rules below would pass by seeing nothing', () => {
  const text = [
    "import type { TaskView } from 'agent-runtime';",
    'import {',
    '  a,',
    '  b,',
    "} from './multi-line.ts';",
    "export { verdictWord } from './check.ts';",
    "import 'side-effect';",
    "const fs = await import('node:fs');",
    "// a comment that mentions from 'nowhere' is not an import",
  ].join('\n');
  assert.deepEqual(importsIn(text), ['./check.ts', './multi-line.ts', 'agent-runtime', 'node:fs', 'side-effect']);
  assert.deepEqual(
    sourcesOf({ 'bin/wf.ts': "import { main } from '../src/cli/main.ts';" }),
    { 'bin/wf.ts': ['src/cli/main.ts'] },
    'a relative module is the package path it names',
  );
});

test('the scanner sees the environment and fetch outside comment lines, and only there', () => {
  const text = [
    "const home = process.env.HOME ?? '';",
    'const answer = await fetch(',
    "  'http://localhost',",
    ');',
    "const root = process['env'];",
    'const f = globalThis.fetch;',
    '// a comment that reads process.env.X and calls fetch( is not code',
  ].join('\n');
  assert.deepEqual(globalsIn(text), IMPURE_GLOBALS);
  assert.deepEqual(globalsIn(text.split('\n').slice(0, 2).join('\n')), IMPURE_GLOBALS, 'each on a line of its own');
  for (const read of ['.then(fetch)', 'const f = fetch;', 'const { fetch } = globalThis;', 'export const t: typeof fetch = f;'])
    assert.deepEqual(globalsIn(read), ['global:fetch'], `${read} reads the global fetch`);
  for (const read of ['const { env } = process;', 'const { argv, env: e } = process;', 'const { env } = globalThis.process;'])
    assert.deepEqual(globalsIn(read), ['global:process.env'], `${read} reads the environment`);
  assert.deepEqual(globalsIn('const e = globalThis.process.env.X;'), ['global:process.env']);
  for (const none of [
    'const r = await client.fetch(url);',
    'const e = run.process.envelope;',
    'prefetch(url);',
    'fetchAll(url);',
    'const o = { fetch: x };',
    "const name = 'fetch';",
    "c.req.header('sec-fetch-site');",
    'const { envelope } = process;',
  ])
    assert.deepEqual(globalsIn(none), [], `${none} reads no global`);
  assert.deepEqual(
    globalsIn(['/**', ' * Reads `process.env.WF_ROOT` and calls `fetch(url)`.', ' */', '// fetch(', '/* process.env */'].join('\n')),
    [],
    'a JSDoc or a comment line names them and reads nothing',
  );
  assert.deepEqual(sourcesOf({ 'src/x/x.ts': "import fs from 'node:fs';\nconst x = process.env.X;" }), {
    'src/x/x.ts': ['node:fs', 'global:process.env'],
  });
});

test('every file in src and bin is of one kind, and every file a kind names is there', () => {
  assert.deepEqual(unsorted(packageSources()), []);
});

test('REFUSED: a file of no kind, a file of two, and a kind naming a file that is gone', () => {
  assert.deepEqual(unsorted({ ...packageSources(), 'src/x.ts': [] }), [
    'src/x.ts is of no kind: put it in a feature folder under a name that says its kind, or name it in PURE, STORE, VERB or CLIENT in test/boundary.test.ts',
  ]);
  const { 'src/run.ts': _, ...gone } = packageSources();
  assert.deepEqual(unsorted(gone), ['PURE names src/run.ts, which is not there']);
  const { [CLIENT]: __, ...clientGone } = packageSources();
  assert.deepEqual(unsorted(clientGone), ['CLIENT names src/runtime-client.ts, which is not there']);
  const named = [...PURE, ...STORE, ...VERB, CLIENT];
  assert.equal(named.length, new Set(named).size, 'and no file is in two kinds today');
  assert.deepEqual(
    named.filter((f) => !/^(src|bin)\/[^/]+\.ts$/.test(f)),
    [],
    'the lists name files at the root of src and bin: a file in a folder takes its kind from its name',
  );
});

test('a file in a folder takes its kind from its name, and a test beside the code is of none', () => {
  assert.deepEqual(kindsOf('src/retry/retry.ts'), ['PURE']);
  assert.deepEqual(kindsOf('src/retry/index.ts'), ['PURE']);
  assert.deepEqual(kindsOf('src/record/record.store.ts'), ['STORE']);
  assert.deepEqual(kindsOf('src/retry/retry.verb.ts'), ['VERB']);
  assert.deepEqual(kindsOf('src/record/record.model.ts'), ['MODEL']);
  assert.deepEqual(kindsOf('src/model/er.model.ts'), ['MODEL']);
  assert.deepEqual(kindsOf('src/cli/flags.ts'), ['VERB']);
  assert.deepEqual(kindsOf('src/retry/retry.test.ts'), []);
  assert.deepEqual(kindsOf('src/x.ts'), [], 'a root file is sorted by the lists alone');
  assert.deepEqual(kindsOf('bin/x.store.ts'), [], 'and so is a file in bin');
});

test('REFUSED: a pure file in a folder that reads the disk, a store in a folder that imports the runtime, and a verb that reaches no client', () => {
  assert.deepEqual(impurities({ ...packageSources(), 'src/x/x.ts': ['node:fs'] }), ['src/x/x.ts is pure and imports node:fs']);
  assert.deepEqual(impurities({ ...packageSources(), 'src/x/index.ts': ['src/x/x.store.ts'], 'src/x/x.store.ts': [] }), [
    'src/x/index.ts is pure and imports src/x/x.store.ts',
  ]);
  const store = { ...adding('src/tick/tick.verb.ts', 'src/x/x.store.ts'), 'src/x/x.store.ts': ['agent-runtime'] };
  assert.deepEqual(treeBreaks(store), ['src/x/x.store.ts is a store file and imports agent-runtime']);
  assert.deepEqual(clientBreaks({ ...packageSources(), 'src/x/x.verb.ts': ['src/x/x.store.ts'] }), [
    'src/x/x.verb.ts is a verb and reaches src/runtime-client.ts through none of its imports: the verbs reach the runtime through the client',
  ]);
});

test("REFUSED: a file of src that imports a door's memory stand-in", () => {
  assert.deepEqual(treeBreaks(packageSources()), [], 'the shipped program imports no stand-in');
  const broken = treeBreaks(adding('src/tick/tick.verb.ts', 'src/runs/memory.store.ts'));
  assert.equal(broken.length, 1);
  assert.ok(broken[0].startsWith('src/tick/tick.verb.ts imports src/runs/memory.store.ts'), broken[0]);
});

test('model files import effect, objects, other model files and pure files alone, no pure file imports one, and src/model/ holds model files alone', () => {
  const sources = packageSources();
  assert.ok(
    ['src/model/er.model.ts', 'src/record/record.model.ts'].every((f) => f in sources),
    'the scan reads the model files',
  );
  assert.deepEqual(modelBreaks(sources), []);
  const reached = new Set<string>();
  const reach = (file: string) => {
    if (reached.has(file)) return;
    reached.add(file);
    for (const m of sources[file] ?? []) if (m in sources) reach(m);
  };
  for (const entry of PURE) reach(entry);
  assert.deepEqual(
    [...reached].filter((f) => kindsOf(f)[0] === 'MODEL'),
    [],
    'no model file is reachable from agent-orchestrator/run or /workflow, which load no Effect but effect/Data and effect/Predicate',
  );
});

test('REFUSED: a pure file that imports a model file, and a model file that imports a store file, the disk, the runtime or a path into objects, or sits in src/model/ under another name', () => {
  assert.deepEqual(impurities(adding('src/record/record.ts', 'src/record/record.model.ts')), [
    'src/record/record.ts is pure and imports src/record/record.model.ts',
  ]);
  assert.deepEqual(impurities(adding('src/run.ts', 'src/model/er.model.ts')), ['src/run.ts is pure and imports src/model/er.model.ts']);
  const valued = "import { Run } from './record.model.ts';\nimport type { Step } from './record.model.ts';";
  assert.deepEqual(
    sourcesOf({ 'src/record/record.ts': valued })['src/record/record.ts'],
    ['src/record/record.model.ts'],
    'a model file a pure file imports a value of is the model file, a type beside it or not',
  );
  assert.deepEqual(
    sourcesOf({ 'src/record/record.ts': "import type { Run } from './record.model.ts';" }),
    { 'src/record/record.ts': [`${TYPES_OF}src/record/record.model.ts`] },
    'and one it imports types of alone is erased, and loads nothing',
  );
  assert.deepEqual(
    sourcesOf({ 'src/record/record.store.ts': "import type { Run } from './record.model.ts';" }),
    { 'src/record/record.store.ts': ['src/record/record.model.ts'] },
    'only a pure file is read so',
  );
  assert.deepEqual(impurities(adding('src/record/record.ts', `${TYPES_OF}src/record/record.model.ts`)), []);
  for (const m of ['src/record/record.store.ts', 'node:fs', 'agent-runtime', 'objects/src/run.ts'])
    assert.deepEqual(modelBreaks(adding('src/record/record.model.ts', m)), [
      `src/record/record.model.ts is a model file and imports ${m}: a model imports effect, objects, other model files and pure files alone`,
    ]);
  assert.deepEqual(modelBreaks({ ...packageSources(), 'src/model/words.ts': [] }), [
    'src/model/words.ts is in src/model/, which holds model files alone: name it <name>.model.ts, or put it beside the feature it serves',
  ]);
  for (const m of ['effect', 'effect/Schema', 'objects', 'src/model/brand.model.ts', 'src/record/record.ts', 'src/forget/forget.ts'])
    assert.deepEqual(modelBreaks(adding('src/record/record.model.ts', m)), [], `${m} is let through`);
});

test('pure files import no runtime, read no disk, spawn nothing, load no Effect but effect/Data and effect/Predicate, and reach for no store or verb file', () => {
  assert.deepEqual(impurities(packageSources()), []);
});

test('REFUSED: a pure file that reads the disk, spawns, imports the runtime or Effect other than effect/Data and effect/Predicate, or reaches for a store or a verb file', () => {
  assert.deepEqual(impurities(adding('src/run.ts', 'effect')), ['src/run.ts is pure and imports effect']);
  assert.deepEqual(impurities(adding('src/daemon/daemon.ts', 'effect/Schema')), ['src/daemon/daemon.ts is pure and imports effect/Schema']);
  assert.deepEqual(impurities(adding('src/run.ts', 'effect/DataX')), ['src/run.ts is pure and imports effect/DataX']);
  assert.deepEqual(impurities(adding('src/run.ts', 'effect/Data/internal')), ['src/run.ts is pure and imports effect/Data/internal']);
  assert.deepEqual(impurities(adding('src/run.ts', '@effect/Data')), ['src/run.ts is pure and imports @effect/Data']);
  assert.deepEqual(impurities(adding('src/run.ts', 'effect/PredicateX')), ['src/run.ts is pure and imports effect/PredicateX']);
  assert.deepEqual(impurities(adding('src/run.ts', '@effect/Predicate')), ['src/run.ts is pure and imports @effect/Predicate']);
  assert.deepEqual(impurities(adding('src/run.ts', 'effect/Data')), [], 'effect/Data is let through');
  assert.deepEqual(
    impurities(adding('src/run.ts', 'effect/Predicate')),
    [],
    'effect/Predicate is let through, and no other module of Effect',
  );
  assert.ok(
    ['src/status/status.ts', 'src/record/record.ts'].every((f) => f in packageSources()),
    'the plants go into files the scan reads',
  );
  assert.deepEqual(impurities(adding('src/status/status.ts', 'effect')), ['src/status/status.ts is pure and imports effect']);
  assert.deepEqual(impurities(adding('src/record/record.ts', 'node:fs')), ['src/record/record.ts is pure and imports node:fs']);
  assert.ok(
    ['src/retry/retry.ts', 'src/list/list.ts', 'src/tick/assess.ts'].every((f) => f in packageSources()),
    'the plants go into files the scan reads',
  );
  assert.deepEqual(impurities(adding('src/retry/retry.ts', 'effect')), ['src/retry/retry.ts is pure and imports effect']);
  assert.deepEqual(impurities(adding('src/list/list.ts', 'node:fs')), ['src/list/list.ts is pure and imports node:fs']);
  assert.deepEqual(impurities(adding('src/tick/assess.ts', 'src/record/record.store.ts')), [
    'src/tick/assess.ts is pure and imports src/record/record.store.ts',
  ]);
  assert.ok('src/branches/branches.ts' in packageSources());
  assert.deepEqual(impurities(adding('src/branches/branches.ts', 'node:fs')), ['src/branches/branches.ts is pure and imports node:fs']);
  assert.deepEqual(impurities(adding('src/workflow.ts', 'fs')), ['src/workflow.ts is pure and imports fs']);
  assert.deepEqual(impurities(adding('src/check/check.ts', 'node:child_process')), [
    'src/check/check.ts is pure and imports node:child_process',
  ]);
  assert.deepEqual(impurities(adding('src/run.ts', 'agent-runtime/harness')), ['src/run.ts is pure and imports agent-runtime/harness']);
  assert.deepEqual(impurities(adding('src/run.ts', 'agent-runtime')), ['src/run.ts is pure and imports agent-runtime']);
  assert.deepEqual(impurities(adding('src/run.ts', 'agent-runtime/vocabulary/x')), [
    'src/run.ts is pure and imports agent-runtime/vocabulary/x',
  ]);
  assert.deepEqual(
    impurities(adding('src/workflow/fence.ts', 'agent-runtime/vocabulary')),
    [],
    'the vocabulary, and it alone, is let through',
  );
  assert.ok('src/agents/agents.ts' in packageSources());
  assert.deepEqual(impurities(adding('src/agents/agents.ts', 'src/agents/agents.store.ts')), [
    'src/agents/agents.ts is pure and imports src/agents/agents.store.ts',
  ]);
  assert.deepEqual(impurities(adding('src/workflow.ts', 'src/folder/folder.store.ts')), [
    'src/workflow.ts is pure and imports src/folder/folder.store.ts',
  ]);
  assert.deepEqual(impurities(adding('src/keys/keys.ts', 'node:fs')), ['src/keys/keys.ts is pure and imports node:fs']);
  assert.deepEqual(impurities(adding('src/workflow/step-file.ts', 'src/folder/folder.store.ts')), [
    'src/workflow/step-file.ts is pure and imports src/folder/folder.store.ts',
  ]);
  assert.deepEqual(impurities(adding('src/feed/feed.ts', 'src/runner.ts')), ['src/feed/feed.ts is pure and imports src/runner.ts']);
  assert.deepEqual(impurities(adding('src/run.ts', 'src/tick/tick.verb.ts')), ['src/run.ts is pure and imports src/tick/tick.verb.ts']);
  assert.deepEqual(impurities(adding('src/timeline/timeline.ts', CLIENT)), [
    'src/timeline/timeline.ts is pure and imports src/runtime-client.ts',
  ]);
  assert.deepEqual(impurities(adding('src/views/views-words.ts', CLIENT)), [
    'src/views/views-words.ts is pure and imports src/runtime-client.ts',
  ]);
  assert.deepEqual(impurities(adding('src/views/views-words.ts', 'src/views/views.verb.ts')), [
    'src/views/views-words.ts is pure and imports src/views/views.verb.ts',
  ]);
});

test('REFUSED: a pure file that reaches the network or the machine, reads the environment or calls fetch', () => {
  for (const m of ['node:os', 'os', 'node:http', 'http', 'node:https', 'node:net', 'net'])
    assert.deepEqual(impurities(adding('src/run.ts', m)), [`src/run.ts is pure and imports ${m}`]);
  assert.deepEqual(impurities(adding('src/workflow.ts', 'global:process.env')), ['src/workflow.ts is pure and imports global:process.env']);
  assert.deepEqual(impurities(adding('src/tick/assess.ts', 'global:fetch')), ['src/tick/assess.ts is pure and imports global:fetch']);
  const read = sourcesOf({ 'src/x/x.ts': 'export const root = () => process.env.WF_ROOT;\nexport const get = (u: string) => fetch(u);' });
  assert.deepEqual(impurities({ ...packageSources(), ...read }), [
    'src/x/x.ts is pure and imports global:process.env',
    'src/x/x.ts is pure and imports global:fetch',
  ]);
  const reached = sourcesOf({
    'src/x/a.ts': 'export const go = (p: Promise<URL>) => p.then(fetch);',
    'src/x/b.ts': 'const f = fetch;\nexport const g = f;',
    'src/x/c.ts': 'const { env } = process;\nexport const home = env.HOME;',
  });
  assert.deepEqual(impurities({ ...packageSources(), ...reached }), [
    'src/x/a.ts is pure and imports global:fetch',
    'src/x/b.ts is pure and imports global:fetch',
    'src/x/c.ts is pure and imports global:process.env',
  ]);
  const said = sourcesOf({ 'src/x/x.ts': '/** Reads no `process.env` and calls no `fetch(url)`. */\nexport const x = 1;' });
  assert.deepEqual(impurities({ ...packageSources(), ...said }), [], 'a JSDoc that names them is let through');
  assert.deepEqual(impurities(adding('src/wait/wait.verb.ts', 'global:process.env')), [], 'a verb reads the environment');
});

test("a place's code imports node built-ins, effect, its own files and what a place is alone, and one file of src imports it", () => {
  const sources = placeSources();
  assert.ok('place/git/git.ts' in sources, `the scan read ${Object.keys(sources).join(', ') || 'no file'}`);
  assert.ok(sources['place/git/verbs/seal.ts'].includes('place/git/git.ts'), 'and read their imports');
  assert.ok(sources['place/git/git.ts'].includes('src/place/place.store.ts'));
  assert.ok(packageSources()[PLACE_DOOR].includes('place/git/place.ts'), 'the door imports the git place');
  assert.deepEqual(placeBreaks(sources, packageSources()), []);
});

test("REFUSED: a place's file that imports a package, the rest of src or another place, and a file of src but the door that imports a place", () => {
  const at = 'place/git/git.ts';
  const plant = (m: string) => ({ ...placeSources(), [at]: [...placeSources()[at], m] }) satisfies Sources;
  for (const m of [
    'agent-runtime',
    'agent-orchestrator/run',
    'src/run.ts',
    'src/runtime-client.ts',
    'src/tick/tick.verb.ts',
    'place/other/x.ts',
    'contracts/helpers.ts',
  ])
    assert.deepEqual(placeBreaks(plant(m)), [
      `${at} imports ${m}: a place's code imports node's built-ins, effect, its own files and ${PLACE_REACHES.join(', ')} alone`,
    ]);
  for (const m of [
    'node:fs',
    'fs',
    'path',
    'node:child_process',
    'effect',
    'place/git/verbs/open.ts',
    'src/place/place.ts',
    'contracts/checkout-install.contract.ts',
  ])
    assert.deepEqual(placeBreaks(plant(m)), [], `${m} is let through`);
  for (const file of [
    'src/tick/tick.verb.ts',
    'src/place/place.store.ts',
    'src/branches/branches.store.ts',
    'src/cli/main.ts',
    'bin/nemia.ts',
  ]) {
    assert.ok(file in packageSources(), file);
    assert.deepEqual(placeBreaks(placeSources(), adding(file, 'place/git/place.ts')), [
      `${file} imports place/git/place.ts: ${PLACE_DOOR} alone imports a place's code, and every other file asks the place it is given`,
    ]);
  }
  assert.deepEqual(placeBreaks(placeSources(), unimported('place/git/place.ts')), [], 'and a package that imports none breaks nothing');
});

test('REFUSED: the door importing the test place, or any place but git — the shipped program is never handed a stand-in', () => {
  assert.ok('place/memory/index.ts' in placeSources(), 'the test place is there to be imported');
  for (const m of ['place/memory/index.ts', 'place/memory/place.ts', 'place/other/x.ts'])
    assert.deepEqual(placeBreaks(placeSources(), adding(PLACE_DOOR, m)), [
      `${PLACE_DOOR} imports ${m}: the door gives the place under ${DOOR_GIVES} alone, and a test gives its own`,
    ]);
  assert.deepEqual(
    placeBreaks(placeSources(), adding(PLACE_DOOR, 'place/git/declared.ts')),
    [],
    'another file of the git place is let through',
  );
});

test('store files import no runtime, no verb and not the client, load as a tree beneath the verbs, and only the client and the verbs beneath the CLI import them', () => {
  assert.deepEqual(treeBreaks(packageSources()), []);
});

test('REFUSED: a store file that imports the runtime, a verb or the client, a store import off the tree, one no verb imports, and one the CLI imports', () => {
  assert.deepEqual(treeBreaks(adding('src/record/record.store.ts', 'agent-runtime')), [
    'src/record/record.store.ts is a store file and imports agent-runtime',
  ]);
  assert.ok('src/branches/branches.store.ts' in packageSources());
  assert.deepEqual(treeBreaks(adding('src/branches/branches.store.ts', 'src/runner.ts')), [
    'src/branches/branches.store.ts is a store file and imports src/runner.ts, a verb: a cycle',
  ]);
  assert.deepEqual(treeBreaks(adding('src/folder/folder.store.ts', 'src/record/record.store.ts')), [
    'src/folder/folder.store.ts imports src/record/record.store.ts, which the tree does not let it: of the store it imports src/agents/read.store.ts, src/skills/read.store.ts',
  ]);
  assert.deepEqual(treeBreaks(adding('src/folder/folder.store.ts', 'src/folder/write.store.ts')), [
    'src/folder/folder.store.ts imports src/folder/write.store.ts, which the tree does not let it: of the store it imports src/agents/read.store.ts, src/skills/read.store.ts',
  ]);
  assert.deepEqual(treeBreaks(adding('src/folder/folder.store.ts', 'src/agents/agents.store.ts')), [
    'src/folder/folder.store.ts imports src/agents/agents.store.ts, which the tree does not let it: of the store it imports src/agents/read.store.ts, src/skills/read.store.ts',
  ]);
  assert.deepEqual(treeBreaks(adding('src/folder/folder.store.ts', 'src/skills/skills.store.ts')), [
    'src/folder/folder.store.ts imports src/skills/skills.store.ts, which the tree does not let it: of the store it imports src/agents/read.store.ts, src/skills/read.store.ts',
  ]);
  assert.deepEqual(treeBreaks(adding('src/folder/folder.store.ts', 'src/custom/custom.store.ts')), [
    'src/folder/folder.store.ts imports src/custom/custom.store.ts, which the tree does not let it: of the store it imports src/agents/read.store.ts, src/skills/read.store.ts',
  ]);
  assert.deepEqual(treeBreaks(adding(READS, 'src/record/record.store.ts')), [
    `${READS} imports src/record/record.store.ts, which the tree does not let it: of the store it imports ${READS_ON}`,
  ]);
  assert.deepEqual(treeBreaks(adding(READS_ON, READS)), [
    `${READS_ON} imports ${READS}, which the tree does not let it: it is the bottom, and imports no store file`,
  ]);
  assert.ok('src/skills/read.store.ts' in packageSources());
  assert.deepEqual(treeBreaks(adding('src/skills/read.store.ts', 'src/folder/folder.store.ts')), [
    'src/skills/read.store.ts imports src/folder/folder.store.ts, which the tree does not let it: it is the bottom, and imports no store file',
  ]);
  assert.deepEqual(treeBreaks(adding('src/skills/read.store.ts', 'src/agents/read.store.ts')), [
    'src/skills/read.store.ts imports src/agents/read.store.ts, which the tree does not let it: it is the bottom, and imports no store file',
  ]);
  assert.ok('src/agents/read.store.ts' in packageSources());
  assert.deepEqual(treeBreaks(adding('src/agents/read.store.ts', 'src/record/record.store.ts')), [
    'src/agents/read.store.ts imports src/record/record.store.ts, which the tree does not let it: of the store it imports src/skills/read.store.ts',
  ]);
  assert.deepEqual(treeBreaks(adding('src/agents/read.store.ts', 'src/folder/folder.store.ts')), [
    'src/agents/read.store.ts imports src/folder/folder.store.ts, which the tree does not let it: of the store it imports src/skills/read.store.ts',
  ]);
  assert.deepEqual(treeBreaks(adding('src/agents/read.store.ts', 'src/custom/custom.store.ts')), [
    'src/agents/read.store.ts imports src/custom/custom.store.ts, which the tree does not let it: of the store it imports src/skills/read.store.ts',
  ]);
  assert.deepEqual(treeBreaks(adding('src/folder/write.store.ts', 'src/workspace/worktree.store.ts')), [
    'src/folder/write.store.ts imports src/workspace/worktree.store.ts, which the tree does not let it: of the store it imports src/record/record.store.ts, src/agents/read.store.ts, src/skills/read.store.ts, src/folder/folder.store.ts, src/folder/known.store.ts, src/harness/models.store.ts',
  ]);
  assert.deepEqual(treeBreaks(adding('src/factory/factory.store.ts', 'src/folder/write.store.ts')), [
    'src/factory/factory.store.ts imports src/folder/write.store.ts, which the tree does not let it: of the store it imports src/record/record.store.ts, src/factory/schedule/schedule.store.ts, src/factory/applied/applied.store.ts, src/factory/wiring/own-agent.store.ts, src/whole-file/whole-file.store.ts',
  ]);
  assert.deepEqual(treeBreaks(adding('src/skills/skills.store.ts', 'src/agents/agents.store.ts')), [
    'src/skills/skills.store.ts imports src/agents/agents.store.ts, which the tree does not let it: of the store it imports src/skills/read.store.ts, src/folder/write.store.ts, src/whole-file/whole-file.store.ts, src/folder/known.store.ts',
  ]);
  assert.deepEqual(treeBreaks(adding('src/record/files.store.ts', 'src/workspace/worktree.store.ts')), [
    'src/record/files.store.ts imports src/workspace/worktree.store.ts, which the tree does not let it: of the store it imports src/record/record.store.ts, src/pause/pause.store.ts, src/config/config.store.ts, src/whole-file/whole-file.store.ts',
  ]);
  assert.deepEqual(treeBreaks(adding('src/record/record.store.ts', 'src/workspace/worktree.store.ts')), [
    'src/record/record.store.ts imports src/workspace/worktree.store.ts, which the tree does not let it: of the store it imports src/record/places.store.ts, src/store-files/paths.store.ts, src/frozen/files.store.ts, src/skills/read.store.ts, src/skills/listed.store.ts, src/frontmatter/markdown.store.ts, src/real-path/real-path.store.ts, src/meter/tally.store.ts, src/config/config.store.ts, src/whole-file/whole-file.store.ts, src/process/alive.store.ts, src/pace/pace.store.ts, src/keyspace/keyspace.store.ts, src/keyspace/former-records.store.ts, src/keyspace/unconverted-runs.store.ts, src/keyspace/tables.store.ts, src/keyspace/schema.store.ts, src/keyspace/deletions.store.ts, src/keyspace/folder-retention.store.ts, src/keyspace/strays-table.store.ts, src/keyspace/journals-imported.store.ts, src/keyspace/runs-converted.store.ts, src/keyspace/read-indexes.store.ts, src/keyspace/daemon-state.store.ts, src/keyspace/chat-tables.store.ts, src/keyspace/last-pass.store.ts, src/keyspace/state-files.store.ts, src/folder/folder.store.ts',
  ]);
  assert.ok('src/place/place.store.ts' in packageSources());
  assert.deepEqual(treeBreaks(adding('src/place/place.store.ts', 'src/branches/branches.store.ts')), [
    'src/place/place.store.ts imports src/branches/branches.store.ts, which the tree does not let it: it is the bottom, and imports no store file',
  ]);
  assert.deepEqual(treeBreaks(adding('src/branches/branches.store.ts', 'src/place/place.store.ts')), [
    'src/branches/branches.store.ts imports src/place/place.store.ts, which the tree does not let it: of the store it imports src/meter/tally.store.ts, src/record/files.store.ts, src/record/record.store.ts, src/workspace/worktree.store.ts',
  ]);
  assert.deepEqual(treeBreaks(adding('src/inbox/inbox.store.ts', 'src/decide/decide.verb.ts')), [
    'src/inbox/inbox.store.ts is a store file and imports src/decide/decide.verb.ts, a verb: a cycle',
  ]);
  assert.deepEqual(treeBreaks(adding('src/record/record.store.ts', CLIENT)), [
    'src/record/record.store.ts is a store file and imports src/runtime-client.ts, the client: a cycle',
  ]);
  assert.deepEqual(treeBreaks(adding('src/agents/agents.store.ts', 'src/tick/tick.verb.ts')), [
    'src/agents/agents.store.ts is a store file and imports src/tick/tick.verb.ts, a verb: a cycle',
  ]);
  assert.deepEqual(treeBreaks(adding('src/agents/agents.store.ts', 'src/inbox/inbox.store.ts')), [
    'src/agents/agents.store.ts imports src/inbox/inbox.store.ts, which the tree does not let it: of the store it imports src/record/places.store.ts, src/store-files/paths.store.ts, src/store-files/products.store.ts, src/store-files/products-gone.store.ts, src/store-files/folders.store.ts, src/store-files/product-list.store.ts, src/store-files/strays.store.ts, src/store-files/imported-folder.store.ts, src/store-files/upload-files.store.ts, src/store-files/uploads.store.ts, src/store-files/step-files.store.ts, src/store-files/run-files.store.ts, src/store-files/frozen-files.store.ts, src/frozen/files.store.ts, src/skills/read.store.ts, src/skills/listed.store.ts, src/frontmatter/markdown.store.ts, src/real-path/real-path.store.ts, src/skills/skill-list.store.ts, src/library/library.store.ts, src/meter/tally.store.ts, src/config/config.store.ts, src/whole-file/whole-file.store.ts, src/process/alive.store.ts, src/pace/pace.store.ts, src/keyspace/keyspace.store.ts, src/keyspace/former-records.store.ts, src/keyspace/unconverted-runs.store.ts, src/keyspace/tables.store.ts, src/keyspace/schema.store.ts, src/keyspace/deletions.store.ts, src/keyspace/folder-retention.store.ts, src/keyspace/strays-table.store.ts, src/keyspace/journals-imported.store.ts, src/keyspace/runs-converted.store.ts, src/keyspace/read-indexes.store.ts, src/keyspace/daemon-state.store.ts, src/keyspace/chat-tables.store.ts, src/keyspace/last-pass.store.ts, src/keyspace/state-files.store.ts, src/keyspace/headers-moved.store.ts, src/library/headers-dropped.store.ts, src/keyspace/access-tables.store.ts, src/keyspace/rows.store.ts, src/task-events/packs.store.ts, src/config/root.store.ts, src/agents/read.store.ts, src/folder/folder.store.ts, src/record/record.store.ts, src/pause/pause.store.ts, src/factory/schedule/schedule.store.ts, src/factory/applied/applied.store.ts, src/factory/trigger/card-triggers.store.ts, src/factory/wiring/own-agent.store.ts, src/factory/factory.store.ts, src/record/files.store.ts, src/place/place.store.ts, src/workspace/worktree.store.ts, src/folder/write.store.ts, src/folder/lookup.store.ts, src/branches/branches.store.ts, src/branches/changes.store.ts, src/feed/feed.store.ts, src/setup/brought-back.store.ts, src/standing/standing.store.ts, src/door/door.store.ts, src/runs/duties.store.ts, src/runs/events.store.ts, src/runs/marks.store.ts, src/keyspace/labels.store.ts, src/runs/asks-beside.store.ts, src/runs/rows.store.ts, src/runs/kept-runs.store.ts, src/run-status/asks-moved.store.ts, src/run-status/run-status.store.ts, src/runs/records.store.ts, src/runs/claims.store.ts, src/frozen/steps.store.ts, src/runs/runs.store.ts, src/door/repository.store.ts, src/runs/run-pages.store.ts, src/factory/rules/rules.store.ts, src/factory/servers/servers.store.ts, src/factory/home/home.store.ts, src/factory/door/factories.store.ts, src/factory/door/layer.store.ts, src/factory/deletion/deletion.store.ts, src/factory/instruction.store.ts, src/factory/own-instruction.store.ts, src/factory/door/folder.store.ts, src/folder/known.store.ts, src/factory/door/records.store.ts, src/factory/door/retention.store.ts, src/factory/door/access.store.ts, src/cards/cards.store.ts, src/folder/version.store.ts, src/workflows/workflows.store.ts, src/template/door/templates.store.ts, src/subscription/subscription.store.ts, src/skills/skills.store.ts, src/skills/skill-door.store.ts, src/agents/agent-door.store.ts, src/agents/agent-memory.store.ts, src/script/script.store.ts, src/proposal/proposal.store.ts, src/role/role.store.ts, src/role/role-ref.store.ts, src/role/tree-access.store.ts, src/role/ungranted.store.ts, src/audit/audit.store.ts, src/audit/ledger.store.ts, src/release/release.store.ts, src/roster/fills.store.ts, src/harness/models.store.ts, src/artifacts/artifacts.store.ts, src/resource/files.store.ts, src/secret/secret.store.ts',
  ]);
  assert.deepEqual(treeBreaks(unimported('src/agents/agents.store.ts')), [
    "src/agents/agents.store.ts is imported by no verb, no door and not by the client: a store file is the verbs' I/O",
  ]);
  assert.deepEqual(treeBreaks(unimported('src/skills/read.store.ts')), [
    "src/skills/read.store.ts is imported by no verb, no door and not by the client: a store file is the verbs' I/O",
  ]);
  assert.deepEqual(treeBreaks(unimported('src/agents/read.store.ts')), [
    "src/agents/read.store.ts is imported by no verb, no door and not by the client: a store file is the verbs' I/O",
  ]);
  assert.deepEqual(treeBreaks(unimported('src/daemon/daemon.store.ts')), [
    "src/daemon/daemon.store.ts is imported by no verb, no door and not by the client: a store file is the verbs' I/O",
  ]);
  assert.deepEqual(treeBreaks(adding('bin/wf.ts', 'src/branches/branches.store.ts')), [
    'bin/wf.ts imports src/branches/branches.store.ts, a store file: only the client and the verbs beneath the CLI import the store',
  ]);
  assert.deepEqual(treeBreaks(adding('bin/nemia.ts', 'src/branches/branches.store.ts')), [
    'bin/nemia.ts imports src/branches/branches.store.ts, a store file: only the client and the verbs beneath the CLI import the store',
  ]);
  assert.deepEqual(treeBreaks(adding('src/cli/main.ts', 'src/record/record.store.ts')), [
    'src/cli/main.ts imports src/record/record.store.ts, a store file: only the client and the verbs beneath the CLI import the store',
  ]);
  assert.deepEqual(treeBreaks(adding('src/cli/runs.ts', 'src/record/record.store.ts')), [
    'src/cli/runs.ts imports src/record/record.store.ts, a store file: only the client and the verbs beneath the CLI import the store',
  ]);
});

test('the CLI reaches the package only through runner.ts, workflow.ts and its own folder, and each bin only through cli/main.ts and cli/exit.ts', () => {
  const sources = packageSources();
  assert.deepEqual(cliBreaks(sources), []);
  assert.deepEqual(
    [sources['src/cli/main.ts'], sources['src/cli/flags.ts'], sources['bin/nemia.ts'], sources['bin/wf.ts']].map((imports) =>
      imports.filter((m) => m.startsWith('src/')).sort(),
    ),
    [
      ['src/cli/flags.ts', 'src/cli/runs.ts', 'src/runner.ts'],
      ['src/runner.ts'],
      ['src/cli/exit.ts', 'src/cli/main.ts'],
      ['src/cli/exit.ts', 'src/cli/main.ts'],
    ],
    "a file of the CLI's folder reaches the root and its own folder, and each bin the CLI's two doors: let through",
  );
  assert.deepEqual(
    cliBreaks(adding('src/cli/main.ts', 'src/record/record.store.ts')),
    ['src/cli/main.ts imports src/record/record.store.ts: it reaches the package through src/runner.ts and src/workflow.ts'],
    'REFUSED: the CLI reaching past runner.ts',
  );
  assert.deepEqual(
    cliBreaks(adding('src/cli/verb/verb.ts', 'src/record/record.store.ts')),
    ['src/cli/verb/verb.ts imports src/record/record.store.ts: it reaches the package through src/runner.ts and src/workflow.ts'],
    'REFUSED: a file planted in a folder of the CLI reaching past runner.ts',
  );
  assert.deepEqual(
    cliBreaks(adding('src/cli/main.ts', 'src/tick/tick.verb.ts')),
    ['src/cli/main.ts imports src/tick/tick.verb.ts: it reaches the package through src/runner.ts and src/workflow.ts'],
    'REFUSED: the CLI reaching a verb beneath the root',
  );
  assert.deepEqual(
    cliBreaks(adding('src/cli/main.ts', 'src/agents/agents.ts')),
    ['src/cli/main.ts imports src/agents/agents.ts: it reaches the package through src/runner.ts and src/workflow.ts'],
    'REFUSED: the CLI reaching a part of the format past its entry',
  );
  assert.deepEqual(
    cliBreaks(adding('src/cli/start.ts', 'src/record/record.store.ts')),
    ['src/cli/start.ts imports src/record/record.store.ts: it reaches the package through src/runner.ts and src/workflow.ts'],
    "REFUSED: a family of the CLI's folder reaching past runner.ts",
  );
  assert.deepEqual(
    cliBreaks(adding('bin/wf.ts', 'src/runner.ts')),
    ['bin/wf.ts imports src/runner.ts: it reaches the package through src/cli/main.ts and src/cli/exit.ts'],
    'REFUSED: bin/wf.ts reaching past the CLI',
  );
  assert.deepEqual(
    cliBreaks(adding('bin/wf.ts', 'src/cli/flags.ts')),
    ['bin/wf.ts imports src/cli/flags.ts: it reaches the package through src/cli/main.ts and src/cli/exit.ts'],
    "REFUSED: bin/wf.ts reaching a family of the CLI's folder past its doors",
  );
  assert.deepEqual(
    cliBreaks(adding('bin/nemia.ts', 'src/runner.ts')),
    ['bin/nemia.ts imports src/runner.ts: it reaches the package through src/cli/main.ts and src/cli/exit.ts'],
    'REFUSED: bin/nemia.ts reaching past the CLI',
  );
  assert.deepEqual(
    cliBreaks(adding('bin/wf.ts', 'bin/nemia.ts')),
    ['bin/wf.ts imports bin/nemia.ts: it reaches the package through src/cli/main.ts and src/cli/exit.ts'],
    'REFUSED: the alias reaching the other bin',
  );
});

test(`the runtime is reached through one client: only ${CLIENT} imports agent-runtime — not even for a type — and every verb beneath the CLI imports it`, () => {
  assert.deepEqual(clientBreaks(packageSources()), []);
});

/** The engine's verbs, a verb the views and the meter both read, which reaches the client itself. */
const ENGINE_VERBS_FILE = 'src/engine-verbs/engine-verbs.verb.ts';

test('REFUSED: a type imported from the runtime by a verb, a store file, a pure file or the CLI, a client that imports none, a verb that goes round it, and a client above a verb', () => {
  assert.deepEqual(clientBreaks(adding('src/tick/tick.verb.ts', 'agent-runtime')), [
    'src/tick/tick.verb.ts imports agent-runtime, and only src/runtime-client.ts may',
  ]);
  assert.deepEqual(clientBreaks(adding('src/runner.ts', 'agent-runtime')), [
    'src/runner.ts imports agent-runtime, and only src/runtime-client.ts may',
  ]);
  assert.deepEqual(clientBreaks(adding('src/agents/agents.store.ts', 'agent-runtime')), [
    'src/agents/agents.store.ts imports agent-runtime, and only src/runtime-client.ts may',
  ]);
  assert.deepEqual(clientBreaks(adding('src/record/record.store.ts', 'agent-runtime')), [
    'src/record/record.store.ts imports agent-runtime, and only src/runtime-client.ts may',
  ]);
  assert.deepEqual(clientBreaks(adding('src/timeline/timeline.ts', 'agent-runtime/harness')), [
    'src/timeline/timeline.ts imports agent-runtime, and only src/runtime-client.ts may',
  ]);
  assert.deepEqual(clientBreaks(adding('src/cli/main.ts', 'agent-runtime')), [
    'src/cli/main.ts imports agent-runtime, and only src/runtime-client.ts may',
  ]);
  assert.deepEqual(clientBreaks(adding('src/cli/flags.ts', 'agent-runtime')), [
    'src/cli/flags.ts imports agent-runtime, and only src/runtime-client.ts may',
  ]);
  assert.deepEqual(clientBreaks(adding('bin/wf.ts', 'agent-runtime')), [
    'bin/wf.ts imports agent-runtime, and only src/runtime-client.ts may',
  ]);
  assert.deepEqual(clientBreaks(adding('bin/nemia.ts', 'agent-runtime')), [
    'bin/nemia.ts imports agent-runtime, and only src/runtime-client.ts may',
  ]);
  assert.deepEqual(clientBreaks(adding('src/agents/agents.store.ts', 'agent-runtime/vocabulary/x')), [
    'src/agents/agents.store.ts imports agent-runtime, and only src/runtime-client.ts may',
  ]);
  assert.deepEqual(clientBreaks(adding('src/tick/tick.verb.ts', 'agent-runtime/vocabulary')), [], "the vocabulary is any file's");
  assert.deepEqual(clientBreaks(planted(CLIENT, (imports) => imports.filter((m) => !isRuntime(m)))), [
    'src/runtime-client.ts imports no agent-runtime: CLIENT names the wrong file',
  ]);
  assert.deepEqual(
    clientBreaks(
      planted('src/views/views.verb.ts', (imports) =>
        imports.filter((m) => m !== CLIENT && m !== 'src/steps/steps.verb.ts' && m !== ENGINE_VERBS_FILE),
      ),
    ),
    [
      'src/views/views.verb.ts is a verb and reaches src/runtime-client.ts through none of its imports: the verbs reach the runtime through the client',
    ],
  );
  assert.deepEqual(
    clientBreaks(planted('src/meter/meter.verb.ts', (imports) => imports.filter((m) => m !== CLIENT && m !== ENGINE_VERBS_FILE))),
    [
      'src/meter/meter.verb.ts is a verb and reaches src/runtime-client.ts through none of its imports: the verbs reach the runtime through the client',
    ],
  );
  assert.deepEqual(clientBreaks(adding(CLIENT, 'src/tick/tick.verb.ts')), [
    'src/runtime-client.ts imports src/tick/tick.verb.ts, a verb: the client is beneath every verb',
  ]);
});

test('REFUSED: a verb that reaches the client only through a verb that no longer does; the link through a verb is let through', () => {
  const linked = { ...packageSources(), 'src/plan/plan.verb.ts': ['src/start/start.verb.ts'], 'src/start/start.verb.ts': [CLIENT] };
  assert.deepEqual(clientBreaks(linked), [], 'plan.verb.ts reaches the client through start.verb.ts');
  assert.deepEqual(clientBreaks({ ...linked, 'src/plan/plan.verb.ts': [] }), [
    'src/plan/plan.verb.ts is a verb and reaches src/runtime-client.ts through none of its imports: the verbs reach the runtime through the client',
  ]);
  assert.deepEqual(clientBreaks({ ...linked, 'src/start/start.verb.ts': ['src/plan/plan.verb.ts'] }), [
    'src/plan/plan.verb.ts is a verb and reaches src/runtime-client.ts through none of its imports: the verbs reach the runtime through the client',
    'src/start/start.verb.ts is a verb and reaches src/runtime-client.ts through none of its imports: the verbs reach the runtime through the client',
  ]);
  assert.deepEqual(
    clientBreaks({ ...linked, 'src/plan/plan.verb.ts': ['src/start/start.store.ts'], 'src/start/start.store.ts': [CLIENT] }),
    [
      'src/plan/plan.verb.ts is a verb and reaches src/runtime-client.ts through none of its imports: the verbs reach the runtime through the client',
    ],
    'through a verb, never a store',
  );
  const throughNone = (imports: readonly string[]) =>
    imports.filter(
      (m) =>
        ![
          'src/start/start.verb.ts',
          'src/summary/summary.verb.ts',
          'src/views/views.verb.ts',
          'src/standing/standing.verb.ts',
          'src/rest/informer.verb.ts',
          'src/inbox/card-look.verb.ts',
          'src/inbox/waited.verb.ts',
          CLIENT,
        ].includes(m),
    );
  assert.deepEqual(clientBreaks(planted('src/inbox/inbox.verb.ts', throughNone)), [
    'src/inbox/inbox.verb.ts is a verb and reaches src/runtime-client.ts through none of its imports: the verbs reach the runtime through the client',
  ]);
});

test('the controllers folder holds verbs alone, and only the daemon imports them', () => {
  assert.ok(Object.keys(packageSources()).some((f) => f.startsWith(CONTROLLER_FOLDER)));
  assert.deepEqual(controllerFolderBreaks(packageSources()), []);
});

test('REFUSED: a feature that imports a controller, and a file in the controllers folder that is no verb', () => {
  assert.equal(controllerFolderBreaks(adding('src/tick/tick.verb.ts', `${CONTROLLER_FOLDER}factory.verb.ts`)).length, 1);
  const loose = controllerFolderBreaks(planted(`${CONTROLLER_FOLDER}loop.ts`, () => []));
  assert.equal(loose.length, 1);
  assert.ok(loose[0]?.startsWith(`${CONTROLLER_FOLDER}loop.ts`));
});

test('the client and the verbs import one another with no cycle', () => {
  assert.deepEqual(verbCycles(packageSources()), []);
});

test('REFUSED: a cycle between two verbs, a longer one, and one through the client', () => {
  for (const [file, mod] of [
    ['src/meter/meter.verb.ts', 'src/tick/tick.verb.ts'],
    ['src/start/start.verb.ts', 'src/tick/tick.verb.ts'],
    [CLIENT, 'src/views/views.verb.ts'],
  ]) {
    const found = verbCycles(adding(file, mod));
    assert.equal(found.length, 1, `${file} → ${mod}: ${JSON.stringify(found)}`);
    assert.ok(found[0]?.includes(file) && found[0].includes(mod), `${file} → ${mod}: ${JSON.stringify(found)}`);
  }
});
