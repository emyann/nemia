# templates — the factory templates Nemia ships

Each folder here but `add-ons/`, `test/` and `contracts/` is a template in the template layout (`nemia.yaml`, `RULES.md`, `agents/<a>/`, `workflows/<w>/`,
`skills/<s>/`, `carried/`, and a file a `{ path }` item names), which `nemia template lint <folder>` reads and `nemia factory add <name> --template <folder>` renders. Only what the
layout gives a place sits inside a template's folder: the workspace's own files (this one, `package.json`, `tsconfig.json`,
`released.json`, `released.ts`, `contracts/`, `test/`) sit beside it, since a render would carry anything inside.
A workflow of a template is the folder a factory holds: `WORKFLOW.md` (its description, `needs:` and body) and one markdown file per step, its keys in the frontmatter. The render copies the folder byte for byte: its settings are declared on its page (`settings:` of `WORKFLOW.md`), read in its files as `${{ settings.<name> }}`, and filled when the workflow loads, with the factory's values; an old `workflow.yaml` is refused with where its keys go.

- `sdlc/` — the team that builds Nemia, with this repository's words taken out: five agents and five workflows, the role skills they
  name, and the scripts their checks run, kept once in `carried/` (`land.ts`, `parts.ts`, `probe.ts`, `pull-request.ts`, `ci-watch.ts`, `needs.ts` — what build's and quick's needs check and
  fix — with
  `ci-log.ts`, `exec.ts` and `rerun.ts`, which `land.ts`, `pull-request.ts` and `ci-watch.ts` import (`land.ts` also imports `landing.ts`, its reads of GitHub and git, and `refresh.ts`), `follow.ts`, the runs' watch opened over the api (`NEMIA_SERVER`, the session's token) in the program's own process and the wait for the next pass, which `land.ts` and `ci-watch.ts` import, `pace.ts`, its pure decisions (proved by `contracts/pace.contract.ts`), `land-write.ts`, the pure decisions `land.ts` writes by (`turnWrite`, `landWrite`, `localWrite`, proved by `contracts/land-write.contract.ts`: `landWrite` adds the pull request to the base's merge queue where it has one, and `turnWrite` serializes only a run that changes a derived path there), and `programs/land/program.yaml`, which keeps `land.ts` running per factory and hands it `github`, `ciCheck`, `landingRefresh`, `landingDerives`, `landingInstall`, `localCheck` and `landingParallel` as flags (`localCheck` inside single quotes, so it holds none; `landingParallel` lands a run that changes no derived path as soon as it is green, without the slot or bringing it up to the base), `ci-write.ts`, the pure decisions `ci-watch.ts` writes by (proved by `contracts/ci-write.contract.ts`), and the program that keeps `ci-watch.ts` running per factory, `programs/ci-watch/program.yaml`, whose `run:` line carries the `ciCheck`, `landingWaitsOnCi`, `landingRefresh`, `landingDerives` and `landingInstall` settings as flags, since a carried script is never rendered, `refresh.ts`, the refresh `land.ts` and `ci-watch.ts` import, and `local-check.ts`, the default `localCheck`), read by a check as `$WF_CARRIED_FILES/<script>.ts`;
  `change.ts` in `quick/`, read as `$WF_WORKFLOW_FILES/<script>.ts`. The land steps of build and quick are wait nodes (`waitsFor:` in the step file's frontmatter, with no body): no session, no agent, no workspace. What the repository a factory is applied to decides is a setting, declared by the page of the workflow that reads it, or by `nemia.yaml` where a file outside the workflows reads it, and written in text as `${{ settings.<name> }}`; a carried
  script is never rendered, so a script takes what it needs as a flag (`--check <name>`).
- `blank/` — the empty template: what a factory made from none is put on when it takes its first add-on (the orchestrator names it, `BLANK`),
  and what a person starts from to add workflows one at a time. It holds nothing but its manifest.
- `add-ons/<name>/` — the add-ons Nemia ships, each a package that extends a template (`packages/agent-orchestrator/README.md`, *An add-on*),
  attached by its name: `nemia factory upgrade <factory> --add-on <name>`. `approve-candidates` inserts a command node after build's and
  quick's review (hired to grace) that runs its `carried/approve.ts` with the factory's `approveCommand` on the candidates the review's
  closeout names, commits, and on GitHub the landing's turn pushes the commit; it was part of sdlc up to 16, so a factory on 16 that uses it takes it as it upgrades to 17
  (`--to <version> --add-on approve-candidates`). `security-review` inserts a step before review, its agent the add-on's own, and hands
  its findings to review. `nemia template lint add-ons/<name> --template sdlc` reads one in the template, and `test/add-ons.test.ts`
  assembles each alone and both together, and loads their workflows. An add-on has its own version and its own record in `released.json`.
- `sdlc/fences/` — the fence lines all of sdlc's agents share, each a YAML list of strings with each rule's reason beside it, named
  by an agent's list as `- { path: fences/<file>.yaml }` and written out whole by the render. Every agent runs `auto` with no allow list and
  no `tools:` list (front-door's `door` has one, since a judge whose fence writes is refused at load), and takes both files: `every-agent.deny.yaml` (what reaches past the step: a push, a kill by name, a session by hand, the harness's settings,
  GitHub's merge) and `machine.deny.yaml` (what nemia does on this machine without its api, the session's token and the person's
  credentials). A group marked *Until isolation* stands in for a sandbox and is
  removed when sessions run in one; `machine.deny.yaml` goes whole. **A rule is added only for harm outside the step's own workspace**; what an agent should not do inside it is said in its
  instructions, as the read-only agents' (Iris, Agora, Usher) say they change nothing, and Seldon's that he writes what his step names alone. `test/fences.test.ts` proves on the rendered fences what
  each refuses, and that ordinary work runs. A line holding a `${{ settings.… }}` stays on the agent: a shared file's lines are not
  rendered with the settings.
- **Two copies kept on purpose.** The `github` setting chooses the passage of each note that differs by it (`${{ if settings.github }}`, `${{ else }}` and `${{ end }}`, each alone on its line) and the check lines: a note is read by an agent whole, and one note per way of landing would copy everything the two share. And every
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
- **sdlc lands two ways, picked by its `github` setting** (false, in the checkout, by default; true, on GitHub). A setting fills
  a value, and a block chooses written text, so what differs by way is written in each file that differs: a check line is one shell `if [
  "${{ settings.github }}" = true ]; then <the GitHub clauses, byte for byte>; else { ${{ settings.localCheck }}; }; fi`, and a
  note keeps only the passage that applies: a `${{ if settings.github }}` part and a `${{ else }}` part, then what the two share after `${{ end }}`. A carried file (a README,
  a skill, a script) is never filled, so it says both ways in words. The tests load each way: on GitHub with `github=true`.
- **Never import `agent-orchestrator/src`.** The tests reach the orchestrator through its entries (`agent-orchestrator`,
  `agent-orchestrator/run`, `agent-orchestrator/workflow`) and its CLI (`agent-orchestrator/bin`), and run a step's check as the run
  does, by `checkArgv`. The orchestrator never imports this workspace either: it finds a builtin template by path.
- **A test's roots come from `test-kit/scratch`**, the test kit's (`tools/test-kit`), as every workspace's do. `test/origin.ts` is this
  workspace's own, for its script boundaries.
- **Run one test** from this folder: `npx vitest run test/<file>.test.ts`; the whole workspace: `npx turbo run test --force --continue
  --filter=templates`.
