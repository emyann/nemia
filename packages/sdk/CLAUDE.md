# @nemia/sdk — what a program is written with

`packages/sdk` is the one package npm is given: a person installs it in a repository of their own and writes a program as plain async
functions (`README.md`, its reader's page, which npm shows). It is a client of the api and no layer: it reaches the api over HTTP with the
program's own token, and no package of ours imports it but the api's tests, which run a program built with it in a factory
(`apps/api/test/program-sdk.boundary.test.ts`).

- `src/index.ts` is what a program imports (`program`, `NemiaError` and the types); `src/run.ts` is what a built program starts by, which the build links in.
- `src/asks.ts` and `src/events.ts` decide, each proved by its contract (`contracts/`): which waiting question is asked next and what its
  settled call writes, and where the place in the events may move.
- `src/serving.ts` starts the two loops below for each factory the program serves, one or, for a shared program,
  those its folder names (`RUNTIME_DIRECTORY`); which it starts and which it leaves is proved (`contracts/serving.contract.ts`).
- `src/answering.ts` and `src/hearing.ts` are the two loops around them, `src/place.ts` the one writer of the state folder's
  `events.json`, `src/api.ts` the one file that calls `fetch`.
- `src/build.ts` (`nemia-sdk build`) writes a program's bundle and its `program.yaml`, so the document says what the hooks do.
- `pack.ts` makes the published tarball: bundled JavaScript, declarations and a manifest of its own. The source's `package.json` stays
  `private`. A release publishes the tarball (`tools/release/README.md`, *The package on npm*).

## Traps

- **`objects` by `import type` alone, and no `effect`**: a value of either would travel in every program, and a tarball that names
  `objects` does not install. The lint's block for this package refuses it, and `pack.ts` drops `objects` from the manifest.
- **What a program weighs is a number to keep.** The README's program that listens is a bundle of 36.6 KB (11 KB gzipped) and rests at 77 MB of
  resident memory, 27 MB of it its own, the rest Node 26's (a bare `node -e` peaks at 49 MB). A program that spawns the CLI and holds
  the typed client took 105 MB; design's sketch took 66 MB. Measure again (`VmRSS`, after a minute at rest) before adding a dependency.
- **The answer's type comes from the condition, never from the hook**: `NoInfer` in `src/types.ts` keeps a hook's return from widening
  the states it is checked against. `test/types.test.ts` holds what is refused.
- **An event may be watched again after it was settled** when the watch reopens at an older cursor: `src/place.ts` remembers the last
  cursors it passed, and a change to the reopening reads `test/hearing.test.ts` first.
- **A condition is asked for as long as the step waits on it**: while the step stands `Checking`, or `AwaitingCondition`, which the api
  serves once a condition was left `Unknown` for an hour. `onChecks` (`src/asks.ts`) says which reason is a wait: never compare one by hand.
- **A settled answer is not asked again for the same try, unless the condition says `revisit`.** The hook is then asked again while the
  step stands `Checking`, `AwaitingCondition` or `CheckFailed` on that try, and an `Unknown` it answers replaces the settled answer, so the step's check is
  made again. A hook that revisits reads `was` first: it is called with a `True` in place too.
- **A setting that changes starts the factory's own programs again**, whether they read it or not: the change is a new generation of the
  factory, which each program's task id holds (`programTaskId`, in the orchestrator). A hook must bear being stopped and called again. A
  shared program goes on: its next call reads the new value.
- **Nothing here may keep one factory's state where another reads it**: what a loop knows is on its `Working`, made anew for each factory,
  and no module of `src/` holds a variable. A line about a factory goes through its `log`, which opens it with the factory's name.
- **A hook that throws is called again, more slowly each time, and writes nothing.** The run says only that it waits; the reason is in
  the program's log (`nemia programs log <factory> <program>`).
- **The README's programs are compiled and built by the tests** (`test/readme.ts`): change an example there and run `build.boundary` and
  `pack.boundary`. `examples/teller.ts` is the README's first one as a file, run by `test/teller.test.ts`, which holds the two equal, and
  shown whole by the docs site: change both.
