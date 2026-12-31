# tools/guards — the repository's own guards

The tests that hold this repository itself — its CI configuration, its docs, its skills, its test infrastructure — rather than the
code of a layer. A tool beside the layers, not a layer: no package or app imports it, and it is never shipped.

- **Its suite is its `test` script**: `npm test` from `tools/guards`, or `npx turbo run test --force --filter=guards`. One file:
  `npx vitest run test/<file>` from `tools/guards`.
- **Every job of CI runs its work only when it is due**, its own suite's job among them: each job of `.github/workflows/ci.yml` but the
  gate, gitleaks and `stand` runs `node tools/guards/due.ts <job>` (a matrix leg's `LEG` beside it) before `npm ci`, and conditions every later
  step on its answer, but the install `check` makes wherever it starts. `due.ts` reads the range a push, a pull request or a merge group (`GROUP_BASE..GROUP_HEAD`) changed and says `due=true` when a path is named by one of the
  job's claims: for a job that runs a turbo task, that task's `inputs` in `turbo.json` and the folders of the workspaces its workspace
  depends on (the guards': `guards#test`, `agent-orchestrator` and through it `agent-runtime`), and for `typecheck` each workspace's
  `test` inputs besides, since it checks the tests and what they import; for `lint`, `e2e`, `e2e-look`, `e2e-stories` and each
  `contracts <leg>`, the table in `due.ts` (`WRITTEN`, `PROVED`, the files a contracts leg proves in a workspace it does not claim whole, `READ`, the files of a job that claims no workspace whole, as `wall-carried`, which builds the bubblewrap a release carries and runs the wall's real tests on it, `LINT_SKIPS`, `LINT_CONFIGS`, `LINT_READS`: every tsconfig and manifest, which the type-aware rules resolve through), which `test/due.test.ts` holds to
  `tools/contracts/legs.ts` and `.oxfmtrc.json`. It fails closed: a path in its `EVERYWHERE` (the lockfile, `turbo.json`, `ci.yml`,
  `due.ts` itself), a path no job claims, an event with no range, a branch's first push and a range git cannot resolve are due for
  every job. A range that changes only workspaces' own `test` and `build` entries of `turbo.json` is due the jobs that run them and no
  other by it (`entriesMoved`); a shared task or setting there is still due every job. An input of a shape it does not read (`{a,b}`, `?`, `[`, a `**` inside a name) is refused, so a new path a test reads goes
  in its `inputs` in a shape it reads (`**` as a whole segment is read anywhere) — turbo's cache and CI's filter are one list, and
  `test/due.test.ts` reads the real one. `test/ci-workflow.test.ts`'s `dueDrift` holds every job to it. The apps' whole `src/`, their
  `.ts` beside their manifest, the board's `.storybook/` and their `glossary.json` are in the guards' inputs, for the glossary guard,
  so a change to the board's code makes them due.
- **The board is built once a run, by the `build` job.** It stamps `apps/web/dist` with the fingerprint of what it read
  (`apps/web/test/e2e/built.ts`) and uploads it as the run's artifact `board`; the `e2e` shards need that job, download it and run with
  `--built`, which refuses a board of other sources. So `build` is due wherever `e2e` is (`E2E_READS`, `due.ts`), and a shard whose board
  was never handed on fails at its download. `boardDrift` in `test/ci-workflow.test.ts` holds it. No picture and no page's result is shared.
- **An install is restored, and one job makes it clean.** Every job of `ci.yml` that installs restores `node_modules` by the lockfile,
  Node and the runner, and runs `npm ci` on a miss alone; `check` runs it wherever it starts, due or not, which is every run but one
  that stands, whose judging run installed clean. On any event but a push `check` saves it, and `wall-macos` its own; on a push to main
  `.github/workflows/install.yml` does, standing or not, since a pull request restores its own branch's saves and main's alone (`keepDrift`).
  No job saves an install it did not just make, and every workflow's setup-node says `package-manager-cache: false` (`installDrift` and `setupCacheDrift`,
  `test/ci-workflow.test.ts`).
- **A push to main that stands runs no job of work.** The job `stand` runs `node tools/guards/stand.ts`: where the push is
  one merge, of a head that held main and has the merge's tree, and a run of `ci.yml` for that head in this repository ended green and none
  red, it answers `stands=true` and its line on the run's summary names the head and the run (`standOn`, proved by
  `contracts/stand.contract.ts`; `test/stand.boundary.test.ts` holds what it reads of git and `gh`). Every job of work needs it (the `e2e` shards need `build` too), under one
  job-level `if:`, and is skipped, which the gate takes for that answer alone. gitleaks still scans: it reads commits, not the tree. Whatever
  it cannot read runs the jobs. A re-run of such a push stands again: dispatch `ci` on main to run every job. `standDrift` in
  `test/ci-workflow.test.ts` holds the lines, so a new job of work carries both.
- **A landing's contract verdicts reach main by a workflow of their own.** A pull request restores its own saves and main's alone, and a push
  that stands runs no contracts leg, so each green leg of a run that is no push uploads its verdicts (`tsverify-<leg>`), and
  `.github/workflows/verdicts.yml`, on every push to main, saves those of the run the push stands on under main's key,
  `tsverify-main-<leg>-<commit>`. It finds that run by `stand.ts`'s output `run`, its id, empty where nothing stands. Off main a leg
  restores main's by that key, in a step of its own, then its branch's (`tsverify-<leg>-`), into one folder: in one step GitHub finds the
  branch's, however old, before main's (`contractsDrift`). One job for every leg; `verdictsDrift` in
  `test/contracts.test.ts` holds it to the legs and to `ci.yml`'s cache step, so a new leg has its two steps there.
- **A release head that stands runs the guards alone.** `stand` runs too on a dispatch of the `release` branch, and on no other dispatch.
  Where the head is one commit that changes the version alone, on a commit a run on main judged green and none red (`standOnMain`, in the
  same contract), it answers `stands=true` and `runs=guards` (`REACHED`), and the gate wants that job green and the other jobs of work
  skipped. The version alone is what `tools/release/release.ts` writes: `stand.ts` writes it again on the parent's files (`versioned`) and
  compares, so a file added to `VERSIONED` needs no word here. Main's word is taken as it is: main's own run judges what each merge reached,
  so a break a later green merge did not reach shows on main's earlier run, not on the release's. A test outside the guards that comes to
  depend on the root version's value has its job added to what a standing release runs.
- **A documentation page (`.mdx`) or a stylesheet runs neither the runtime's suite nor the orchestrator's**: their scans of every app
  read code, `.md` and `.json`, so both tasks' `inputs` take `apps/*/src/**/*.mdx` and `*.css` out, and the one app `CLAUDE.md` the
  orchestrator's suite reads is the api's. A scan of theirs that comes to read another puts it back.
- **It reaches the orchestrator only through its three entries** (rule 1, `docs/architecture.md`; `contract.test.ts` holds it, here
  too): `team-words` takes `splitFrontmatter` from `agent-orchestrator/workflow`, and `store-measure` its `Place` type (its test), which is why
  `package.json` declares `agent-orchestrator`. `team-words` reads sdlc's role skills (`packages/templates/sdlc/skills`); sdlc's
  agents, workflows and skills are held whole by `packages/templates/test`. A config guard that imports the package deeper stays in
  `packages/agent-orchestrator/test/`: `agent-fences`, `frozen-step`, `mcp-config`, `nemia-shipped`, `skills-rendered`,
  `skill-folders`, `verbs-skill`, `quick-run`, `tally-start`, `observe`, `profile`, `workflow`; so do `stand-ins` and the
  orchestrator's own test-seat tests, and `observe-render.boundary`, a test of `tools/observe`'s code rather than of the configuration.
- **Its helpers are the test kit's** (`tools/test-kit`): a test makes its roots with `scratch(prefix)` of `test-kit/scratch`, never
  under `os.tmpdir` by hand, and takes the root, the workspaces and git's file list from `test-kit/repo`, whose `REPO` and
  `workspaces` spawn nothing. No test imports a helper of another workspace's `test/`; `test/test-kit.test.ts` holds both, and the
  kit's own boundary, over every workspace.
- **The repository-wide guards live here**: `names`, `others`, `local-paths` and `no-typescript` read every file git lists, `comments` and `limits`
  run oxlint with `.oxlintrc.json` and `lint/` over every package's code. `turbo.json` lists what they read among `guards#test`'s
  inputs.
- **`test/test-rules.baseline.ts` only shrinks, in two records**: `PINNED_WORDS`, the sentences of what is not an error's message
  (a `stderr`, a `why`), and `REFUSAL_WORDS`, an error's message matched against words at any length, in every package and app and
  the tools. The sweep reads every test file and every `.ts` under a `test/` folder, helpers and fixtures included. A line is in one
  record only.
- **`test/glossary.baseline.ts` holds only the renames in flight, and only shrinks**: a change that removes a retired spelling from a
  file lowers its count there in the same commit, and takes the entry off where none is left. A spelling that stays on purpose (a value a
  record on disk holds, a former spelling read with a hint, another sense of the word) is a `kept` path, with why, on its row of the
  glossary table, never a count (`test/glossary.test.ts`).
- **`test/closed-state.test.ts` has no baseline**: no field at a door says a state or a kind as a `string`; a new one is typed as a
  closed union named in its glossary. Today's open fields, which should be none: `node tools/guards/test/closed-state.ts`.
- **`test/machines.baseline.ts` only shrinks, and is written from a measure**: each closed state type a door reaches has a `lifecycle` on its row of
  a glossary table (`apps/docs/src/glossary.ts`'s `Lifecycle`), and a registered lifecycle compared with a word outside its own files is counted
  per type and file. A new closed `phase`, `status` or `state` at a door gets its row; today's counts are printed by `node tools/guards/test/machines.ts`
  (about ten seconds, 0.5 GB for its process; the tsrs child is the program's memory, so never beside a typecheck).
- **A guard to copy from**: `test/contract-first.test.ts` with `test/contract-first.baseline.ts`. Its judgement is a pure function over
  paths and texts, so its refusal is proven on a planted fixture and never on the tree; what the tree still owes is named in a baseline
  that only shrinks, and an entry for something clean now is refused too.
