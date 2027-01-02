# templates — the factory templates Nemia ships

Each folder here but `add-ons/`, `test/` and `contracts/` is a template in the template layout (`nemia.yaml`, `RULES.md`, `NEMIA.md`, `agents/<a>/`, `workflows/<w>/`,
`skills/<s>/`, `carried/`, and a file a `{ path }` item names), which `nemia template lint <folder>` reads and `nemia factory add <name> --template <folder>` renders. Only what the
layout gives a place sits inside a template's folder: the workspace's own files (this one, `package.json`, `tsconfig.json`,
`released.json`, `released.ts`, `contracts/`, `test/`) sit beside it, since a render would carry anything inside.
A workflow of a template is the folder a factory holds: `WORKFLOW.md` (its description, `needs:` and body) and one markdown file per step, its keys in the frontmatter. The render copies the folder byte for byte: its settings are declared on its page (`settings:` of `WORKFLOW.md`), read in its files as `${{ settings.<name> }}`, and filled when the workflow loads, with the factory's values; an old `workflow.yaml` is refused with where its keys go.

- `sdlc/` — the team that builds Nemia, with this repository's words taken out: six agents and five workflows, the role skills they
  name, and the scripts their checks run, kept once in `carried/` (`local-check.ts`, the default `localCheck`, `needs.ts`, what build's and quick's needs check and
  fix, `parts.ts`, `probe.ts` and `review-round.ts`, what build's and quick's review check runs on its own closeout: the round and the follow-up card its findings' severities ask for,
  decided by `reviewRound`, proved by `contracts/review-round.contract.ts`, and nowhere else), read by a check as `$WF_CARRIED_FILES/<script>.ts`;
  `change.ts` in `quick/`, read as `$WF_WORKFLOW_FILES/<script>.ts`. sdlc lands nothing itself: the land steps of build and quick, wait nodes (`waitsFor:` in the step file's frontmatter, with no body: no session, no agent, no workspace), come from the landing add-on a factory has, and so do its programs. What the repository a factory is applied to decides is a setting, declared by the page of the workflow that reads it, or by `nemia.yaml` where a file outside the workflows reads it, and written in text as `${{ settings.<name> }}`; a carried
  script is never rendered, so a script takes what it needs as a flag (`--check <name>`). Its `NEMIA.md` is the instruction a new factory
  starts with, whose first line is the word picked in the setting `involvement`: an upgrade merges a change of it only into a factory whose
  last version shipped one, and adds it to no other, so nothing may rest on a factory having it, or on that setting, which no code reads. Build's and quick's `file-findings` files the
  review's follow-up card once the change has landed; `after-land`, a command that runs nothing, holds it there, since an add-on's insert after
  review moves a node by its `consumes:` and `after:`, and not by a card node's `forEach:`.
- `blank/` — the empty template: what a factory made from none is put on when it takes its first add-on (the orchestrator names it, `BLANK`),
  and what a person starts from to add workflows one at a time. It holds nothing but its manifest.
- `add-ons/<name>/` — the add-ons Nemia ships, each a package that extends a template (`packages/agent-orchestrator/README.md`, *An add-on*),
  attached by its name: `nemia factory upgrade <factory> --add-on <name>`. `github` and `local-landing` are the two ways sdlc lands, each inserting the `land` wait node after review (so attaching both is refused)
  and bringing one program, built from `programs/` (below) into its `carried/<program>.mjs` and `programs/<program>/program.yaml`. `github` also brings implement's `push` (a wait on `pushed`), `round` and `ci` checks,
  `carried/pull-request.ts` (whose one verb, `declares-ci`, says whether the repository declares CI), the `github` MCP server on implement and review, and the settings only GitHub reads. A new sdlc factory starts with `github` where its first volume was cloned from github.com and with `local-landing` otherwise (`spec.addOns`). An add-on renamed is declared by its manifest (`upgrade.renames`), which an upgrade carries the settings and bindings over by, as is a setting that gave way to another. `accept-files` inserts a command node before the landing (hired to grace, since a command node names its agent) that runs nothing and is gated by the files the branch
  changed under the factory's `acceptPaths` (modified and removed, and added under `acceptAddedPaths`), and brings the role `file-approver` that gate names, bound to nobody. `security-review` inserts a step before review, its agent the add-on's own, and hands
  its findings to review. `nemia template lint add-ons/<name> --template sdlc` reads one in the template, and `test/add-ons.test.ts`
  assembles each alone and both together, and loads their workflows. An add-on has its own version and its own record in `released.json`.
- `programs/` — the sources of the landing's programs, written with `@nemia/sdk` and built by `npm run programs`, which commits a bundle and a `program.yaml` into each add-on; never edit those two by hand (`test/programs.boundary.test.ts` refuses one that has drifted).
  A source imports only `@nemia/sdk` and, by `import type`, `objects`. `github/` answers `pushed`, `ci`, `base-ci`, `turn` and `landed` in one process (`ci.ts`, `pushed.ts`, `turn.ts`, `landed.ts`; `states.ts`, the words of each condition; `ci-write.ts`, the decisions, and `ci-log.ts`, how a red job's log is read, each proved by its contract);
  `local-landing/land.ts` answers `landed` in the repository's own checkout; `landing/` is what both share: `slot.ts` (the one landing at a time, proved by `contracts/landing-slot.contract.ts`, its orders searched by `test/landing-orders.test.ts`), `land-write.ts`, `hook.ts`, `refresh.ts` (the base merged into the branch, the install and the refresh), `command.ts` (`walled`: a line that runs what a branch holds goes behind the wall by the SDK's `exec`, never a shell of the program's own), `links.ts` (the links a session may have left where git writes, asked by `gitEnv` before each git that writes; the git place's rule is `place/git/links.ts`, and the two are changed together), `wall.ts` (bubblewrap or Seatbelt around each git that writes, so a link put there after that look leads it nowhere; the git place's rule is `place/git/wall.ts`, and the two are changed together), `aside.ts` (what speaks to `origin`, a fetch's first half and the push, from a repository aside in the program's state folder; the git place's is `place/git/aside.ts`, changed together too), `strays.ts` (the refs a session may have led to another branch, which a fetch, a push and the merge refuse to write through; the git place's rule is `place/git/strays.ts`, and the two are changed together),
  `accepted.ts` (only a head whose gates of files are accepted is merged) and `remedies.ts` (the fixes a False carries, judged by `test/remedies.test.ts`). The hooks of different runs answer side by side, so state two runs share is held by the slot or a lock. A test runs one pass of a program's hooks in a process of its own (`test/once.ts`, driven by `passOf` of `test/hooks.ts`); a built bundle runs on the SDK's own loop against an api on loopback (`test/serving.ts`).
  At rest the program `github` holds about 72 MB resident, 19 MB of it its own, where the two programs before it held 189 MB and 72 MB (Node 26.15, 72 s idle).
  `local-landing/land.ts` answers `landed` in the repository's own checkout; `landing/` is what both share: `slot.ts` (the one landing at a time, proved by `contracts/landing-slot.contract.ts`, its orders searched by `test/landing-orders.test.ts`), `land-write.ts`, `hook.ts`, `refresh.ts` (the base merged into the branch, the install and the refresh), `command.ts` (`walled`: a line that runs what a branch holds goes behind the wall by the SDK's `exec`, never a shell of the program's own), `strays.ts` (the refs a session may have led to another branch, which a fetch, a push and the merge refuse to write through; the git place's rule is `place/git/strays.ts`, and the two are changed together),
  `accepted.ts` (only a head whose gates of files are accepted is merged) and `remedies.ts` (the fixes a False carries, judged by `test/remedies.test.ts`). Both are `shared`: one process lands for every factory whose add-on is the same, so what a source keeps between two calls is keyed by the factory (`here().factory`, `landing/here.ts`; the slot, the locks, the command seats and the queued fetch), and a line is said by `logged`, never printed. The hooks of different runs answer side by side, so state two runs share is held by the slot or a lock. A test runs one pass of a program's hooks in a process of its own (`test/once.ts`, driven by `passOf` of `test/hooks.ts`); a built bundle runs on the SDK's own loop against an api on loopback (`test/serving.ts`).
  At rest the program `github` holds about 75 MB resident whatever the factories it serves, and with 12 runs at work in each about 89 MB for one factory, 117 MB for 4 and 143 MB for 8 (`tools/store-measure/baselines/programs2-vs-1.txt`).
- `sdlc/fences/` — the fence lines all of sdlc's agents share, a YAML list of strings with each rule's reason beside it, named
  by an agent's list as `- { path: fences/<file>.yaml }` and written out whole by the render. Every agent runs `auto` with no allow list and
  no `tools:` list (front-door's `door` has one, since a judge whose fence writes is refused at load), and takes the one file, `every-agent.deny.yaml`: what reaches past the step and the wall does not hold (a push, a kill by name, a session by hand, the workspace's harness settings,
  GitHub's merge). The wall a session runs behind holds the rest: the store, the client's config and whatever else of the home it is not given. Each group kept says what the wall lets
  through, and goes when it no longer does. A fence is one text on every machine, so a rule macOS alone needs stays on all. **A rule is added only for harm outside the step's own workspace**; what an agent should not do inside it is said in its
  instructions, as the read-only agents' (Iris, Agora, Usher) say they change nothing, and Seldon's that he writes what his step names alone, and Hypatia's that she writes only in her own files folder. `test/fences.test.ts` proves on the rendered fences what
  each refuses, and that ordinary work runs. A line holding a `${{ settings.… }}` stays on the agent: a shared file's lines are not
  rendered with the settings.
- **Two notes kept on purpose.** Each landing add-on adds its own section to implement's and review's notes (`github/{build,quick}-{implement,review}.md`, `local-landing/…`), whole, since a note is read by an agent whole, and the two ways share the rest in sdlc's. And every
  change to sdlc's content bumps its version in `nemia.yaml` and `released.json`, so two runs that change sdlc side by side meet there:
  the version is what a factory pins and upgrades by, and a digest no version names would let a change ship unnoticed. The version a
  branch writes is cut again at its landing, from the base as it is then, the programs built again first (`released.ts cut`, which the factory's `landingRefresh`
  names; `landedVersion`, proved by `contracts/version.contract.ts`), so the second of two such runs takes the next version on its own.
  `contracts/second-run.contract.ts` proves `ci-log.ts`'s `toldOf` and `rerunDue`, whether the program `github` re-runs a red CI context
  once or reports it at once: a red job is the change's where its log names a line that failed it (`failures`), or where the command that
  failed counted its own faults (`refusal`: `<tool>: 3 faults`, `Found 2 errors`, a shape and never a list of tools); `ci-log.ts` and `ci-write.ts` take their types by a whole `import type`, which the build erases from the bundle.

## Traps

- **Any change to a template's content bumps its `spec.version` and records it in `released.json`**, with the digest `nemia template
  lint <folder>` prints: `test/released.test.ts` refuses changed content under a recorded version.
  Bump from the version your branch forked at: where a sibling lands first, the landing re-cuts it (`released.ts cut`), keeping the
  kind of your bump.
- **No word of this repository in a template**: none of its paths, its tools or its owner's settings. `test/portable.test.ts` holds
  the list; a word it refuses goes in the factory's own overlay, not here.
- **sdlc lands two ways, by the add-on a factory has** (`local-landing` in the checkout; `github` on GitHub), which only add: what
  an add-on cannot change in a step, sdlc gates on the add-on's file. The `local` check of implement and the gh needs of build and quick test
  `[ -f "$WF_CARRIED_FILES/pull-request.ts" ]`, a file only `github` carries, which a run freezes into the one carried folder. A carried
  file (a README, a skill, a script) is never filled, so it says both ways in words. The tests load each way: `onGithub` of `test/template.ts`
  detaches `local-landing` and attaches `github`, with its settings.
- **Never import `agent-orchestrator/src`.** The tests reach the orchestrator through its entries (`agent-orchestrator`,
  `agent-orchestrator/run`, `agent-orchestrator/workflow`) and its CLI (`agent-orchestrator/bin`), and run a step's check as the run
  does, by `checkArgv`. The orchestrator never imports this workspace either: it finds a builtin template by path.
- **A test's roots come from `test-kit/scratch`**, the test kit's (`tools/test-kit`), as every workspace's do. `test/origin.ts` is this
  workspace's own, for its script boundaries.
- **Run one test** from this folder: `npx vitest run test/<file>.test.ts`; the whole workspace: `npx turbo run test --force --continue
  --filter=templates`.
