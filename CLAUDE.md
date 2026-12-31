# Nemia — contributor guide

Five packages and three apps, each owning one thing. `packages/agent-runtime` runs agent sessions on a harness, durably: a
job that runs to its end, and a long-lived session that runs until stopped (`restartPolicy: 'Always'`); the `ae` CLI, and
`src/core/domain.ts` is the whole judgement. `packages/agent-orchestrator` owns workflows and the runs of their steps — a folder of
markdown is a workflow (its in-process CLI). `packages/objects` holds the shapes of the objects Nemia serves, `nemia/v1`, and the
HttpApi that serves them, importing only `effect`. `packages/ui` holds what a surface draws with: the design system kit, the parts a closeout is drawn with and the theme. `packages/sdk` is `@nemia/sdk`, what a person writes a program with, the one package a release publishes to npm. `apps/api` puts the workflows behind HTTP; `apps/web`, the board, shows them to a person;
`apps/cli`, beside it, is `nemia` and `wf`, a client of the api for every store verb, that spawns the orchestrator's CLI for the verbs about this machine.

The order is `web, cli → api → orchestrator → runtime`, with `objects` and `ui` at the bottom beside the runtime: each layer reaches exactly the
one below it, and nothing reaches up or skips one, but that every layer above the runtime imports `objects` by its entry and the runtime
never does, and only what draws imports `ui`, by its entries: the web and the docs. `sdk` stands beside the web and the cli: a client of the api over HTTP that imports the types of `objects` and nothing else of ours. Which layer owns what, the public contract of each and
the rules and the tests that hold them are in `docs/architecture.md`: read it before you place a change. Read `docs/working-on-nemia.md` and each
package's README for the model before changing behaviour. `wf` becomes `nemia` (the Nemia intent), and both bins live in `apps/cli`; `ae` stays the runtime's CLI. The stores
`~/.agent-workflows` (`WF_ROOT`) and `~/.agent-engine` (`AE_ROOT`) keep their names on purpose: a new default would orphan every
record there.

Each package and app has a `CLAUDE.md` of its own with the traps of its code; Claude Code reads it when you work in that folder. This file
holds what every change needs.

## Check your work

- `npm test` — turbo runs `vitest run` in every package, under the package's own `vitest.config.ts`: `test/*.test.ts`, and
  `src/**/*.test.ts` where a package keeps tests beside its code, each file in a process of its own (`pool: 'forks'`), its seats as
  `setupFiles` (the package's own, then `test-kit/seat`), a test and a hook at 120 s; in parallel, with `--continue`; each package runs
  two test files at a time (`maxWorkers: 2` in its config, chosen to keep a suite near 2 GB; `suite.test.ts` holds them equal). Not a
  bare `vitest` from the root, nor a higher bound by hand. Tests keep `node:assert`; the runner is Vitest 5.1.0, pinned in each
  workspace, and `tools/guards/test/runner.test.ts` refuses a file that imports `node:test`. `agent-orchestrator`'s script takes one
  knob besides: `WF_TEST_SHARD=<i>/<n>` runs the `<i>`th of `<n>` shards of its suite (`--shard`),
  which `ci` sets per shard leg of that package (`.github/workflows/ci.yml`); unset — a person's run, a run's check — it runs every
  file. To measure, type `npx turbo run test --force --continue`: without `--force` turbo replays a cached pass. Read `Failed:`
  first: a file marked `✖` with no failing test inside it is a package turbo interrupted, not a failure of that file.
- **CI runs each job the change reaches** (`tools/guards/due.ts`, `tools/guards/CLAUDE.md`), and every job on a dispatch
  (but a release's that stands on main's run) or when a path every job runs on changes (the lockfile, `turbo.json`, `.github/workflows/ci.yml`). One test file runs from its package's folder, where its config loads its seats:
  `npx vitest run <file>` in every package, and `npx vitest run --project=node <file>` in `apps/web`; the tests that read a doc, a
  skill or a workflow file are found by grepping the tests for its path. One package runs by
  `npx turbo run test --force --continue --filter=<package>`, the package by its `name`
  (`agent-orchestrator`, `agent-runtime`, `objects`, `ui`, `@nemia/sdk`, `api`, `web`, `cli`, `guards`, `templates`, `design-system`). Implement's round check runs the
  declarations and the check (`npm run check`), and waits on two conditions the program `github` writes: `pushed`, once it has pushed the round's commit and opened or updated its pull request, and `ci`, from GitHub's `ci` context, which runs on that commit every
  job the change reaches (`packages/templates/sdlc/workflows/build/implement.md`); the landing runs no suite on GitHub at all: the land step is a wait node (no session, no
  command) that waits on four conditions — `turn`, the landing's one slot, and `landed`, the merge of the pull request `ci` judged, which the
  program `github` writes (`packages/templates/programs/github/landed.ts`); `ci`, which it writes from GitHub's `ci` context at the head that
  will be merged, refreshed or not; and `base-ci`, which it writes from main's own `ci` at the merge commit, so a landing that turns main red
  still fails its land step — so no step's suite reads the merged tree, and main's own `ci`
  is the last word on it; on a merge with the tree of a head that held main, that word is the head's own `ci`, which main's run names and
  stands on without running the jobs again (`tools/guards/stand.ts`). A failing test is the check's refusal, answered in the next try. Outside a run no check
  follows you: run the whole suite before you commit.
- `npm run check` — Vite+'s `vp check` (`vite-plus`, pinned exactly at the root, `vite.config.ts`), the one static check: the format
  (oxfmt, `.oxfmtrc.json`), the lint (oxlint, `.oxlintrc.json`, which `vite.config.ts` hands it) and the types, in one pass, about
  10 s and 2 GB for the whole repository. The types are tsrs's, the Rust port of TypeScript 7.1's compiler, through oxlint's type-aware
  path (`tsrs-lint`, `typeAware` and `typeCheck` in `.oxlintrc.json`): each file it lints is type-checked under its package's tsconfig,
  the web's `test/e2e/` under its own, and the tests of the runtime, the orchestrator and the api under their package's
  `test/tsconfig.json`, which leaves the source's `noUncheckedIndexedAccess` off (a test beside its source reaches it through its
  package's solution-style `src/tsconfig.json`, so the pre-commit hook's lint of it alone does too:
  `tools/guards/test/pre-commit.boundary.test.ts`); every tsconfig extends the root `tsconfig.base.json`
  (`noImplicitReturns`, which asks a value on every path of a function whose type is inferred). A file the lint ignores (the kit, the
  route tree) is type-checked only where code that is linted uses it. `tools/guards/test/suite.test.ts` refuses a test file no
  tsconfig holds. No file imports `typescript` and no `package.json` lists it (`tools/guards/test/no-typescript.test.ts`): source is
  read through `tsrs/ast`, `tsrs/sync` or `test-kit/compiler`, and a step measures one package with `npx tsrs --noEmit`. The editor's
  setup is `docs/working-on-nemia.md`, *Editor*. `npm run format` (`vp check --fix`) writes the layout and the lint's fixes. Every
  shipped `check:` runs it. A rule turned off, or a line allowed with `oxlint-disable-next-line`, says why beside it. The lint extends
  `@interfere/landmines`' recommended config, pinned exactly, which holds how a test is written (no double but a watching spy, MSW for
  the network, no fixed sleep, no retry or raised timeout) and refuses a declared return type in source and tests alike: pin a value
  with a typed variable or `satisfies` at its return, and keep a recursive function's type under a disable that says why; no
  `@returns` is asked, since the checker gives the type. Its settings, and the allowlists of `no-fixed-sleep` and `no-flake-masking`
  with a count for each file, are in `.oxlintrc.json`'s top-level rules, and a count only shrinks. A commit formats and checks its
  staged files (husky and lint-staged, `.husky/pre-commit`). Vitest is Vite+'s too (`vp test`, which each package's `test` script runs).
  `npm run typecheck` and `npm run lint` stay only as aliases of it for the runs started before the move, whose checks froze them:
  they go once those runs have landed.
