# templates — the factory templates Nemia ships

Each folder here but `add-ons/`, `test/` and `contracts/` is a template in the template layout (`nemia.yaml`, `RULES.md`, `agents/<a>/`, `workflows/<w>/`,
`skills/<s>/`, `carried/`, and a file a `{ path }` item names), which `nemia template lint <folder>` reads and `nemia factory add <name> --template <folder>` renders. Only what the
layout gives a place sits inside a template's folder: the workspace's own files (this one, `package.json`, `tsconfig.json`,
`released.json`, `released.ts`, `contracts/`, `test/`) sit beside it, since a render would carry anything inside.
A workflow of a template is the folder a factory holds: `WORKFLOW.md` (its description, `needs:` and body) and one markdown file per step, its keys in the frontmatter. The render copies the folder byte for byte: its settings are declared on its page (`settings:` of `WORKFLOW.md`), read in its files as `${{ settings.<name> }}`, and filled when the workflow loads, with the factory's values; an old `workflow.yaml` is refused with where its keys go.

- `sdlc/` — the team that builds Nemia, with this repository's words taken out: five agents and five workflows, the role skills they
  name, and the scripts their checks run, kept once in `carried/` (`land.ts`, `parts.ts`, `probe.ts`, `needs.ts` — what build's and quick's needs check and
  fix — with `ci-log.ts` and `exec.ts`, which `land.ts` and the scripts of `github-landing` import (`land.ts` also imports `landing.ts`, its reads of GitHub and git, `refresh.ts`, and `accepted.ts`, which reads the gates of files before the land step, so only a head whose files are accepted is merged, and an accepted file the base changed too is brought up or sent back first, whichever add-on brought the gate), `follow.ts`, the runs' watch opened over the api (`NEMIA_SERVER`, the session's token) in the program's own process and the wait for the next pass, which `land.ts` and `ci-watch.ts` import, `pace.ts`, its pure decisions (proved by `contracts/pace.contract.ts`), `land-write.ts`, the pure decisions `land.ts` writes by (`turnWrite`, `landWrite`, `localWrite`, proved by `contracts/land-write.contract.ts`: `landWrite` adds the pull request to the base's merge queue where it has one, and `turnWrite` serializes only a run that changes a derived path there), `land-states.ts`, the words `land.ts` writes `turn` and `landed` with by the way a factory lands, which the `programs/land/program.yaml` of each landing add-on declares as its `states:` and `test/sdlc.test.ts` holds equal, `ci-write.ts`, the pure decisions `ci-watch.ts` and `pushed.ts` write by, `waitState`, the word for CI with no verdict yet, among them (proved by `contracts/ci-write.contract.ts`), `condition.ts`, the one writer of a condition for both programs, which writes only what the api does not serve already (`writeDue` of `ci-write.ts`), `remedies.ts`, the fixes a False left to a person carries as data (`nemia condition --remedies`), its message saying only why: a new False there takes its fixes from `MENDS` and the builders, which `test/remedies.test.ts` judges by Nemia's readers, and `exec.ts`, `refresh.ts` and `landing.ts` import it for the refusals they throw, `refresh.ts`, the refresh `land.ts` and `ci-watch.ts` import (a line that runs what the branch holds, an install, a refresh or the local check, goes through `walled` of `exec.ts`, over `nemia exec`, never a shell of the program's own), and `local-check.ts`, the default `localCheck`), read by a check as `$WF_CARRIED_FILES/<script>.ts`;
  `change.ts` in `quick/`, read as `$WF_WORKFLOW_FILES/<script>.ts`. sdlc lands nothing itself: the land steps of build and quick, wait nodes (`waitsFor:` in the step file's frontmatter, with no body: no session, no agent, no workspace), come from the landing add-on a factory has, and so do its programs. What the repository a factory is applied to decides is a setting, declared by the page of the workflow that reads it, or by `nemia.yaml` where a file outside the workflows reads it, and written in text as `${{ settings.<name> }}`; a carried
  script is never rendered, so a script takes what it needs as a flag (`--check <name>`).
- `blank/` — the empty template: what a factory made from none is put on when it takes its first add-on (the orchestrator names it, `BLANK`),
  and what a person starts from to add workflows one at a time. It holds nothing but its manifest.
- `add-ons/<name>/` — the add-ons Nemia ships, each a package that extends a template (`packages/agent-orchestrator/README.md`, *An add-on*),
  attached by its name: `nemia factory upgrade <factory> --add-on <name>`. `github-landing` and `local-landing` are the two ways sdlc 20 lands, each inserting the `land` wait node after review (so attaching both is refused),
  with its own `programs/land/program.yaml` that runs sdlc's shared `carried/land.ts`; `github-landing` also brings `programs/ci-watch`, its scripts (`ci-watch.ts`, which sends a conflict no refresh mends and a red one re-run did not clear back to implement, twice in all for a run, a person's own send-backs not counted; `pushed.ts`, which it settles the condition `pushed` by: the push of the run's branch, its pull request opened or updated from implement's `title` and `description`, its labels; `label-rules.ts`, which reads the factory's label rules and refuses one whose label no run can carry; `github.ts`, the calls of `gh` they make; `rerun.ts`; `dispatch.ts`, the dispatch of a run GitHub never started; `states.ts`, the words each condition is written with, which `programs/ci-watch/program.yaml` declares as its `states:` and `test/sdlc.test.ts` holds equal; and `pull-request.ts`, whose one verb, `declares-ci`, says whether the repository declares CI), implement's `push` (a wait on `pushed`), `round` and `ci` checks, the `github` MCP server on implement and review, and the settings only GitHub reads. A new sdlc factory starts with `github-landing` where its first volume was cloned from github.com and with `local-landing` otherwise (`spec.addOns`), and an upgrade from 17 attaches the one its `github` setting named (`spec.upgrade`). `accept-files` inserts a command node before the landing (hired to grace, since a command node names its agent) that runs nothing and is gated by the files the branch
  changed under the factory's `acceptPaths` (modified and removed, and added with `acceptAdded`), and brings the role `file-approver` that gate names, bound to nobody. `security-review` inserts a step before review, its agent the add-on's own, and hands
  its findings to review. `nemia template lint add-ons/<name> --template sdlc` reads one in the template, and `test/add-ons.test.ts`
  assembles each alone and both together, and loads their workflows. An add-on has its own version and its own record in `released.json`.
- `sdlc/fences/` — the fence lines all of sdlc's agents share, a YAML list of strings with each rule's reason beside it, named
  by an agent's list as `- { path: fences/<file>.yaml }` and written out whole by the render. Every agent runs `auto` with no allow list and
  no `tools:` list (front-door's `door` has one, since a judge whose fence writes is refused at load), and takes the one file, `every-agent.deny.yaml`: what reaches past the step and the wall does not hold (a push, a kill by name, a session by hand, the workspace's harness settings,
  GitHub's merge). The wall a session runs behind holds the rest: the store, the client's config and whatever else of the home it is not given. Each group kept says what the wall lets
  through, and goes when it no longer does. A fence is one text on every machine, so a rule macOS alone needs stays on all. **A rule is added only for harm outside the step's own workspace**; what an agent should not do inside it is said in its
  instructions, as the read-only agents' (Iris, Agora, Usher) say they change nothing, and Seldon's that he writes what his step names alone. `test/fences.test.ts` proves on the rendered fences what
  each refuses, and that ordinary work runs. A line holding a `${{ settings.… }}` stays on the agent: a shared file's lines are not
  rendered with the settings.
- **Two notes kept on purpose.** Each landing add-on adds its own section to implement's and review's notes (`github-landing/{build,quick}-{implement,review}.md`, `local-landing/…`), whole, since a note is read by an agent whole, and the two ways share the rest in sdlc's. And every
  change to sdlc's content bumps its version in `nemia.yaml` and `released.json`, so two runs that change sdlc side by side meet there:
  the version is what a factory pins and upgrades by, and a digest no version names would let a change ship unnoticed. The version a
  branch writes is cut again at its landing, from the base as it is then (`released.ts cut`, which the factory's `landingRefresh`
  names; `landedVersion`, proved by `contracts/version.contract.ts`), so the second of two such runs takes the next version on its own.
  `contracts/second-run.contract.ts` proves `ci-log.ts`'s `toldOf` and `rerunDue`, whether the watcher re-runs a red CI context
  once or reports it at once; `ci-log.ts` and `ci-write.ts` take their types by a whole `import type`, which the run's type stripping erases from the frozen
  copy, where no `contracts/` sits.

## Traps

- **Any change to a template's content bumps its `spec.version` and records it in `released.json`**, with the digest `nemia template
  lint <folder>` prints: `test/released.test.ts` refuses changed content under a recorded version.
  Bump from the version your branch forked at: where a sibling lands first, the landing re-cuts it (`released.ts cut`), keeping the
  kind of your bump.
- **No word of this repository in a template**: none of its paths, its tools or its owner's settings. `test/portable.test.ts` holds
  the list; a word it refuses goes in the factory's own overlay, not here.
- **sdlc lands two ways, by the add-on a factory has** (`local-landing` in the checkout; `github-landing` on GitHub), which only add: what
  an add-on cannot change in a step, sdlc gates on the add-on's file. The `local` check of implement and the gh needs of build and quick test
  `[ -f "$WF_CARRIED_FILES/pull-request.ts" ]`, a file only `github-landing` carries, which a run freezes into the one carried folder. A carried
  file (a README, a skill, a script) is never filled, so it says both ways in words. The tests load each way: `onGithub` of `test/template.ts`
  detaches `local-landing` and attaches `github-landing`, with its settings.
- **Never import `agent-orchestrator/src`.** The tests reach the orchestrator through its entries (`agent-orchestrator`,
  `agent-orchestrator/run`, `agent-orchestrator/workflow`) and its CLI (`agent-orchestrator/bin`), and run a step's check as the run
  does, by `checkArgv`. The orchestrator never imports this workspace either: it finds a builtin template by path.
- **A test's roots come from `test-kit/scratch`**, the test kit's (`tools/test-kit`), as every workspace's do. `test/origin.ts` is this
  workspace's own, for its script boundaries.
- **Run one test** from this folder: `npx vitest run test/<file>.test.ts`; the whole workspace: `npx turbo run test --force --continue
  --filter=templates`.
