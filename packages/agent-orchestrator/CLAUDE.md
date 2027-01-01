# packages/agent-orchestrator — the in-process `nemia` (`wf`, its alias)

Workflows as folders of markdown, runs of their steps, a tick that files and admits them on the runtime, and the verbs a person uses:
run slots, worktrees, where a run's branch stands, what a check means, budgets across tries, gates, the inbox, factories, stats, agent definitions. What
it holds today that is a candidate for the runtime is in `docs/architecture.md`, *Who owns what*.

The `nemia` a person types is the client in `apps/cli` (`apps/cli/CLAUDE.md`): every store verb is its command, whose words are
`objects`' `COMMAND_WORDS`, and reaches the store through the api. Its entry in the table here spreads those words and keeps its `input`
and `handler` alone (`Served`, the api calls it), and this CLI no longer names it (`namedIn`). `bin/nemia.ts` and `bin/wf.ts` are the
in-process CLI, the old path, which serves the verbs about this machine (`objects`' `MACHINE_VERBS`) alone, and what
`test/held-commands.baseline.ts`' `KEPT` names, each with why (`doctor`'s help and `doctor carry`, and `daemon
--json`, which the client spawns to start this machine's daemon on demand): exported as `agent-orchestrator/bin` and `/bin/wf`,
resolved and spawned by `apps/cli/src/local.ts` alone, and no package declares them as its bins. `commandBreaks` refuses a store verb
this CLI serves that `KEPT` does not name (`heldBreaks`). A test reaches a store verb's handler through `test/typed.ts` (`typed(argv,
…)`, read by the entry's own words; `handled(ENTRY, input, …)`; `told`, a story's `main`), and asserts the data it answers — of a
start, the `facts` the api answers the client to word (`factsOf`, `startedFacts`), of a removal its `forgot` (`test/forgetting.ts`); the
lines a person reads are the client's, held by its tests.

## Files to copy from

Written to the shape `docs/architecture.md` states as rule 5, each held by tests that fail when it is bent. Start a new one from the one
of its kind, never from an older file that looks alike:

- **A state that is written** (one file or a few, moved by verbs and the pass): the store's pause.
  `contracts/pause-machine.contract.ts` declares the words and the laws and reads nothing of `src`; `src/pause-machine/pause-machine.ts`
  is the mode read afresh, the one move function, and what a mode means as tables; `src/pause/pause.store.ts` alone writes the file and
  asks the function before each write; `src/pause/pause.store.test.ts` walks every mode and event against both, and refuses another
  writer.
- **A state written as several marks that combine**: a person's marks on a run. `contracts/run-marks.contract.ts`,
  `src/run-marks/run-marks.ts` (a word for every set of the marks, so no set of files is unreadable), `src/runs/marks.store.test.ts`.
- **A state worked out on every pass and never written**: whether a run has ended. `contracts/run-ending.contract.ts` and
  `src/run-ending/run-ending.ts`: one table over the closed type, which each reader asks in place of a list of its own. No move function
  and no writer: there is nothing to write.

## Folders

- **A control loop is a controller, in `src/controller/<kind>.verb.ts`**: the loop and its pace alone, its pass in its kind's folder, started by `up`; any other loop is a sweep on `paced` (`src/pace/paced.verb.ts`, which both name their wakes and their backstop on) in its feature's folder (`docs/architecture.md`, *The controllers*). `test/boundary.test.ts` holds the folder: every file a verb, and only `up` imports one.
- **The source (`src`, `bin`, `place`) is under `noUncheckedIndexedAccess`, and lint refuses a `!`** there (`.oxlintrc.json`, held by
  `packages/agent-orchestrator/test/index-reads.test.ts`): say what an absence means (the refusal or the miss the code already gives),
  never a cast or a default the contract does not give. A dictionary read stays a plain read, its `undefined` handled, with no
  `Object.hasOwn` guard put in front of it: that changes what a prototype key reads. The tests' own `test/tsconfig.json` leaves the
  flag off. `text.split(sep)[0]` is `firstPiece` (`src/piece/piece.ts`).
- **`src/store-files/` makes, opens, moves and removes the paths the store keeps**, and gives each file a step leaves a row. What needs a
  kept path (under `runs/`, `worktrees/`, `checks/`, `caches/`, `clones/`, `frozen/`, `files/`, `inbox/`) is a function of one of its
  stores, which is handed the store's root and names (a run, a step, a digest, an id), never a ready path: `paths.store.ts` the bottom,
  `step-files`, `run-files`, `frozen-files` and `upload-files` over it. `test/store-paths.test.ts` refuses the call in any other file, and excepts
  none; a path is followed through a function of the same file, one an object of the file holds and is called on it, a loop's variable, the
  callback of a list's method and a destructured variable. It is not followed through the callback of any other call (`Effect.map`,
  `then`) or another file's function that is not in its `ROOTS`, one its object holds among them: what still reaches a kept path so is named
  in `docs/architecture.md` (*The store's files are one layer's*), and is no example to copy.
  A listing is due while the run's `revision` is past its `products_seen` and a folder's step stands past what its row was listed at
  (`listingDue`), so any write of the run has it looked at, and a second look writes nothing. A test that wants
  rows writes the files, signs the step off in the record (`handedOff` its own task) and calls `products.list(id)` of the Run door, which
  is a promise (`Effect.runPromise`): it reads the disk off the thread. A read of a step's files goes through `read.verb.ts` there, never
  the folder: a finished run's are answered from the rows, and a run's own read walks no folder of a step at work. A folder a run leaves
  behind has one row (`run_folders`, `folders.store.ts` its one writer) and no file in it any: a new kind of folder is a case of
  `runFolderOf` and its contract, found by `runFoldersThere`, and sized by the disk sweep's walk (`placeAt`, `src/disk/disk.ts`), never by a
  walk of its own. Bytes no row names are a row of `strays` (`strays.store.ts` its one writer), found off that same walk, and what is done
  with one is a law of `contracts/stray.contract.ts` first. A test that wants sizes calls `products.measured` with the stamp `products.holders()` answers.
- **A test beside its file reaches the package's helpers one folder further up** (`../../test/door-walks.ts`), and the shared ones by the
  test kit's entries (`test-kit/scratch`, `test-kit/checkpoints`), never by a path.
- **The store's root is a service, `StoreRoot` (`src/config/root.store.ts`), given where a program is composed** —
  `src/cli/main.ts` and the api's `app.ts`, each from `WF_ROOT` through `storeConfigLayer(env)`, which gives the store's settings beside it (`StoreConfig`) — and a store function takes it as a
  required `home: string` with no default. `test/root-given.test.ts` refuses by name a new module-level root, a parameter defaulted to
  one, and a line of a body that reads one, with no baseline: none is left. A test imports `src` at its head and hands its store
  as an environment record (`const ENV: Env = { ...process.env, WF_ROOT: ROOT }`) to `runOver`, `runGiven`, `staged({ …, env })`,
  `typed(argv, e, undefined, place, ENV)`, `engine(ENV)` and `configGiven(ROOT, ENV)`; only `test/ambient.ts` writes a `WF_` variable
  as it loads (`tools/guards/test/env-given.test.ts`).
- **`src/factory/servers/` is the store that already takes its root by parameter**: `servers.store.ts`'s functions take a required
  `home: string` first, read from `StoreRoot` by `servers.verb.ts`'s handlers, which take their input alone, and by
  the pass, which `advanceRun` hands to `filedAt` (`src/tick/told.verb.ts`). Copy it for a new per-factory file.
- **Every test process starts with `WF_ROOT`, `AE_ROOT` and `HOME` pointed at throwaway folders** (`test/ambient.ts`, the first of
  the config's `setupFiles`), and the throwaway home carries a test git identity: a test that names no store of its own reads the throwaway
  (`STORE`), and `os.homedir()` answers a throwaway too. The root-less helpers of `testing.ts` (`addFactory`, `readFactories`, …) read
  the process's `WF_ROOT` when called: a test with a store of its own calls their `…At(ROOT, …)` forms (`src/factory/factory.store.ts`). A test that needs the person's own home reads `REAL_HOME`.
- **A test is given its place by name**: `const stand = eachTest(testPlace);` with `runOver(runEngine, () => stand().layer)`
  (`test/placed.ts`), new for each test, and a verb it answers itself it answers with `placeOver` (`test/place-over.ts`), never a
  planted folder. The test place's merge is by file, with no rename, ignore rule, hook, lock or deadline: a test that needs one of
  those keeps `gitPlaceLayer`, in a boundary file.
- **A git place verb is a generator that yields each git command**, so one body answers `ask` (off the loop) and `askNow`
  (`spawnSync`); it reads its request first (`asked.ts`), and a throw is unread in one sentence.
- **A person's hand on a repository is on the handle** (`World`, `place/memory/world.ts`): `staged`, `takeBack`, `putBack` beside
  `stage` and `commit`, and `changed`, the paths a commit changed; `gitWorld` (`test/git-world.ts`) is its git side, and a test reads
  no `.git` path.
- **A test names its engine with `const engine = eachTest(testEngine);` (`agent-runtime/testing`) and `engineOf(engine().layer)`**:
  `settle(id, phase, end)` takes what the attempt ended with as an object (`{ closeout, exitCode }`), and a `say` or a `stop` is
  refused as the runtime refuses it (say to a task settled `running` first).
- **A person's story is told as one `describe`, on `story` and its stage** (`test/story.ts`): `const stage = staged({ runWith, main,
  engineOf })` at the file's head, after its environment is set, and in the describe `const s = story(test)`, each checkpoint
  `s.test(name, body)`, a test of the describe, so a citation of its name resolves; once one fails the rest are filed skipped, naming
  it. Its setup is a `beforeAll`, its teardowns through `teardowns()` (`test-kit/checkpoints`), and a `Date` it fakes is held across
  its tests by `heldDate`, since the kit's seat restores the timers after each. The stage is new for each top-level test or describe:
  the test place, the engine's stand-in with `settle` and `e`, `runWith`, `runPlaced`, `main`, and `clock()`. A table is one
  `describe` whose rows are its tests, filed at collection, beside its feature (`src/<feature>/<feature>.test.ts`), or in
  `test/assess-<area>.test.ts` for `assess` across features, its builders from `test/assessed.ts`.

## Keys, agents and folders

- **After a verb, a flag or a help line changes**, in `objects` or here, write `docs/cli.md` again
  (`node packages/agent-orchestrator/test/cli-reference.ts`, from the repository's root) and Nemia's verbs skill (`REGENERATE`,
  `src/nemia/verbs.verb.ts`), or CI refuses the stale one.
- **A key is added to objects' `NODE_KEYS` first** (`packages/objects/src/workflow.ts`), with its Schema in `NodeKeys` and its form in
  `NODE_KEY_FORM`, each typed so that one left out does not compile; then to `NODE_KEYS` in `src/step/step.ts`, the parser's copy, typed
  `typeof` objects' list, and the tables typed by its `NodeKey` (`NODE_KEY_MEANINGS`, `frozenStepFields`, `COUNTS` for a count). The api
  reads objects' (`WorkflowStepSpec`, `specOf` and the builder's form in `apps/api/src/workflows/`); the board's mirror with `UNSET`
  (`apps/web/src/lib/builder.ts`) and its schemas with `StepKeySchema` (`apps/web/src/lib/api/library.ts`) are lists still to go, counted
  in `tools/guards/test/step-keys.test.ts`, which refuses any other list of the keys. A template places it too, or its export
  refuses it by name: `PLACED` and `stepOf` (`template/draft.ts`), `OVERRIDES` (`template/layout.ts`), `stepFile` (`factory/applied/render.ts`).
- **A key renamed in `NODE_KEYS` is still read under its old name**: `FORMER_KEYS` (`former/former.ts`), which the agent's `keys` in
  `FrozenStepSchema` read, `formerStepFields` (`folder/frozen-step.model.ts`), `asNamed` in `runRecord`, `keysWritten` in `src/roster/roster.ts`,
  `formerKeyWritten` in the renders, `formerKeyLines` at `wf start`.
- **An agent's own key renamed is read through `FORMER_OWN_KEYS`, and its words through `harnessPromptNamed`** (`former/former.ts`):
  in `parseAgent`, `asNamed`, `unreadReading` (`src/roster/roster.ts`) and `formerKeyLines`; `FORMER_KEYS` is typed
  to step keys and cannot hold one.
- **A key added to `AGENT_KEYS` that is no role key is excluded in three places** (`ROLE_KEYS` in the api's `builder.ts` and in
  `src/roster/roster.ts`, the web's `lib/agents.ts`); a key naming a file beside the agent is digested by `agentVersion` and by
  `workflowVersion` (`src/folder/version.store.ts`).
- **A folder is read with its places** (`lookupRoots`): a version is checked with the places it was listed with (`skillsAt`), and who
  names an agent is read in every place that falls back to it (`repoUsers`).
- **A team is whole with its `agents/` and `skills/`**: a test that copies a workflow folder copies both, as `teamCopy` copies the
  tests' team (`test/fixtures/team/`).
- **A Claude Code step's instructions are in `prompt.md` of its rendered folder, `frozen/<hex>/` (`agentFilesAt`)** and its brief is its own note (`briefBody`); a step
  whose rendered folder is gone is told its skills whole in the brief (`unrendered`, `toldOf`).
- **A step's `body` opens with the heading of its agent's instructions** (`LAYER_HEADINGS`, one per layer `headedLayers` composes): a
  screen that quotes the step reads its own words, `ownNote` (`ending/ending.ts`), as `toDecide` does.
- **The board's listing of a step is resolved; its file is not**: write a step's own keys (`ListedStep.own`). A key the parser converts
  is written back in the form the file has (`contextText`). Code outside the package reads a step's frontmatter by calling the
  package's readers (`splitFrontmatter` for the block, `readFrontmatter` for its YAML, both from `agent-orchestrator/workflow`), never a
  parser of its own.
- **A test that needs a realistic folder reads the tests' team** (`test/fixtures/team`, `test/team.ts`), never a shipped one: a
  person's factories get no workflow or agent from the package but the two Nemia ships, `stats-review` and `instructions-review` (`workflows/`: their agents Argus and Themis
  and their skills in the root's `agents/` and `skills/`, `BUILTIN_WORKFLOWS`), which `test/stats-review*.ts` and `test/instructions-review.test.ts` run on their own fixtures and `test/nemia-shipped.test.ts` holds.
- **The api reads `agent-orchestrator`, `agent-orchestrator/run` and `agent-orchestrator/workflow`**, its tests with
  `await import`: the api's typecheck fails on a name a subpath no longer exports, so before moving a name out of `run.ts` or
  `workflow.ts`, re-export from `run.ts` what the api reads there.

## Refusals

- **A refusal of a start, of filing a card, or of a factory's making from a template, takeover or upgrade says its ways out as data**:
  `details.remedies`, built in `src/fixes/fixes.ts` and, for an upgrade, `src/fixes/upgrade-fixes.ts`, for a make or a takeover,
  `src/fixes/make-fixes.ts` (a row of the test beside each) and never in the message, which says only what went wrong. A condition carries no ways out, so its words keep theirs (`faultWords`, `settingWords`). A caller that holds the refused call hands it in, and a
  way out then ends with that call made again. What a message of `src` still says as a `nemia` command is counted by file
  (`tools/guards/test/refusal-commands.test.ts`), and the count only shrinks.
- **A new refusal chooses its kind, never a status**: the api reads the kind off `agent-orchestrator` and answers it by one
  map (`refusedAs` and `statusOf` in `apps/api/src/objects/refused.ts`), its status the one its `objects` error class declares; a
  plain `Error` there is a 500. The classes are `NotFound`, `AlreadyExists`, `Conflict`, `Invalid` and `Forbidden`
  (`src/refusal/refusal.ts`), each answered as the `objects` class of its name; `AlreadyExists` is a `Conflict` class at 409 whose
  reason says so.
- **Every refusal carries `details`**, `objects`' `StatusDetails`: `kind` and `name` name the served object (`objects`' `KINDS`) that
  holds what is refused, and `causes` what made it. A step, a try or a session names its `Run`, with a cause `field` such as
  `steps[<name>]`. A cause's `field` is the key's path in the served object (`spec.workflow`, `metadata.labels`, `steps[<name>]`), or
  `query.<param>` for a list's or a read's query, whose refusal names no object (no `kind`, as Kubernetes answers a bad list option).
  The steps that hold what a `Conflict` is about are `details.users`; a `Forbidden`'s reason is
  `details.causes[0].reason`, and its `details` is required. A cause code is added only under `packages/objects/CLAUDE.md`'s rule.
- **A cause's `field` where no served object is refused** is the flag by its key (`timeout`, `take-over`, `bind`), an environment variable as
  `env.<NAME>`, a file of the store by its name (`a2a-agents.json`, `standing.json`), and an api body or query key as `payload.<key>` or
  `query.<key>`. A refusal that is no key's names its cause by `StoreHeld`, `NotTicking`, `ServiceFailed` or `InstalledStore`.
- **A create that meets a taken name throws `AlreadyExists`**, never `Conflict`; a client that read `Conflict` to mean "there already"
  reads `AlreadyExists` in the same change. Only `apps/cli/src/objects.ts`'s `answerOf` reads `reason === 'Conflict'`; these take an `AlreadyExists` (answered as the
  `Conflict` class at 409) as a `Conflict`, and an area that turns a site into `AlreadyExists` fixes the read in the same change:
  `apps/cli/src/pair.ts:100` reads it as lapsed;
  `apps/web/src/components/agent/SkillPage.tsx:50,62` reads it as stale (it sends versioned writes only, as `WorkflowBuilder` does, so it meets none from a definition's write); `LinkRefusal.tsx:17-18`, `PairBrowser.tsx:73` and
  `apps/web/src/components/agent/SkillPage.tsx:50,62` reads it as stale; `LinkRefusal.tsx:17-18`, `PairBrowser.tsx:73` and
  `WorkflowBuilder.tsx:473` (under `apps/web/src/components`) key on status 409.
- **`tools/guards/test/refusal-details.test.ts` refuses each refusal built with no `details`**, per file, with no baseline. A helper that builds refusals for its callers (the `REFUSED` table in `pause.store.ts`)
  escapes the count: read it too. `refusalOf` in `src/refusal/refusal.ts` builds the class a version judgement chose from the `details` its door gives.

## Runs, phases and asks

- **A gate, a hold and a release are read and completed through the wait point** (`src/wait-point/`): read by `approvalOf`, `approvalsOf`,
  `holdOf` and `releasedOf`, never off the run's `approvals`, `hold` or `released`, and completed only by `WaitPoint`
  (`approve`, `lift`, `release`, `takeBack`). `test/wait-point.test.ts` refuses any other read or write; `src/record/` owns the fields.
- **The runtime's words stop here**: the orchestrator translates a runtime phase into its own status (`harnessBlocked`, `waitingOf`,
  `blockedWord`, `phaseOfView`), and the listing reads a session's block off the run's one read (`sessionBlocked`, `RunRead`), and the api and the board read only the orchestrator's words: the board compares no
  `needs-human` (`apps/web/test/structure.test.ts` refuses one). A new runtime phase is translated in `listing` and
  `phaseOfView`; put a new word beside a phase (`waitingOf`), never into it.
- **A new step status is `working` on the board until `stepState` knows it**.
- **A new step status is a state of the step machine, and its moves are edges a walk takes** (`src/step-machine/step-machine.ts`): a word
  with no state fails the typecheck, and a move `stepStatus` makes that no edge draws, or an edge no walk takes, fails
  `src/step-machine/step-machine.test.ts`; add the walk and the edge, then regenerate the README's `diagram:step` block.
- **A pin's number is the definition's revision in the definition index, and says nothing of what the files hold**: compare against a
  fresh resolve (`driftNow`, which numbers without a write), by digest, never by number, or an edit reverted reads as behind (a revert is
  a new, higher revision). A pass that pins sweeps the index first (`definitionsSwept`), so no pin takes a provisional number.
- **A run's labels are a person's record, the `labels` column of the run's row, composed on read and never written into the record** (`src/record/files.store.ts`): `runs.create` drops them, so a start writes them with `runs.labels.put` after it, and a test plants them the same way.
- **A person's fact that stops a run's asks is read by `assess`**, not only by the verbs and the tick; a line that offers a verb says that
  verb's refusal itself (each producer reads `run.pruned`).
- **A level-triggered ask cannot simply be deleted once acted on**: the verb it would let through refuses the state the deletion makes.
- **A fake closeout is flat, as a harness writes it** (`parseCloseout` nests fields under `output`); one written by hand carries every
  field its agent's `output:` schema requires.
- **A run's tries are rows, and the pass writes them as they settle** (`tries`, `checks` and `run_facts`, in the baseline `0013_tables`, `src/keyspace/schema.store.ts`): the write of a run's record makes a row for each try and check it names (`triesFiled`, `src/runs/tries.store.ts`, as `filedDue` decides), and the first pass that reads a try settled fills in its figures (`rowsDue`, `src/stats/try-rows.verb.ts`, as `settleDue` decides, through the Run door's settle), the run's own row once it is over. The stats and the costs read the rows (`src/stats/rows.store.ts`) and open no journal; a run with no `run_facts` row is not counted yet. A new figure is a column or a field of a row's `doc` and a migration of the tables, never a version of a record. `statsRecorded` writes every run's rows from its journals at once, for a test that plants finished runs. A task a run never filed counts as settled once the run is over.
- **A long-lived session's attempts are rows too** (`session_attempts`, `src/stats/session-attempts.verb.ts`, as `attemptsDue` and `attemptsGone` decide): written once a step from the views of its last tick, for each attempt under a memory limit. The runtime's report leaves out a settled task, so the row left open as an attempt starts is what finds that task's end; a task never seen running has no row. Who the session is comes off its token as its row is made.
- **How long a factory was idle is rows too** (`activity_spans`, `src/stats/idle.verb.ts`, as `activityOf` and `spanMove` decide): `activityWritten` runs once a step after its last tick, one open row at most per factory and one for all together (`factory` `''`), its `seen_ms` moved at most once a minute. Until every open run was observed after a restart, only `busy` is written: an idle reason nobody read would be a guess. The view reads these rows alone.
- **A seeded finished step with a worktree on disk owes a hand-off until its record says `handedOff`** (`handOffOwed`).
- **A run is read and written through the Run door (`RunDoor`, `src/runs/runs.store.ts`), a `Context.Reference` whose default is
  the keyspace**: a run, its card's claim and its asks are rows (`runs`, `card_claims`, `run_asks`), named `runs/<id>`, `cards/<card>/claim` and
  `runs/<id>/asks/<name>` where the door answers a name (`src/runs/run-names.ts`), and a test reads and plants them through `testing.ts` (`runRecord`, `recordText`, `plantRecord`,
  `askNames`, `runsNow` for a door run at once), never as files under `runs/`. A test that only needs a run to exist gives its programs one `runDoorMemory()`
  (`src/runs/memory.store.ts`, imported by path) and plants the run through it. A write breaking the model's `Run` is refused
  `Invalid`: build a fixture's task ids with `stepTaskId`. A run from a card is refused `Conflict` while another run from it stands,
  its claim written with its record and removed with it (`runs.forget`). An ask's refusal names the ask's name, not a path.
- **A factory is read and written through the Factory door (`FactoryDoor`, `src/factory/door/factories.store.ts`), whose default is rooted**:
  it reads the records at the `StoreRoot` a program is given, and is refused `Invalid` where none was, so a handler that yields it is run
  with `StoreRoot` given where its program is composed (`storeConfigLayer`). A test that only needs a factory to exist gives its program one
  `factoryDoorMemory()` (`src/factory/door/memory.store.ts`) and plants the factory through it (`aFactory`, `test/factory-walks.ts`); no file
  of `src` but the door's calls the stores it is over (`src/factory/door/factories.store.test.ts`, with no baseline); a caller with no door
  given opens one at its root (`doorAt`). A dry run gives its program `inDryRun` (`src/factory/door/dry-run.store.ts`), which judges the door's
  rewrite and servers write as a write does, holds them and writes none; any other write dies. A change of a factory's wiring is judged by `wiringRefusal` (`src/factory/wiring/wiring.ts`), whose contract a new rule of the wiring
  is a law of, not a row of a test.
- **A card is read and written through the Card door (`CardDoor`, `src/cards/cards.store.ts`), rooted as the Factory door is**: the
  inbox's verbs are programs that yield it, so a test runs one with its root given (`Effect.provideService(program, StoreRoot, root)`;
  `Effect.runSync` throws the refusal itself), or gives it `cardDoorMemory()` (`src/cards/memory.store.ts`) and files the card through
  it (`aCard`, `test/card-walks.ts`). A verb left unyielded still typechecks and does nothing: run each one. No file of `src` but the
  door's calls `cardFiles` (`src/cards/cards.store.test.ts`).
- **A workflow is read and written through the Workflow door (`WorkflowDoor`, `src/workflows/workflows.store.ts`), rooted as the
  Factory door is**, and addressed by a `WorkflowDir` minted where a folder is resolved (`workflowFolder`, `workflowDirAt`), never
  branded from a plain string with `WorkflowDir.read` outside the model and a stored record. A test that only needs a workflow to exist
  gives its program one `workflowDoorMemory()` (`src/workflows/memory.store.ts`) and writes it through the door (`aWorkflow`,
  `test/workflow-walks.ts`); no file of `src` calls the folder's stores, which read the disk whatever door was given
  (`src/workflows/workflows.store.test.ts` refuses one). A
  run's steps are a program (`stepsOf`, `src/steps/steps.verb.ts`): a frozen record's need no door and no root, and an unfrozen one's
  folder is read through the door at the program's `StoreRoot`, refused `UnloadedFolder` where it does not load, as a frozen record is
  where the steps it names do not read (`unreadSteps`). A
  write's version is judged by `workflowVersionRefusal` (`src/folder/folder.ts`), whose contract a new rule of the version is a law of.
  The door's read and write find a workflow's agents and skills through the Agent and Skill doors, so a program given
  `agentDoorMemory()` and a store's root reads a files workflow's agents from the memory; `workflowDoorMemory(defs?)` takes the agent
  and skill doors it reads through (`doorFrom`, `test/door-walks.ts`), and given none yields the program's, rooted. The version
  (`workflowVersion`, a program) finds them through the same doors, an agent's skills counted as found beside the workflow
  (`AgentAt.skills`), and so do the pass's revisions (`passRevisions`, a `Cache` per read) and the start: a test that runs a start,
  a pin or a version gives it `StoreRoot` or the doors' memory. Its digest is the files' reader's but in two cases, each pinned run
  reading as drifted once: an `agent:` name `AgentName` refuses reads as missing, and an added skill whose `SKILL.md` is no regular
  file as null.
- **An agent and a skill are read and written through the Agent and Skill doors (`AgentDoor`, `src/agents/agent-door.store.ts`;
  `SkillDoor`, `src/skills/skill-door.store.ts`), rooted as the Factory door is**: a handler that yields one is given `StoreRoot` where its program is composed, and a
  test that only needs an agent or a skill to exist gives its program `agentDoorMemory()` or `skillDoorMemory()` (`anAgent`,
  `test/agent-walks.ts`; `aSkill`, `test/skill-walks.ts`). No file of `src` calls their stores, which read the disk whatever door was
  given (`src/agents/agent-door.store.test.ts` refuses one). A new rule of which root wins is a law of `contracts/lookup.contract.ts`, and of a definition's version a
  law of `contracts/definition-version.contract.ts`, not a row of a test.
- **A template is read and written through the Template door (`TemplateDoor`, `src/template/door/templates.store.ts`), whose default is
  rooted** as the Factory door's: a program that yields it — the template verbs, `nemia factory add --template`, diff, upgrade and resolve, the
  factory controller (`reconcileFactory`) — is given `StoreRoot`, and a test runs it with one
  (`test/templated.ts`) or gives `templateDoorMemory()` (`src/template/door/memory.store.ts`). The door checks a tree's name and paths
  (`TemplateTreeWrite`), never the template's lint: a verb that must refuse a template that does not pass checks it first (`checkedTree`).
  A `--template <name>` and a factory's recorded name are resolved by `templatePlace` at `BuiltinTemplates`, before the door: a test
  gives a scratch folder of its own (`withBuiltins`, `test/templated.ts`), never `packages/templates`.
- **A subscription and its delivery are read and written through the Subscription door (`SubscriptionDoor`,
  `src/subscription/subscription.store.ts`), and the feed through the Feed door (`FeedDoor`, `src/feed/feed.store.ts`), each rooted as the Factory door is**: a program that yields
  one is given `StoreRoot`, or a test gives it `subscriptionDoorMemory()` or `feedDoorMemory()` (each a
  `memory.store.ts` beside its store). A synchronous caller still on the subscriptions' spellings (`listSubscriptions`, …)
  reads the keyspace at the root it hands them whatever door was given (`src/subscription/subscription.store.test.ts` refuses one);
  none is left on the feed's: its tests play it through `test/feed-sync.ts`, the door's Effects run where they are called. The feed's fold memo is `emitFeed`'s, never the layer's.
- **Subscriptions and deliveries, tokens, and cards and their tries are records of the keyspace**, each kind's
  door one engine over it (`<kind>Records`) and its stand-in the same code over a keyspace in memory. No file is read for one: a test
  plants a record by its row (`plantCard`, `plantFactory`, `plantStandingToken`, the testing entry), and a store that holds an
  earlier release's file of one, or a journal file of the runtime, is refused at its first open (`formerRefusal`,
  `src/keyspace/former-records.store.ts`). So is one that holds a run an earlier release did not convert (`unconvertedRefusal`,
  `src/keyspace/unconverted-runs.store.ts`): a test that takes a store's migrations back below it plants its runs with `agentFiles`. What stays
  in files is `STORE_FILES` (`src/store-files/store-files.ts`), which `docs/database.md` draws.
- **A proposal is read and written through the Proposal door (`ProposalDoor`, `src/proposal/proposal.store.ts`), over the keyspace**
  (`src/keyspace/keyspace.store.ts`, `<root>/db/state.db`, one SQLite file), rooted as the Factory door is. A proposal is a row of the
  `proposals` table (with Files), its objects (`spec.objects`) and what it replaced
  (`status.before`) Files of its factory named by the columns `objects_file` and `result_file` (foreign keys to `files`), and the rows
  of `proposal_objects` listing each object without its spec with the lines an applied proposal added and removed, stored when it
  applied. A list reads rows alone and `inPhases` filters on the `phase` column, so only a read of one proposal (`read`, `inPhases`'s
  matches) opens its Files. A row is written by the shared table write (`tableWrite`, `src/keyspace/tables.store.ts`, reached as
  `KeyTxn.put`): decided by `keyspaceWrite` against the row's revision, its Files judged by `pointersHold`, one row added to `changes`
  (the log a watch of the kind replays), `store_revision`'s head moved, all in the caller's transaction; one counter serves every table, and a
  watch is asked by `Keyspace.sinceKind` and refused `gone` (410) below the compacted revision. Its
  methods answer Effects that may suspend, with no synchronous layer: a test runs a program that reaches it with `runPromise`
  (`walkedOn`, `acted` and `settled` in `test/door-walks.ts`; `reconciled` in `test/templated.ts`), given a root or
  `proposalDoorMemory(root)`, a keyspace in memory, its Files' bytes under the root. A write back's `resourceVersion` is the revision it read, refused `Conflict` where the
  proposal moved since; an empty one overwrites. A change of the keyspace's tables is a migration appended to `KEYSPACE_MIGRATIONS` (`src/keyspace/schema.store.ts`, after the baseline `0013_tables` and `0014_kine_dropped`), never
  an edit of one there; then write `docs/database.md` again (`node packages/agent-orchestrator/test/database-schema.ts`, from the repository's root) and give a new table its sentence in `TABLE_ABOUT`, or CI refuses the stale document. A test that opens a second client of one file, or closes one, uses `keyspaceIn` with a scope of its own, and
  never races two clients of one process on a file: `node:sqlite` waits for a lock on the event loop.
- **The factories' records, the frozen store's records, the conversion marks and the definition index are rows of doc tables** (`factories`,
  `access`, `servers`, `applied`, `frozen`, `conversions`, `definitions`: `namespace`, `name`, the two revisions and a `doc` text), each named after the segment of the key it was under, so every key a hub, a controller or a pointer says is as it was
  (`tableKeyOf`, and `tableRowOf` its inverse, in `keyspace.ts`). A door reads one by `docGet`, `docList` (a prefix of the name is a range of the
  primary key) and writes it by `docWrite`, or in a transaction by `KeyTxn.put`; a key under no table dies, so no code reads or writes a row nobody else sees. The index is only rebuilt by the sweep from the files; a definition stays a file in git.
  The tests reach a row through `testing.ts`, which routes such
  a key (`plantKey`, `recordText`, `keysUnder`, `dropRecord`).
- **A File is an upload of the layer (`Uploads`, `src/store-files/uploads.store.ts`), over the keyspace**, rooted as the
  Proposal door is: a test gives a program `uploadsMemory(root, keyspace?)` (`src/store-files/uploads-memory.store.ts`), its bytes under the root it
  is given, and walks it with `test/file-walks.ts`. A File is a row of `files`. A card or a proposal names one by a column that is a foreign key to `files`; the keyspace refuses a write whose row names no live File (`KeyRefused`, `dangling`) and the delete of a File a live row names
  (`referenced`), each naming the key at fault in `pointer`. Cards keep their Files through the prune's inbox scan until they are records.
- **A file written back is decoded by a `StructWithRest`**: a `Struct` strips the keys it does not name, and a record written by a newer
  tick keeps them. `Struct({})` accepts an array; a struct with a key refuses one. A frozen step is decoded by `FrozenStepSchema`
  (`folder/frozen-step.model.ts`), a field per `NodeKey`: a key added without one fails the typecheck.

## The feed

- **Build a line's fields, never spread another's**: the fold keys on `involved`, not on `run`/`step`, so a hand-built fixture that
  spreads a run's line and adds a `step` keeps the run's `involved` and folds under the run.
- **A one-shot is counted off the feed's own lines**, under its reason, what it is about, its try and its note (`onceKey`, `oncePast`),
  never remembered and never a thing's last word: counting by place cannot tell two offers of one fact from two facts. A run's new
  one-shot is offered from `word-feed.verb.ts`, off what the pass already read, the store's from `storeOnce` (`feed.ts`), off the pause
  the pass read (`readPause`, handed to `emitFeed` as `pause`), and the note is what tells one occurrence from another.
- **A standing word of no run is kept in the fold under a key of its own** (`conflictsKey` in `feed.ts`), never `Run/` or
  `Step/`, so no `removed` forgets it: a factory's conflicts, read off `conflictsNow`
  (`src/tick/store-step.verb.ts`) and decided by `conflictsDue` (`contracts/conflicts-said.contract.ts`), handed to
  `emitFeed` by the pass.

## The tick

- **The informer keeps each card's parse by its file and its text** (`cards`, `src/inbox/card-reads.ts`), across passes and requests, and
  the kept parse is frozen: nothing may mutate a listed card's `labels`, `from`, `after`, `files` or `model` in place.
- **A command that lives as long as its process is an Effect run by `runMain`** (`src/daemon/up.verb.ts`, run by `wf up` and the api's
  `src/main.ts`): what it holds is taken with `acquireRelease` in its scope, never let go in a signal handler, and a signal exits 128 +
  its number once the scope is closed.
- **A verb is a program over `EngineService`**, run by its caller with `runWith` (`runtime-client.ts`), and reads the engine with
  `asked`. `await e.view(id)` compiles and answers the Effect itself, unrun: only `typescript/await-thenable` in `npm run lint`
  refuses it.
- **Admission is the runtime's**: the orchestrator files a task `queued` with its `priority` (`stepMomentum`, `MOMENTUM`), and `engine(env)`
  hands the runtime the ceiling and the pools. A new engine verb is a row of `ENGINE_VERBS`, its phase and what it changes of a task
  (`src/engine-verbs/engine-verbs.verb.ts`), which the typecheck demands; an admitted task starts on the runtime's next pass.
- **Every test file that ticks a store sets `WF_VERIFY_REST=1`**, and a new input of a finished run's pass goes into the run's stamp (`stampsOf`, `src/runs/records.store.ts`) (and
  into the informer's read of it, `informerRead` in `src/rest/informer.verb.ts`, whose `informedOf` decides): what the stamps miss is
  missed for good. The informer beside it (`src/rest/`) holds each run's
  judgement for a daemon, a run at rest as its summary alone (`RunSummary`, `src/summary/run-summary.verb.ts`) with its whole judgement
  only among the `WHOLE_KEPT` asked latest: the readers of many runs read summaries (`informedSummaries`), the run's object and the pass
  the whole judgement (`informedJudgements`), and `informedOf` says which entry serves which. Filled by the pass and read by the api's run object and sub-resources, checked against the same
  inputs before it is served and rebuilt on a restart: a new input of a run's judgement goes into what it checks too. A judgement's
  views are those of its own run's tasks and its parents', each task's brief left out (`BRIEF_LEFT_OUT`, `src/summary/judgement.verb.ts`):
  read a task's brief through the engine (`stepTold`), never off a judgement. The Run door shares long texts across the records it reads
  (`src/shared-text/shared-text.ts`). A read through the informer (`informerRead`) waits while the first pass of a process that ticks
  fills it (`firstPass`, closed by the api's `main.ts` before it listens, opened by `informerFilling`'s end and `up`'s), and the pass reads
  through `informerReadNow`, never the waiting door; the run object and its sub-resources are served by the informer, never the runs' lists; the run read alone is stamped with its row's revision and laid with its wall time and clock from the row's status record (`runRowOf`). **The runs' lists are served by the `runs` table**
  (`src/run-list/run-list.verb.ts`): a run is one row, its record, markers, status and stamp in columns, its asks, words, claims on the runs it
  started and the markers `nemia delete runs` keeps in the rows that hang from it (`run_asks`, `run_said`, `run_children`, `run_forgetting`), a card's claim in
  `card_claims`, and a person's labels, with those the status carries, in `labels`. A list, the list asked by a field, a watch's first state and
  its replay are queries that count, select, order and page in SQL and decode only the status of the page's rows (`test/list-reads.test.ts`).
  The run controller is the one writer of the status columns, in every process that ticks: the pass writes each run's observed status into
  the run's row, in the transaction that judged it (`runStatusesWritten`), only where it differs from the row's (`recordDue`); the times measured to the read
  (a going run's `wallMs` and `clock`) are left out of what is compared and anchored to be laid to the read's instant (`clockNow`, proved by
  `contracts/run-clock.contract.ts`); a run it could not judge is recorded as left unjudged, with its words and its state. A list only reads: a
  process that runs no controller shows what the controller last wrote, so a harness that plants runs takes one pass of it first
  (`runStatusesPassed`). A write moves the run's stamp where `runWriteMoves` says (`contracts/run-write.contract.ts`: a status moves nothing, a person's
  marker leaves the facts), and the memory stand-in is the same code over `:memory:`.
- **A warm pass reads what moved, and judges a run once.** The Run door's stamp is a column of the run's row, so a pass reads the rows of the runs not
  finished and no other. The proposals' phases are a column
  (`proposals.inPhases` filters on it and opens only the Files of the proposals it answers). A run the pass advanced without acting is
  judged once, off the views its advance read (`judgementOfRead`, handed to `informedJudgements` as `made`), where those views are every
  task it has and it waits on no run; any other is judged off a listing. `WF_VERIFY_REST=1` compares each judgement the pass made with one made afresh.
- **A store a GET reaches reads the disk through `fileReads`** (`src/file-reads/file-reads.store.ts`), never `node:fs` straight: one left on `fs`
  asks its paths again in each request, which `apps/api/src/request/frame-reads.test.ts` counts. A read a write judges by stays on `fs`. A
  Buffer it returns is shared: never write into it. A GET that writes
  what it then reads judges that write with `FileReads` given `undefined`, as `renderStaged` does, or it answers what it
  replaced.
- **A served kind's `resourceVersion` is the highest revision of the records it is made of** (`WATCHED_KINDS`, `src/list-watch/kind-watch.ts`: each
  prefix of the keyspace a kind reads, and the object a key under it names): a new input of a kind's object that is a record goes into its
  table, or the object changes without a revision and a watch from one never sends it. What the informer judges from other records (a card's
  `status.state` and `runs`) moves no revision yet. A Run is at the revision of its status record. A definition stays a file and is indexed (a row of the `definitions` table, `<scope>/<kind>/<name>`,
  `src/definition-index/`, swept by the daemon every 2 s through `recordDue`): a new place definitions are read from goes into
  `definitionsFound`. A definition is numbered with no write (`definitionsNumbered`, `indexedRevision`, proved by
  `contracts/indexed-revision.contract.ts`): its record's revision where the record still holds the files, otherwise the next revision, the
  one a sweep would give it now; only the sweep writes the index, so no read does, in any process, and a writer judges the revision it was
  read at (`definitionJudged`), writes, then sweeps. The orchestrator stamps a served object (`atRevisions`, `src/object/listed.verb.ts`) and
  a list's head; the api stamps what no verb of its stamps (`apps/api/src/objects/revisioned.ts`). A digest is a content's own version
  (a door's compare-and-swap, a record's `digest`), never a served `resourceVersion` but a run's, until its status is a record. A record's
  digest is the version the doors give it counted with the skills of each repository a factory works on (`_repo.<factory>` for a
  repository's own definitions, a `factory` record for a Factory's rules and instruction), so an edit of a repository's skill moves the
  revision of the agent that names it; the index reads the doors, never the stores. A proposal's folder write is held to the content digest read at its apply (`digestNow`), its own version being a revision.
- **A test that starts a daemon and reads a merged run's worktree afterwards sets `WF_KEEP_WORKTREES=1`**: the daemon removes a merged
  run's worktrees on a sweep beside its passes (`teardownOnce`, `src/teardown/teardown.verb.ts`). A run that has ended and rests is out of the
  working set, a failed one too: a test reads it off its row or the Run door, not off a later pass.
- **The daemon measures the store's disk on a sweep beside its passes** (`diskOnce`, `src/disk/disk.verb.ts`): a test daemon walks its
  scratch store once, a pass is handed the reading and never the walk, and a test of the sweep plants sizes on the stand-in
  (`engine().keeps`).
- **A duration a program decides on is never on `Date`**: the daemon's silence is `elapsedMs` over `instantNow()`, a place verb's grace
  on `performance.now()`.
- **A verb's rest or deadline is steered with `steeredClock()` (`test/steered.ts`), at its shipped duration written as a literal**:
  wait for the rest asked (`asked`, on `bell`) before `adjust`, a millisecond short, then the millisecond. A wall decision keeps its
  `now` on `Date`.
- **A pass on a copy of the store acts on the real repositories** its records name: measure with a fixture store of scratch repositories,
  or a fake runtime whose tasks are all `pending`.
- **A step on a remote agent is filed with its local fields left out, never `undefined`** (`localFields`).

## Checks and worktrees

- **A `check:` tells the run's check from a hand run by `WF_BASE_REF`**, never `WF_STEP`: a check on a merged tree, which a step's own command runs, has
  none.
- **A check's stdout and stderr are the runtime's, each kept whole**, read through the engine's `output` (`checkStreams` in
  `views/views.verb.ts`): `reported` reads the whole stdout, a person the tail of each; the engine's `logs` is a tail, read only for
  a check filed before the runtime kept streams.
- **Commit the lockfile with a new dependency**, and run `npm install` on main after merging one by hand: a worktree's lockfile that
  differs from main's costs an `npm ci`.
- **A test that spawns a `wf` child waits on it with `nodeChild`** (`test/child.ts`): for what it says or writes, or its exit, which fails
  the wait at once with its output — never under a deadline, which the CLI's import alone can pass on a loaded machine.
- **A test that lets a deliverer's `say` through first waits until each line it expects gathered is handed on by the reader**
  (`FEED_FOLLOW_LINES`), not only taken off the hub.

## Claude Code

- **Claude Code's facts as the steps meet it, a step's fence among them, are the runtime's**: `packages/agent-runtime/CLAUDE.md`,
  *Claude Code, as a harness*.