- `npm run rules` — the repository-wide rule tests, in about two and a half minutes (`tools/guards/rules.ts`: the guards but their
  boundary tests, and the structure and rule tests each package keeps, each a whole folder read). A change breaks one without touching it, and the tests of the files
  a change touched never run them: CI runs them, and a person runs them before a push.
- `npx knip` — the files, exports and dependencies no workspace uses, by knip (pinned at the root, `knip.jsonc`): what it reports
  is removed, with what served only it; what reaches a file where knip cannot see (a path run by `node`, a bundle's door) is an entry
  of `knip.jsonc` with why, and an export kept for a reader knip cannot see (tsverify, a type equality, a `node -e` line, a glossary
  row's `type`) says `@public` in its doc. A session's measure, never run by the suite or CI.
- `npm run build`, then `npm run e2e -- --pages <the pages the change touches>` (and `--photos` when pictures are due), when you touch
  `apps/web`: its assertions, in the dark theme, by workers in parallel, each with its own store, api and app (`apps/web/CLAUDE.md`).
  `--pages` runs none of the look's browser tests (`apps/web/test/e2e/*.test.ts`): add `--look` (`npm run e2e -- --look --pages
  <…>`, or `--look` alone) when the change touches a part of the look (`src/components/look`), a story, `test/e2e/stories/` or a runner
  file beside the pages; Storybook is built static once for them, and they run two files at a time. Every story runs through Vitest
  in Chromium by `npm run stories`, from `apps/web` (one file of it: `npx vitest run --project=storybook <file>.stories.tsx`), and
  after the look's tests in a whole `npm run e2e`, never under `--look`: one story file at a time, two at most where
  `STORIES_WORKERS=<n>` asks more, and one a core under CI (`storiesWorkersOf`, `apps/web/.storybook/workers.ts`).
  `ci`'s `e2e-look` job runs the look's tests once, its `e2e-stories` job every story beside it, and its `e2e` shards every page, on
  the commit implement's round check pushed, which is the commit the landing merges; the landing's check runs no page.
- `node tools/observe/render/render.ts --out <dir>` when you touch `tools/observe`: it renders the checkout's dashboards on a throwaway
  stack with fake data, never the live one, and a step hands over the `dashboard-<name>.png` and `.txt` it writes (`see-a-dashboard`).
  It needs `docker`, takes a minute and a half, and is never run by the suite.
- Green is the floor, not the bar: a change that makes the suite pass by weakening a test is a finding to report, not a fix.
- Turbo sees the docs only through `guards#test`'s inputs, though tests elsewhere read them too: `ci` runs them all, on clean runners
  with no cache of this machine's, on the commit the round's check pushed; outside a run, type `npx turbo run test --force --continue` after touching one. The tests that read files of every package —
  `tools/guards`' `claude-md-cites.test.ts` over every `CLAUDE.md`, `test-rules.test.ts` over every test file and test helper, `test-kit.test.ts` over
  every workspace's tests and `comments.test.ts` over every source — are re-run the same way after a test, a doc or a name moves
  anywhere. So is `agent-orchestrator`'s `words.test.ts`, which reads every source and test file of every package for harness words,
  team names and paths into the team's workflows: due after a source or test file is added or renamed in any package, it is
  `npx vitest run test/words.test.ts` in `packages/agent-orchestrator`, and takes under a second.
- A change to tests alone shows that no source file's coverage dropped: `node tools/coverage/record.ts <package-dir> --out
  before.json` before it and `after.json` after, then `node tools/coverage/compare.ts before.json after.json`, which exits 1 naming
  each file whose hit lines or branches fell; records on each side of a `--` say apart, as varying, a line they disagree on. A session's measure, never run by the suite or CI: it runs the package's whole suite with Vitest's v8 coverage (`@vitest/coverage-v8`).
- **A run's checks inherit the daemon's environment** (`WF_MAX_CONCURRENT=50` on the owner's machine): a test that relies on a default
  passes there and fails by hand. All of it but the telemetry, which the runtime takes out of every child that is no session, and the
  daemon's per-session variables (`WF_SESSION_TOKEN`, `WF_MEMORY_LIMIT`, `WF_MEMORY_REQUEST`, `WF_CHECK_MEMORY_REQUEST`,
  `WF_MEMORY_RESERVED`, `WF_CGROUP_PARENT`) and its serving ones (`NEMIA_BIND`, `WF_EXPOSED`, `WF_SERVED_NAMES`, which a server's unit sets): the four test seats
  (`packages/agent-orchestrator/test/ambient.ts`, `apps/api/test/harness.ts`, `apps/cli/test/ambient.ts`, which each cli spawn's
  environment is built on, and `packages/templates/test/template.ts`) drop the telemetry and all nine, by the orchestrator's two
  lists (`SESSION_VARIABLES` and `SERVING_VARIABLES`, held by `tools/guards/test/env-given.test.ts`), so a step's own run reads what CI
  reads, and a test that means one sets it itself.
- **No test refuses a byte order mark.** A file written through a tool can turn an escape into the character it names, so after writing
  an escape of a NUL, DEL or byte order mark, look for the raw bytes (`grep -rl $'\xEF\xBB\xBF'`).

## Rules the code keeps

The rules the code keeps, and those of a commit, are the nemia factory's rules, not this file's: under *The code*, *Effect* and
*Git*, told to every step whatever its harness. A person reads them by `nemia factory words nemia`, or on the board in Settings ›
Rules. This file and each folder's `CLAUDE.md` hold the facts.

## Git

- Pushing and opening a pull request are the person's, or done by their session when they ask, and `.claude/settings.json` denies
  none of it; a workflow step does neither (the home's *Git* standard).
  What a step may not type, the run does in its place: the factory's program `github`, on the host with `gh` signed in
  (`packages/templates/programs/github/pushed.ts`), pushes a run's own branch, runs no git hook of its worktree, opens or updates the pull request from
  the `title` and `description` of implement's closeout, labels it, and writes the condition `pushed`, which implement's `push` check waits on,
  and the landing is a program of the factory, not a step, which one of two add-ons brings (`github` for GitHub, `local-landing` for the repository's own checkout; a factory starts with the one its first volume's origin names, and the two clash): the program `github` (`packages/templates/programs/github/`; `local-landing`'s is `programs/local-landing/land.ts`, and both share `programs/landing/`), written with `@nemia/sdk` and built into its add-on by `npm run programs` from `packages/templates`,
  lands the factory's runs one at a time with no session, on GitHub by merging the run's own green pull request
  (`mergeable`, `ci` green at the head, the head holding the base, no result branch left out) with a merge commit whose message is the pull request's title and description, and
  fast-forwarding the checkout where it is clean on the base; with no remote, by merging the result in the repository's own checkout once the local check passes
  on the merged tree (the subject is the first line of the run's brief, the body the result's commit subjects). A person who wants to approve before a landing gates
  the review (`--gate review`). Where the base has a merge queue (read from GitHub each pass), the program instead adds the run's green pull request to it and writes `landed` Unknown with the entry's place as its `reason` (`Queued`, `Testing`, `Merging`) until GitHub merges it, or False `Ejected` with GitHub's words where it removes the entry; the merge commit and its message are the queue's own, by its merge method (Merge). There `turn` is the slot only for a run whose branch changes a `landingDerives` path; every other run gets it at once (`Parallel`), takes no slot and is not brought up to the base. With no queue, the add-on's `landingParallel` does the same: a run that changes no derived path and does not conflict is merged once green, behind the base or not, side by side with the others, and `base-ci` judges main after it (the nemia factory sets it, since this repository's protection does not require a branch to be up to date). The factory is upgraded to this sdlc before the queue is turned on in branch protection, since an older land program reads `gh pr merge`'s exit 0 as merged. The program is level-triggered: a pull request already merged reads as landed, and a restart lands nothing twice
  (`packages/templates/test/check-scripts.test.ts` still holds every check to the folder its variable names). Where the branch lacks the base, the program first brings the base into the run's branch, derives the factory's files
  again where it names a refresh (the add-on's `landingRefresh` and `landingDerives`; `packages/templates/programs/landing/refresh.ts`) and pushes, before it writes `turn`, even where the merge changed nothing; `ci` then judges that head, which costs one CI run for each such landing, and the merge needs the head to hold the base after a fetch. The landed commit differs from git's plain
  merge of the reviewed head and the base only in the paths `landingDerives` names. This repository's command is `node packages/templates/released.ts
  cut`, which builds the landing's programs again from the merged sources and cuts each template's version and record again from the base: the nemia factory keeps them, `landingRefresh` and `landingDerives` being settings of
  the add-on `github`, which its upgrade onto sdlc 18 carries over (`nemia factory upgrade <factory> --to 18.0.0`; a factory that had them set at an
  older sdlc sets them with `--set "landingRefresh=node packages/templates/released.ts cut" --set
  "landingDerives=packages/templates/released.json packages/templates/*/nemia.yaml packages/templates/add-ons/*/nemia.yaml packages/templates/add-ons/*/carried/*.mjs packages/templates/add-ons/*/programs/*/program.yaml"`). Before the refresh the program runs the
  factory's `landingInstall` in the same worktree, with the base's merge in progress, so the refresh reads the dependencies the merged
  tree names: the nemia factory's is `npm ci`, set at its upgrade, `nemia factory upgrade nemia --to <that version> --set "landingInstall=npm ci"`, a setting of `github` too. Both commands, and local-landing's check, run behind the wall by `nemia exec`, with no sign-in; the commit and the push are the program's.

## Agents in this repository

What the `create-an-agent` skill (`packages/agent-orchestrator/skills/create-an-agent/SKILL.md`), being generic, does not say here:

- Read `packages/agent-orchestrator/README.md`, *An agent is a node's attachment*, for the format, the five layers numbered by
  precedence, and the routing rule that says which layer owns a new instruction (*Where a new instruction goes*).
- An agent's questions are an output field `{ "x-shape": "questions" }`, expanded by `packages/agent-orchestrator/src/question/question.ts`.
- Its checks are *Check your work*; a new agent of sdlc is named in *Where things are*.
- **Every agent of sdlc's team runs `auto` with no allow list, no `tools:` list and a short deny list**, the same for all six: what reaches past the step and the wall does not hold is in
  `packages/templates/sdlc/fences/every-agent.deny.yaml`, each rule with its reason beside it (a push, a kill by name, a session by
  hand, the workspace's harness settings, GitHub's merge); Seldon, Agora, Grace and Hypatia deny `gh` whole besides. The store, its definitions and the client's config are the wall's to
  hold (`packages/agent-orchestrator/test/check-wall.boundary.test.ts`), and no fence names them. **Add a deny only for harm outside the step's
  own workspace that the wall lets through**: a rule that stops ordinary work costs more than it saves. Iris, Agora
  and Usher are read-only, Seldon writes only what his step names (a contract), and Hypatia only in her own files folder, by their instructions, not by their fence. A refused call goes at the top of a sign-off (sdlc's `RULES.md`).
  `packages/templates/test/fences.test.ts` proves on their rendered fences, through the test kit's matcher (`test-kit/fence`), that ordinary work
  runs and each call past the step is refused; `packages/agent-orchestrator/test/agent-fences.test.ts` proves what such rules reach
  spelling by spelling, its read set being Argus's, the stats reviewer Nemia ships on `dontAsk`. The set is on the agents, not in
  `.claude/settings.json`, so the team travels to a factory that is not this checkout. The nemia factory's overlays, in its own tree out of
  git (sdlc names no command of this repository), add two denies alone, on intake and both implement steps: a command that names the
  live collector's ports (`Bash(*:4317*)`, `Bash(*:4318*)`). What else its steps run or leave alone is said by their instructions.
- **In the nemia factory, build's design writes the contracts its spec adds** (`change-a-contract`, a skill of the factory's home): a
  `*.contract.ts` directly under a package's or an app's `contracts/`, and no other file, as its step says; no fence holds it.

## Where things are

- `docs/architecture.md` — the layers, what each owns and its public contract, and the rules that hold them.
- `packages/agent-orchestrator/docs/features.md` — what is still to build, in order.
- `packages/agent-runtime/docs/open-issues.md` — what is still wrong or half-verified.
- `.claude/skills/` — the repository's skills. Ours: `look` and `see-a-dashboard` (a dashboard of the side Grafana, rendered and
  read); `change-a-contract` and `change-the-board` are the nemia factory's home's; the factory's own `running-tests-before-a-push` and `say-what-it-is-for` (in its tree, out of git, given to implement in build and quick) say how to choose and run the tests a change reaches and how to read a refused `ci`, and how an exported function, a served field and an endpoint say what they are for. Vendored
  unchanged, pinned in `skills-lock.json`
  and credited in `THIRD_PARTY_NOTICES.md`: `shadcn` (it is loaded, and its CLI runs, from `apps/web`, where `components.json` is:
  loaded from the root it refuses with `monorepo_root`), and `tsverify` (the verifier's, for a contract under a package's `contracts/` and the function it proves: taken by `npx
  skills add emyann/tsverify -a claude-code --copy -y`, given to build's and quick's steps by the nemia factory's overlays).
- `packages/ui/` — what a surface draws with (npm name `ui`, `packages/ui/CLAUDE.md`), taken by `ui/ds`, `ui/parts` (Nemia's own parts a closeout's view is drawn with, `src/parts`), `ui/facts/<name>` (what they read) and `ui/styles.css`. Its `src/ds` is the design system kit (french-tech-homies/design-system, the `@ds` registry), vendored as shipped
  and credited in `THIRD_PARTY_NOTICES.md`, with its four skills, `ds-identity`, `ds-build`, `ds-spec` and `ds-update`, in
  `packages/ui/.claude/skills/`, pinned with it: the kit's `RELEASE.json` records the kit's version and the digests of each skill file (`project`), held by
  `packages/ui/test/kit-skills.test.ts`. A nested folder, `ds-identity` and `ds-build` are given to the build's design, implement and review
  steps as `packages/ui:<name>` by the nemia factory's overlays; the kit ships `ds-spec` and `ds-update` too, and no step is given them. They are said to a
  session outside a run by `packages/ui/CLAUDE.md`, *The kit*; a kit update that adds or renames one names it there; the board's look
  is `packages/ui/DESIGN.md`, its generated theme `packages/ui/theme/`.
- `packages/sdk/` — `@nemia/sdk` (`packages/sdk/CLAUDE.md`): the hooks a program is written of, the build that writes its `program.yaml`, and `pack.ts`, which makes the tarball a release publishes.
- `apps/web/src/components/look` — the look's own parts (the cut frame, tag and button, the plate, the sticker and stat tile, the
  breakdown and its preview, the rail, the scan lines, the pager, the text link, the copy id, the choice group and the tiles of a choice, the meaning tag (an at-work word in its own violet, at the kit Tag's metrics), the run at its five sizes, a conversation's trace and its marker) behind one door, each with its stories beside it; Nemia's Storybook
  (`npm run storybook`, from `apps/web`) shows them to a person, and `apps/web/CLAUDE.md`, *The look's parts*, says which to take.
- What Nemia has built in: the git place `place/git` (`packages/agent-orchestrator/place/git`: its code, given as
  `gitPlaceLayer`), the skills the api lists as builtin
  (`BUILTIN_SKILLS`, the package's own `skills/`: `create-an-agent`, `build-a-step`, `adapt-a-skill`, and `grilling` and `grill-me`, Iris's interview, vendored
  unchanged, pinned in the package's `skills-lock.json` and credited in its `THIRD_PARTY_NOTICES.md`), which a step that names one finds
  last, after every place, the MCP servers it offers a factory (`BUILTIN_SERVERS`,
  `packages/agent-orchestrator/servers/`), Nemia's own agent once the Nemia slices build it, and two workflows, `stats-review` (its agent Argus) and `instructions-review` (its agent Themis, who lists corrections a gate answers) (`packages/agent-orchestrator/workflows/`, a workflow root of its own:
  `BUILTIN_WORKFLOWS`, with their agents in `agents/` and their skills in `skills/`): on every factory's list from the start, found last by a start, and run in folders
  where the factory has no repository (`${{ factory.repository }}`). A person's factories get no other workflow or agent from the package.
- `packages/templates/` — the templates Nemia ships (npm name `templates`), each in the template layout: `sdlc`, the team that builds
  Nemia with this repository's words taken out, under its own semver recorded in `released.json`, and the tests that hold it
  (`packages/templates/CLAUDE.md`). The nemia factory runs on it; its overlays (pictures, this repository's fences, checks and
  skills) live in the factory's own tree, out of git. sdlc's `agents/`: Iris (product engineer), Seldon (software architect), Grace
  (lead software engineer, who builds a card herself in one session and fills implement in `build` and `quick`), Agora (code
  reviewer), Usher (who fills front-door's `door` and only routes, on a small model), Hypatia (researcher, who fills every step of `research`). And five workflows: `front-door` (a raw card labelled for it, routed with no gate to the workflow it needs), `intake` (an idea to an intent), `build` (an intent to main,
  started `--after` the intake run: a spec a person approves, then implement and a review whose pass files an ungated land), `quick` (a card that settles its change, whatever its size, to main: implement, then a review whose
  pass files an ungated land, as `packages/templates/sdlc/workflows/quick/WORKFLOW.md` says), `research` (a question to a report: evidence by angle and a proposed decision a person accepts or declines, with no code changed). The stats review is Nemia's, not sdlc's (`stats-review`, above). Beside it, `add-ons/`: the add-ons Nemia ships for it, which a factory attaches by name, and `programs/`: the sources of the programs its two landing add-ons ship, built with `@nemia/sdk`. The orchestrator never imports it: it finds a builtin template or add-on by path.
- `apps/cli/` — `nemia` and `wf`, the client of the api: the moved reads over HTTP, every other verb and `--local` on the
  orchestrator's own CLI, spawned (`apps/cli/CLAUDE.md`).
- `apps/docs/` — the documentation site (Astro Starlight) for a person who will use Nemia: landed material only, the state diagrams read
  from their markers at build; it imports `ui` to draw a closeout's parts, and no other package (`apps/docs/CLAUDE.md`).
- `tools/guards/` — the repository's own guards, never shipped: the tests that hold its CI, docs, workflows and test infrastructure
  rather than a layer's code, a workspace of their own (`guards`) whose `ci` job runs them only when `tools/guards/due.ts` says a push
  touched what they read, as it says for every job of `ci` (`tools/guards/CLAUDE.md`), the repository-wide ones among them (`names`, `others`, `local-paths`,
  `comments`, `limits`). A config guard that imports the orchestrator past its three entries stays in it.
- `tools/test-kit/` — the test kit (`test-kit`), never shipped: what every workspace's tests share, each by its own entry —
  `test-kit/scratch` (every temporary root, reaped with what runs in it), `test-kit/checkpoints` (a story's checkpoints), `test-kit/repo`
  (the root, the workspaces, git's file list), `test-kit/imports` (the import scanners), `test-kit/compiler` (a file's syntax tree, a program and its checker, a tsconfig, and a module's JavaScript, read through one tsrs child per test process), `test-kit/contrast` (the contrast of two colours, and a colour of the theme read), `test-kit/layout` (the folder rule's judgement,
  `docs/architecture.md`, *Folders, in every package*) and `test-kit/debt` (the door-debt counter). It imports only Node's built-ins, tsrs and
  Vitest, only tests import it, and each workspace lists it under `devDependencies` (`tools/guards/test/test-kit.test.ts`).
- `tools/design-system/` — the board's Design System artifact (`window.Nemia` on React 18, its stylesheet, tokens, faces, types and a
  preview card per story file and kit component), built whole by `npm run design-system` from the checkout and verified in both themes,
  its last lines naming the files changed against the last build; never shipped, it publishes nothing, a person's session does
  (`tools/design-system/README.md`). A story that reads the api is tagged `network`, one open over the window at rest `overlay`. CI's
  `design-system` job builds it on every push that reaches it or the board.
- `docs/film/` — the README's one-minute film: a Hyperframes project outside every workspace, rendered by `npm run render` there (`docs/film/README.md`).
- `tools/touched/` — `npm run touched`: the tests the branch's change reaches since `main-worktree/HEAD`, per workspace by `vitest
  related --run`, never more than half of a workspace's test files (past it, that workspace runs none and exits 2; `--dry` lists them); a session's measure, held by `tools/guards/test/touched.boundary.test.ts`.
- `tools/coverage/` — a package's line and branch coverage per source file (`record.ts`) and the comparison of two records
  (`compare.ts`), a session's measure; held by `tools/guards/test/coverage.test.ts` and its boundary.
- `tools/contracts/` — what `npm run contracts` runs (`prove.ts`): every contract proved by tsverify, in the legs `legs.ts` names, which
  CI's `contracts` job runs side by side, each one tsverify command with its own verdict cache (`npm run contracts -- <leg>`), one worker
  unless `CONTRACTS_WORKERS=<n>` asks more, as CI does; `.github/workflows/verdicts.yml` saves a landing's verdicts under main, where every
  pull request finds them; held by `tools/guards/test/contracts.test.ts`.
- `tools/release/` — Nemia's GitHub releases (`release.ts`): the `release-label` check every pull request into main passes
  (`.github/workflows/release-label.yml`), and the `release` workflow (`.github/workflows/release.yml`) that keeps a release pull
  request open, tags `v<x.y.z>` and makes the GitHub release when it merges, and publishes `@nemia/sdk` to npm (`sdk.ts`), its notes by `.github/release.yml`, and `release-ci`
  (`.github/workflows/release-ci.yml`), which dispatches that pull request's `ci` once main's own has ended. Never shipped; held by
  `tools/guards/test/release.test.ts`, `release.boundary.test.ts` and `release-workflow.test.ts`. The playbook says how a release is
  cut (`docs/playbook-operator.md`, *Cut a product release*).
- `tools/store-measure/` — what the store's reads cost, cold and warm: a tick pass, the run list, the stats, a run's page and the feed from
  a cursor, on a copy of both stores in a temp folder with the run count beside them, never the live store
  (`node --expose-gc tools/store-measure/report.ts [--repeat N] [--json <file>] [--compare <baseline.json>] [--factory <name>]`); the baseline before the
  Run door is `tools/store-measure/baselines/s1.json`, the measure after it `s2.json`, and their comparison `s2-vs-s1.txt`; what dropping Kine's table gives back is in `baselines/kine-drop.txt`, and the write-ahead log at rest (bar 9, at most 8 MiB, read by `warm.ts`), the page cache and the feed's first drop in `baselines/log1.txt`. A
  session's measure, held by `tools/guards/test/store-measure.test.ts`. What a run's page reads (`page.ts`, below) once a GET looks at each
  file once is `baselines/page4.json`, against the bars its design set `page4-vs-page3.txt`; a copy of a real store goes under `TMPDIR`, so
  name one on a disk where the temp folder is kept in memory. Beside it, what the passes cost the daemon's event loop
  (`node tools/store-measure/loop.ts [--passes N] [--every ms] [--factories N] [--json <file>] [--compare <loop.json>]`): the loop's delay and
  `GET /api/nemia`'s time while passes run on a copy, run under `node --cpu-prof` to see what holds it; `--factories N` files N factories on sdlc with two add-ons in the copy (`factories.ts`) and adds how long the factory controller's pass and each read of their templates hold the thread: `baselines/loop-factories1.json` before the template readings were kept, `loop-factories2.json` after, their comparison `loop-factories2-vs-1.txt`. And what the daemon's heap holds and
  which memo holds it (`node --expose-gc tools/store-measure/heap.ts [--passes N] [--json <file>] [--compare <heap.json>] [--snapshot <file>]`): the
  heap after one pass and after N, the peak during each read, and from a snapshot written outside the checkout each holder's retained
  size and the strings of 4 KB or more by the field that points at them, with their copies; its baseline is `baselines/heap6.json` (`heap6.txt`, after a run at rest kept its summary alone; `heap5.json`, after the frozen steps shared their texts, is the one before, `heap4.json` before it) and it walks the fields of `informer.runs`' entries (`Findings.fields`) (its temp folder is inside its copy, and each holder's retained KB per run is printed beside its total), and a
  snapshot of a server's daemon is read alone by `node tools/store-measure/snapshot.ts <file>`, and a running process's resident memory by kind (V8 pages, malloc, files) by `node tools/store-measure/smaps.ts <pid> [--json <file>]` (the daemon's pid is `pid` in `daemon.json`). The daemon's bars at 10,000 finished runs (`bars.ts`; `seed2`, `start4` and `warm6` were taken at 1,000 and are to be retaken at 10,000, `baselines/seed2.txt`; printed after each report: resident memory under 1 GB, what an idle daemon reads, one run
  moving against the store without finished runs, processor time, queued to started and ended to acted on, the runs list's answer, what a start
  reads, and what a finished probe run adds under its folder apart from artifacts and inputs and in its record) are measured on a store the seed writes through the doors (`node --max-old-space-size=8192 tools/store-measure/seed.ts --out <dir> [--finished
  10000] [--open 10] [--batch 500]`: a build run's shape, four session steps, 4 KB closeouts, ten runs in flight, `--finished 0` for the store without
  finished runs; `seed.json` says the counts and bytes, baseline `baselines/seed2.json`, its record and bytes, and the gain in `baselines/seed2.txt`; `seed1.json` came before), by the real daemon in a child (`daemon.ts`: `up` and the
  api's app, fenced, no harness asked, its sessions killed after) that `start.ts` and `warm.ts` both run. `start.ts` asks its first phase alone: a
  cold start, the board's reads overlapping the first pass, at Node's default heap unless `--max-old-space-size` is given
  (`node tools/store-measure/start.ts [--from <wf-root>] [--engine <ae-root>] [--boards N] [--within s] [--json <file>] [--compare <start.json>]`, baseline `baselines/start4.json`, and its comparison `start4-vs-start3.txt`;
  `start1.json` and `start2.json` came before the daemon's loop, and `start3.json` before `start4.json`). `warm.ts` adds a warm pass's allocation with the collected objects counted, its top
  sites and the cost per run held, then the daemon's idle window, probes and lists (`node tools/store-measure/warm.ts [--warmup N] [--passes N] [--idle s]
  [--probes N] [--lists N] [--json <file>] [--compare <warm.json>] [--against <warm.json>]`, baseline `baselines/warm6.json`, bar 3's store (`--against`) `baselines/warm6-open-only.json`, their
  comparison with the one before `warm6-vs-warm5.txt`; `warm5.json` came before; the feed fold's indexes were measured at 10,000 finished runs in `baselines/warm8.json` (`warm8-vs-warm7.txt`) and on a copy of the live store in `baselines/pass-copy1.txt` and `pass-copy2-vs-copy1.txt`, which name the copy's top allocation sites, and after the seven cuts of a pass in `baselines/pass-copy3.txt` (with `pass-copy3-seed2000.json`, the seed's 2,000 finished runs), and with each journal entry decoded once in `baselines/pass-copy4.txt`; the per-pass `readdir`, `lstat`, `stat` and spawn counts the fence makes, base `baselines/warm3-base.json`, the fix
  `baselines/warm3.json`, their comparison `warm3-vs-base.txt`). The measures spawn only in the copy and read what they read through the fence, which now counts
  content reads and the keyspace's rows by the seed's ids (`readClassOf`). What opening a run's page costs, in a real browser: `node tools/store-measure/page.ts [--rounds N] [--repeat N] [--board <dir>] [--json <file>] [--compare <page.json>]` seeds a finished build run of N rounds (`seed.ts --rounds N`) in a throwaway store, builds the board, serves both from the api's own process and opens the run's page cold in Chromium, counting requests, bytes on the wire by class and route, and the time to first draw; baseline `baselines/page1.json` (and `page1.txt`), the measure after the run page read a step only when opened `page2.json`, their comparison `page2-vs-page1.txt`; `--from <wf-root> --run <id>` in place of `--rounds` opens a run of a real store, on a copy; the api's process is fenced and its reads counted by path and by table, for each visit, each address the page asks and the run list (`page3.json`, a run with many files `page3-many-files.json`, a folder run `page3-folder.json`); it needs `npx playwright install chromium` once. What a watch of every run costs: `node tools/store-measure/watch.ts [--from <wf-root>] [--engine <ae-root>] [--changes N] [--longer N] [--table] [--json <file>] [--compare <watch.json>]` opens `/api/runs?watch=true` on a copy, then labels finished and open runs through the api, counting for each the rows of runs read, processor time and bytes sent (`--longer` makes each run longer, so a seed's page passes the answer bound as a real store's does); baseline `baselines/watch1.json` (`watch1-long.json` past the bound, `watch1-open-only.json` with no finished run), the measure before a change was read by name `watch1-base.json`, their comparison `watch1-vs-base.txt`; `--table` asks the watch as `nemia get runs -A -w` does, a row an event: `watch2-table.json`, `watch2-table-open-only.json` with no finished run, and beside what the CLI's second read of the list cost, `watch2-table.txt`. What the factories' programs hold at rest, by how many factories there are: `node tools/store-measure/programs.ts [--counts 1,4,8] [--rest s] [--json <file>] [--compare <programs.json>]` makes a throwaway store for each count, factories on sdlc with `local-landing`, and reads the memory of every process of their programs; `baselines/programs1.json` before a program could be shared, `programs2.json` after, their comparison and what one process holds in use `programs2-vs-1.txt`. How a small answer comes to wait 24 to 34 s behind large pictures, reproduced on the live daemon through a slowed road: `baselines/page-wait1.txt`; and the same wait once a page draws previews: `baselines/page-wait2.txt`, and an inbox card's: `baselines/page-wait3.txt`. What the board's first load holds, by package and by folder of ours, and what each page asks for beyond it: `node tools/store-measure/entry.ts [--board <dir>]` builds the board with its source maps and reads them; `baselines/entry1.txt` before what Home does not draw was taken out, `entry2.txt` after, and the time to first draw of both on a slow road `entry2-vs-entry1.txt`. Which files a store keeps, by what each is and by the age of the run that left it, by one walk of a copy, made where it is, which reads names and sizes and opens only the steps' closeouts and the database: `node tools/store-measure/kept.ts --from <wf-root> [--at <iso>] [--json <file>]`, baseline `baselines/kept1.json`. The text over these, with the three largest sources of file reads of a pass (`warm9.json`, its passes alone: `--idle 0 --probes 0 --lists 0` starts no daemon) and of a run's page, is `baselines/files1.txt`.
  content reads and the keyspace's rows by the seed's ids (`readClassOf`). What opening a run's page costs, in a real browser: `node tools/store-measure/page.ts [--rounds N] [--repeat N] [--board <dir>] [--json <file>] [--compare <page.json>]` seeds a finished build run of N rounds (`seed.ts --rounds N`) in a throwaway store, builds the board, serves both from the api's own process and opens the run's page cold in Chromium, counting requests, bytes on the wire by class and route, and the time to first draw; baseline `baselines/page1.json` (and `page1.txt`), the measure after the run page read a step only when opened `page2.json`, their comparison `page2-vs-page1.txt`; `--from <wf-root> --run <id>` in place of `--rounds` opens a run of a real store, on a copy; the api's process is fenced and its reads counted by path and by table, for each visit, each address the page asks and the run list (`page3.json`, a run with many files `page3-many-files.json`, a folder run `page3-folder.json`); it needs `npx playwright install chromium` once. What a watch of every run costs: `node tools/store-measure/watch.ts [--from <wf-root>] [--engine <ae-root>] [--changes N] [--longer N] [--table] [--json <file>] [--compare <watch.json>]` opens `/api/runs?watch=true` on a copy, then labels finished and open runs through the api, counting for each the rows of runs read, processor time and bytes sent (`--longer` makes each run longer, so a seed's page passes the answer bound as a real store's does); baseline `baselines/watch1.json` (`watch1-long.json` past the bound, `watch1-open-only.json` with no finished run), the measure before a change was read by name `watch1-base.json`, their comparison `watch1-vs-base.txt`; `--table` asks the watch as `nemia get runs -A -w` does, a row an event: `watch2-table.json`, `watch2-table-open-only.json` with no finished run, and beside what the CLI's second read of the list cost, `watch2-table.txt`. How a small answer comes to wait 24 to 34 s behind large pictures, reproduced on the live daemon through a slowed road: `baselines/page-wait1.txt`; and the same wait once a page draws previews: `baselines/page-wait2.txt`, and an inbox card's: `baselines/page-wait3.txt`. What the board's first load holds, by package and by folder of ours, and what each page asks for beyond it: `node tools/store-measure/entry.ts [--board <dir>]` builds the board with its source maps and reads them; `baselines/entry1.txt` before what Home does not draw was taken out, `entry2.txt` after, and the time to first draw of both on a slow road `entry2-vs-entry1.txt`. Which files a store keeps, by what each is and by the age of the run that left it, by one walk of a copy, made where it is, which reads names and sizes and opens only the steps' closeouts and the database: `node tools/store-measure/kept.ts --from <wf-root> [--at <iso>] [--json <file>]`, baseline `baselines/kept1.json`. The text over these, with the three largest sources of file reads of a pass (`warm9.json`, its passes alone: `--idle 0 --probes 0 --lists 0` starts no daemon) and of a run's page, is `baselines/files1.txt`. What Nemia's sweep of its own finished tasks takes from a copy, by kind, and what its first pass costs the daemon's thread: `baselines/own1.txt`.
  content reads and the keyspace's rows by the seed's ids (`readClassOf`). What opening a run's page costs, in a real browser: `node tools/store-measure/page.ts [--rounds N] [--repeat N] [--board <dir>] [--json <file>] [--compare <page.json>]` seeds a finished build run of N rounds (`seed.ts --rounds N`) in a throwaway store, builds the board, serves both from the api's own process and opens the run's page cold in Chromium, counting requests, bytes on the wire by class and route, and the time to first draw; baseline `baselines/page1.json` (and `page1.txt`), the measure after the run page read a step only when opened `page2.json`, their comparison `page2-vs-page1.txt`; `--from <wf-root> --run <id>` in place of `--rounds` opens a run of a real store, on a copy; the api's process is fenced and its reads counted by path and by table, for each visit, each address the page asks and the run list (`page3.json`, a run with many files `page3-many-files.json`, a folder run `page3-folder.json`); it needs `npx playwright install chromium` once. What a watch of every run costs: `node tools/store-measure/watch.ts [--from <wf-root>] [--engine <ae-root>] [--changes N] [--longer N] [--table] [--json <file>] [--compare <watch.json>]` opens `/api/runs?watch=true` on a copy, then labels finished and open runs through the api, counting for each the rows of runs read, processor time and bytes sent (`--longer` makes each run longer, so a seed's page passes the answer bound as a real store's does); baseline `baselines/watch1.json` (`watch1-long.json` past the bound, `watch1-open-only.json` with no finished run), the measure before a change was read by name `watch1-base.json`, their comparison `watch1-vs-base.txt`; `--table` asks the watch as `nemia get runs -A -w` does, a row an event: `watch2-table.json`, `watch2-table-open-only.json` with no finished run, and beside what the CLI's second read of the list cost, `watch2-table.txt`. How a small answer comes to wait 24 to 34 s behind large pictures, reproduced on the live daemon through a slowed road: `baselines/page-wait1.txt`; and the same wait once a page draws previews: `baselines/page-wait2.txt`, and an inbox card's: `baselines/page-wait3.txt`. What the board's first load holds, by package and by folder of ours, and what each page asks for beyond it: `node tools/store-measure/entry.ts [--board <dir>]` builds the board with its source maps and reads them; `baselines/entry1.txt` before what Home does not draw was taken out, `entry2.txt` after, and the time to first draw of both on a slow road `entry2-vs-entry1.txt`. Which files a store keeps, by what each is and by the age of the run that left it, by one walk of a copy, made where it is, which reads names and sizes and opens only the steps' closeouts and the database: `node tools/store-measure/kept.ts --from <wf-root> [--at <iso>] [--json <file>]`, baseline `baselines/kept1.json`; the kinds of the engine's runs after ended runs' output was kept once `kept2.json`, their comparison, with what the pass and the daemon take meanwhile, `kept2-vs-kept1.txt`. What the runtime's journals hold by kind of entry, who reads each once a run is over, and what packing them gives back is `baselines/journal1.txt`. The text over these, with the three largest sources of file reads of a pass (`warm9.json`, its passes alone: `--idle 0 --probes 0 --lists 0` starts no daemon) and of a run's page, is `baselines/files1.txt`. What Nemia's sweep of its own finished tasks takes from a copy, by kind, and what its first pass costs the daemon's thread: `baselines/own1.txt`.
  What listing every file an old store's steps left costs, and what a watch and an open board are sent meanwhile: `node tools/store-measure/fill.ts [--runs N] [--files N] [--most N] [--json <file>]`, on a seed of its own, baseline `baselines/products1.json` and `products1.txt`.
- `tools/observe/` — the side Grafana for building Nemia, never shipped: `docker compose -f tools/observe/compose.yaml up -d`, the daemon
  started with `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` (the live daemon alone: a probe or a measurement goes to a held throwaway,
  `node tools/observe/render/render.ts --hold`, at the collector address it prints, and `--stop <name>` ends it; a step's command that
  names the live collector's ports, a commit message or a search included, is refused it), and its six dashboards held to the code's names by
  `agent-orchestrator/test/observe.test.ts`, and its timing of a step (the collector's command head and test scope, Tempo's span metrics and
  retention) by `tools/guards/test/observe-time.test.ts`. Its profiler preload, `tools/observe/profile/` (installed there alone), is off unless
  `PYROSCOPE_SERVER_ADDRESS` is set, held by `agent-orchestrator/test/profile.test.ts`.
  `tools/observe/render/` draws a checkout's dashboards before they land: a throwaway stack under a name of its own, fake data, a
  picture and the text of every panel (`tools/observe/README.md`, *See a change rendered*), held by
  `agent-orchestrator/test/observe-render.boundary.test.ts` on a stub `docker`, its seed by `observe.test.ts`.
- `.codex/rules/git-commit.rules` — lets a Codex step commit its own work in a worktree.
