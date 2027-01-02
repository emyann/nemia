# ae — an engine for agent sessions

A scheduler for agent sessions on your own machine. It does **one thing**: take a brief, run one
agent session to completion, and let you follow it — surviving its own death while it happens.

The part you must read to understand it is `src/core/domain.ts`, and `decide` in it is a screen long; the lifecycle it moves a task
along is `src/core/lifecycle.ts`, a statechart ([The lifecycle](#the-lifecycle-a-statechart-used-as-a-function)).

```bash
npm test                 # no money spent
AE_LIVE=1 npm test       # adds the one test that runs a real Claude Code session, and spends some
npm run typecheck
node bin/ae.ts           # the verbs
```

`test/readme.test.ts` holds this file to the code: it fails when this README names an environment
variable nothing reads, a file that does not exist, an `ae` verb the CLI lacks, or a count of tests
or lines — and when a source file or a brief key goes unmentioned here.

A test kept beside its source, `src/**/*.test.ts`, is type-checked under `test/tsconfig.json`, which `src/tsconfig.json`
references beside the package's own: a lint of that test alone, as the pre-commit hook runs, finds its project through it.

## Where this stops

**The engine runs one workload on one harness. Anything that knows about a *second* workload is
the upper layer.** "Implement, then review" knows about two — so do DAGs, boards, columns and
pull requests. They are built *on* this, through `src/index.ts`, and none of them needs `decide`
to change.

Definition of done — a closed list, and it is closed:

- [x] run a workload on a harness: durably, observably, to completion
- [x] any harness, chosen per task (`claude`, `codex`, `command`)
- [x] attempts, stop, logs — as text, each stream of a process whole (`output`), and as the conversation to follow (`transcript`)
- [x] a person's words into a session while it runs, on the record (`say`)
- [x] queued and admitted — a task waits for a word before it starts: `admit`'s, or the engine's own under its ceiling
      (`maxConcurrent`), per pool, the highest `priority` first
- [x] the feed — a cursored stream of everything that happened
- [x] resume — a task filed with `resumeFrom` continues that session; one attempt per start, and nothing tried again here
- [x] deadline — the time the machine was up since an attempt started, or a held-open turn's first one: on the monotonic
      clock within a boot, which does not run while the machine sleeps, and on the wall clock across a reboot; also the only
      thing that ends a `blocked` session, which waits on a person forever — and is not counted at work while it waits
- [x] isolation — `--worktree`, declared per task, cut by the harness

**The engine is finished.** The next thing to build is a consumer of it, not more of it. If a
change seems to belong in here, check it against the boundary above first: it almost certainly
knows about a second workload. A knob on the workload is a field carried on the task and read by a runner, never a callback
into `decide`. The harness's own — `model`, `permissionMode`, `tools`, `allowedTools`, `disallowedTools`, `effort`, `mcp`,
`contextTokens`, `worktree`, `budgetUsd`, `mounts`, `callAdmission`, `pictures`, Claude Code's own flags under `claude`, and Codex's own under `codex` — are one object, the task's `config` (`HarnessArgs`, `src/harness/args.ts`):
the adapter's configuration, which `domain.ts` and `engine.ts` hand to the runner without opening, and
`test/core-reads.test.ts` refuses either the day it reads one — or names a budget at all. `queued` is the task's own, read by
`decide`: whether its turn waits for `admit`.

**No named field per harness flag** (the owner, 2026-09-25). A flag only Claude Code has goes under `claude`, and one only Codex has
under `codex` (`trustFrom`, below); a key is named
on `HarnessArgs` only when more than one harness is given it (the model, the effort, the tools, the fence, `mcp`, the budget),
another harness translates it (`worktree`, which Codex turns into a worktree of its own and the A2A release carries), a spec
declares it or a layer above judges it (`contextTokens`). A key moved
into the bag is read at its old place off a journal (`upgrade` in `src/core/engine/journal.ts`) and refused there, naming
the new place (`FORMER_ARGS`): `remoteControl` moved on 2026-09-25. A key taken away with nothing in its place is refused naming
what to do instead (`TAKEN_ARGS`), and `upgrade` drops it from an old journal: `background`, which ran a session as `claude --bg` until
2026-10-24, and `projectMcp`, `projectMcpFrom` and `checkoutMcp`, which chose servers of a checkout's `.mcp.json` until 2026-12-29.

### Mounts

A task reaches folders beyond its `cwd` through `config.mounts`, as a Pod's container is given its `volumeMounts`: each an absolute
path and whether the session may only read it — `[{ "path": "/srv/notes", "readOnly": true }]` (`Mount`, `src/harness/mounts.ts`).
A local process sees the disk as it is, so a mount's source and its place are one path. `readOnly` is required: a mount left
unmarked is refused, never silently writable. `file()` refuses a value that is not a list, an entry with a key a mount
has not, a path that is not absolute and resolved or holds a NUL, and a path given twice (`mountsRefusalOf`).

Each harness renders them its own way, and one that cannot hold a mount's mode refuses the task before it is journalled, naming
the harnesses that do (`HarnessSpec.mounts`, `mountsMisplaced` in `src/service/harness-refusal.ts`):

- **Claude Code** holds both modes. Each mount is an added directory (`additionalDirectories`), and a read-only one
  is also `Edit(//<path>/**)` in the one list of denied tools (`claudeDenies`). An added directory grants writes
  as well as reads where the mode lets a session write; the deny holds the folder read-only in `dontAsk`, `acceptEdits`, `auto`
  and `bypassPermissions`, a Bash redirection into it included. A path a permission rule cannot carry — a parenthesis, a
  glob's `*`, `?` or bracket, a backslash, a whitespace other than a space (`CLAUDE_UNRULED`) — is refused; a space, a comma and braces
  are carried. The vocabulary door answers the same characters (`unruledIn`), for a caller that builds a rule from a path.
  An added directory also lists the folder's own `.claude/skills` in the session; its `CLAUDE.md` is not read. The vocabulary door
  names the folders a harness reads so as its own configuration (`CONFIG_FOLDERS`, `configFolderIn`), for a caller that puts
  files into a folder it mounts.
- **Codex** holds a read-only mount and is given nothing for it: its `read-only` and `workspace-write` sandboxes read the whole
  disk and write only the workspace. It refuses a read-only mount in `danger-full-access`, which writes everywhere, and a writable
  one, which only `--add-dir` would give and `exec resume` rejects.
- **The command harness and a remote agent** hold none: a command has no rule about a folder, so one it is given is marked
  `backendOnly`, below, and a remote agent has none of this machine's disk. A `RunnerOps` brought as its own is handed them.

A mount marked `backendOnly: true` is given to the backend that runs the session (`docs/backends.md`) and the harness is told nothing
of it (`harnessMounts`): Claude Code gets no added directory and no rule, and neither Codex nor the command harness refuses it, in either
mode and whatever its path. It is for what the programs a session starts need and its own tools do not. On a backend that walls nothing
it changes nothing. Refused beside `ruled`, with a value other than true, and on a remote agent, which no backend of ours runs.

### Admission

A task asks a command before each of its session's calls to some tools through `config.callAdmission`, as a Pod's probe gives the kubelet
an `exec` to run: `{ "command": ["my-admit"], "tools": ["Bash"] }` (`Admission`, `src/harness/admission.ts`). The command reads the
call on its stdin, `{ tool, input, cwd }` (`AdmissionCall`), and prints `{ decision, message }` (`AdmissionAnswer`): `allow`, `ask`
the person, or `deny`; or nothing, for no opinion, and the call meets the session's own rules. A command that fails, runs past 20
seconds or prints what is no answer answers `ask`: a fault goes to the person, never through. An answer that says its sentence as
`reason`, the spelling `message` retired, is read as its `message`, the adapter saying the fix on its stderr. A call to a tool `tools` does not name
pays no process. `file()` refuses a value that is not `command` and `tools` alone, a command that is not a list of strings with no NUL,
and `tools` that names no tool (`admissionRefusalOf`); and admission on a harness that runs no command before a call — Codex, the
command harness, a remote agent, a `HarnessSpec` that does not declare `callAdmission` — naming those that do (`admissionMisplaced`).

- **Claude Code** runs it as a `PreToolUse` hook matched to `tools`, merged into the task's
  `claude.settings` after the hooks they hold (`admittedFlags`); settings given as a file beside admission are refused, since the
  runtime rewrites no file. The hook runs the runtime's own adapter, `ae admission -- <command…>` (`admitCall`, loaded with no engine), which turns Claude
  Code's hook input into the call and the answer into its `permissionDecision`. A hook's `ask` prompts over the session's allow
  rules, a person's "don't ask again" among them; its `allow` does not lift an `ask` rule (`CLAUDE.md`, *Claude Code, as a harness*).

### One attempt per start

The engine starts one attempt at a task, and whatever ends it settles the task: `succeeded` when its harness ended it done,
`failed` when it failed, was lost, could not start or ran out of time, `stopped` when it was asked to stop.
Nothing here tries again. Whether to — and whether to continue the session or start clean — is a judgement about the work,
so it is the caller's: file the task again, with `resumeFrom` the session's id to continue it. In a workflow the orchestrator
does it, as `retries:` after a check refuses a step and as `wf retry` for a try that failed, was lost or could not start.

`EndReason` is recorded on the `ended` event rather than inferred later, because by the time anyone decides, the evidence is
gone, and *lost* and *failed* are different facts: a lost session's transcript is real work nobody judged, and a failed one is
a conclusion that dropping a model back into its context tends to reproduce. An attempt the harness refused before a session
ran (`unstartable`) keeps the `resumeFrom` it was filed with on its record, so a caller that continues it continues that chain
(open issue 5).

Until stage 4a part 2 the engine decided this itself: `maxAttempts` counted attempts and a `resume` policy (`interrupted`,
`always`, `never`) chose between continuing and starting clean. Nobody used it — the orchestrator filed every task
`maxAttempts: 1` — and both are retired: `file()` and `ae file` refuse either, at any value, saying where trying again went. A
journal written before still folds, and one with several attempts reads as it did.

Verified against the live harness, when the engine still continued attempts itself: attempt 2 resumed attempt 1 under
**its own name**, got a fresh session id from the harness, and genuinely continued the conversation (`COUNT.txt` came back
`1\n2`). Two rows on the board, one thread of work — which a filing with `resumeFrom` does the same way.

## The model

```
DESIRED   what you asked for      →  the journal, append-only JSONL      (ours)
OBSERVED  what the machine does   →  a run file per session               (its worker's, or a remote agent's Task)
JOIN KEY  a name we choose        →  ae/<task>/<attempt>
                                        ↓
                            decide(desired, observed) → one action
```

That's the whole engine. `decide()` is pure, total, and returns exactly one step; everything
effectful is the four verbs of `Runner`, and four optional ones: one that finds a session by its name for less than observing them all, one that lets a finished session go, one that reads its conversation, and one that hands a running session a person's words. Kubernetes' control plane for the loop, durable
execution's journal for the memory, and the local harness as the kubelet.

**The engine never holds a session.** A step on `claude` runs as a job — one session on the Agent SDK in a process of its own
(`bin/ae-claude-job.ts`), in a worker the engine detaches, whose run file is its registry, and the session outlives the engine. A
session the daemon holds attached (*Attached: Claude Code on the Agent SDK, durable by resume*) is the holder's, which is not the engine. So a three-hour session is not a three-hour
process here — the engine can be killed, upgraded or restarted at any point in it.

### The lifecycle: a statechart used as a function

Since thin runtime stage 5 (2026-09-25) `decide` is three readings and a move. `lifecycleOf` reads where a task stands off
its journal alone; `observe` reads one event off the journal and the pass's sightings — the harness let the session go, the
deadline passed, nothing runs and the turn ended `failed`; and the lifecycle, an [XState](https://stately.ai/docs/xstate)
machine in `src/core/lifecycle.ts`, names the edge for that event in that state: the next state and the one action. **The machine
never runs.** No actor, no interpreter, no timer: XState's pure `transition(machine, snapshot, event)` is asked what an edge
does, from a snapshot built for the state the journal gave. The journal stays the state, a pass carries nothing, and a
restart reads the same state off the same journal — adoption after a crash is the `starting` state's self-edge on a
session found under the name.

The states are A2A's `TaskState` — `submitted`, `working`, `input-required`, `completed`, `failed`, `canceled` — and three
of the runtime's own: `starting` (an attempt's intent journalled, no spawn: the crash window), `stopping` (a person asked it
to stop) and `ending` (no attempt runs and the record says how the turn ended). A2A's `rejected` is an attempt's
`unstartable` end. A person's word — `stop`, `answer`, `close` — enters a state by the journal entry its verb writes; the
machine's edges are what a pass does. The phases a person reads on `ae show`, `ae ls` and the layers above are `viewOfState`'s,
one closed set (`TaskPhase`, `TASK_PHASES` in `src/core/session.ts`): `pending`, `starting`, `working`, `quiescent` (at work and
not computing), `needs-human`, `input-required`, `idle`, `restarting`, `between-attempts`, `ending` (no attempt runs and its end
is not yet recorded), `stopping` (a person asked it to stop and it has not settled), and, settled, the outcome: `succeeded`, `failed` or `stopped`. Beside an attempt in flight the look saw, a
view carries `session`, the sighting's own state in A2A's names, so a reader that wants the session's word reads it there and
never out of the phase. The phase is read off the lifecycle state through one table (`PHASE_OF_STATE`, `src/core/phase.ts`).

**A sighting speaks the same names** (since 2026-09-25). `Sighting.state` is `SessionState`, a literal union of A2A's
eight `TaskState` names in `src/core/session.ts`: the SDK stays out of the pure core. Each driver translates its harness's words
once, at its own edge, and says why there: the detached worker's run file, which keeps the worker's words, in `detachedStateOf`; a remote agent passes its Task's
state through; a `RunnerOps` brought as its own reports A2A's names, and `formerStateOf` reads the five former words where a
remote registry entry an older runtime wrote still says them. `observe` gives the three names no harness spoke before no event of their own, since each asks nothing
the journal can tell apart: `submitted` is at work (`SESSION_LIVE`, or quiet), `auth-required` waits on a person as
`input-required` does (`SESSION_BLOCKED`, `waitingFor` says which), and `rejected` is an end recorded `failed`. So the
machine and its diagram did not change. An attempt ends with an `Outcome` — `succeeded`, `failed` or `stopped` (`endOf`), the
words a settled task's phase says; an `ended` an older runtime wrote as `done` reads `succeeded` (`upgrade`), so a journal written
before folds as it did. A live sighting's state reads into a phase by one total table (`LIVE_PHASE`), and admission holds a slot
by another over the phase (`HOLDS_SLOT`). `test/session-state.test.ts` holds the corpus as it
stood before the names changed, translated, to the action `decide` answered then in every case
(`test/fixtures/decide-corpus.json`), and each of the three names to the one it joins.

**An event with no edge is refused, never guessed.** `decide` answers `nothing` with the refusal on it (`refused`), the
pass reports every one on its `TickReport` (`refused`: task, state, event), `ae tick` prints each, and the orchestrator's
`wf up` logs each once while it lasts. A settled task is asked nothing (`settledQuiet`, `decide`'s first line), so the
store's settled tasks are never refused. `src/core/lifecycle.test.ts` walks a corpus of every journal shape under every
sighting and holds that each move is an edge that lands where the journal it writes then says, and that every edge is
taken. This diagram is the machine's, generated by `diagram()` in `src/core/lifecycle.ts`, never drawn: the repository's
diagram test (`tools/guards/test/diagrams.test.ts`) fails when it differs, naming the command on its marker.

<!-- diagram:lifecycle:begin — generated, from the repository's root: node -e "import('./packages/agent-runtime/src/core/lifecycle.ts').then((m) => console.log(m.diagram()))" -->
```mermaid
stateDiagram-v2
  state "input-required" as input_required
  [*] --> submitted
  submitted --> starting: READY / start
  submitted --> submitted: QUEUED / nothing
  submitted --> submitted: PREVIOUS_LIVE / stop
  submitted --> failed: NO_SESSION_TO_CONTINUE / settle
  starting --> starting: SESSION_LIVE / nothing
  starting --> starting: SESSION_IDLE / nothing
  starting --> starting: SESSION_RESPAWNING / nothing
  starting --> ending: RESPAWN_OVERDUE / record-end
  starting --> starting: SESSION_BLOCKED / nothing
  starting --> input_required: SESSION_QUIET [holds] / record-end
  starting --> ending: SESSION_QUIET / record-end
  starting --> input_required: SESSION_ENDED [holds] / record-end
  starting --> ending: SESSION_ENDED / record-end
  starting --> ending: SESSION_STOPPED / record-end
  starting --> starting: DEADLINE_PASSED [live] / stop
  starting --> ending: DEADLINE_PASSED / record-end
  starting --> working: UNSPAWNED / spawn
  starting --> starting: UNREAD / nothing
  starting --> ending: SPAWN_REFUSED / record-end
  working --> working: SESSION_LIVE / nothing
  working --> working: SESSION_IDLE / nothing
  working --> working: SESSION_RESPAWNING / nothing
  working --> ending: RESPAWN_OVERDUE / record-end
  working --> working: SESSION_BLOCKED / nothing
  working --> input_required: SESSION_QUIET [holds] / record-end
  working --> ending: SESSION_QUIET / record-end
  working --> input_required: SESSION_ENDED [holds] / record-end
  working --> ending: SESSION_ENDED / record-end
  working --> ending: SESSION_STOPPED / record-end
  working --> working: DEADLINE_PASSED [live] / stop
  working --> ending: DEADLINE_PASSED / record-end
  working --> working: UNSEEN_IN_GRACE / nothing
  working --> working: UNREAD / nothing
  working --> ending: LOST / record-end
  input_required --> input_required: AWAITING_INPUT / nothing
  stopping --> stopping: SESSION_LIVE / stop
  stopping --> stopping: SESSION_IDLE / stop
  stopping --> stopping: SESSION_BLOCKED / stop
  stopping --> stopping: SESSION_QUIET / stop
  stopping --> stopping: SESSION_ENDED / record-end
  stopping --> stopping: SESSION_STOPPED / record-end
  stopping --> stopping: UNSPAWNED / record-end
  stopping --> stopping: UNSEEN_IN_GRACE / record-end
  stopping --> stopping: LOST / record-end
  stopping --> stopping: UNREAD [overdue] / record-end
  stopping --> stopping: UNREAD / nothing
  stopping --> canceled: NOTHING_OPEN / settle
  ending --> completed: CLOSED [lastDone] / settle
  ending --> failed: CLOSED / settle
  ending --> failed: DEADLINE_SPENT / settle
  ending --> completed: ATTEMPT_ENDED [endedDone] / settle
  ending --> canceled: ATTEMPT_ENDED [endedStopped] / settle
  ending --> failed: ATTEMPT_ENDED / settle
  ending --> ending: UNREAD / nothing
  ending --> ending: PREVIOUS_LIVE / stop
  ending --> ending: BACKING_OFF / nothing
  ending --> ending: PARK_HELD / nothing
  ending --> starting: RESTART_DUE / start
  submitted --> stopping: requestStop [stoppable] (by person)
  starting --> stopping: requestStop [stoppable] (by person)
  working --> stopping: requestStop [stoppable] (by person)
  input_required --> stopping: requestStop [stoppable] (by person)
  ending --> stopping: requestStop [stoppable] (by person)
  input_required --> submitted: answer [awaitsWord] (by person)
  input_required --> ending: close [awaitsWord] (by person)
  completed --> [*]
  failed --> [*]
  canceled --> [*]
```
<!-- diagram:lifecycle:end -->

The guards: `holds`, a task held open whose attempt ends `done`, waits on a person; `live`, a session past its deadline
still running is stopped rather than ended; `overdue`, a person's stop whose harness could not be read (`UNREAD`) ends
the attempt once its deadline has passed, and waits for a read until then; `lastDone`, `endedDone` and `endedStopped`, the
end a task settles on. A person's verbs are no edges, since no pass takes them: `VERBS` declares each, drawn above with
who writes it and no action — `requestStop` from any state not final and not `stopping` under `stoppable`, `answer` and
`close` from `input-required` under `awaitsWord` — and each is asked of the lifecycle by `verbMove` (`src/core/verbs.ts`), which takes it exactly from its
`from` states, `stoppable` and `awaitsWord` being the names the diagram gives those states; `src/core/verbs.test.ts` holds each refusal to that move. `UNREAD` is a pass that could not read the attempt's harness (`Observation.unread`): nothing is
known of the session, so nothing is done in `working` — where the deadline, read first, still ends it — and it never
counts toward `LOST`; in `starting` it is read before the missing spawn, so an intent a crash left with a session running
under its name is neither spawned a second time nor cut until a pass reads the harness. XState
is a dependency of this package alone, imported by `src/core/lifecycle.ts` alone (`test/xstate-boundary.test.ts`), and no
entry exports the machine or its move, as none exports `decide`. `agent-runtime` exports its graph as plain data
(`lifecycleGraph`: the states, the edges, the verbs, the first and the final states), which the board's Debug panel draws a task's path on.

**A task's path through it is read, never kept.** `engine.path(taskId)` replays the journal entry by entry (`pathOf`,
`src/core/path.ts`): for each, the state `lifecycleOf` reads off the journal up to it, the entry's kind and its `at`, from the
filing to now. It writes nothing and asks no harness. The event is the journal's word — `spawned`, `ended`, `input` — and never
the machine's, which a pass computes from its sightings and does not journal; a person's verbs (`stop-requested`, `input`,
`closed`) move a task where `VERBS` says and no pass does, and the path shows the move all the same. A task this engine has no record of has an
empty path.

### Letting a finished session go

Once an attempt's end is on the record, the engine asks its runner to **release** the session (`release`, optional on `Runner`):
I/O applied to the record, not a decision — `decide` is not asked — and level-triggered, asked on every pass that still sees such a
session, so a crash between writing the end and releasing is repaired by the next pass. A remote agent's entry moves to
`remote/done/`, where `find` and `logs` still read it. Claude Code, Codex and the command harness keep their run files: those are the
record `logs` reads, and a job's process has exited with its session. A detached runner's `release` removes nothing, and stops what
an ended run left in its harness's process group (*One mechanism for every local harness*), failing while anything is left so it is
asked again; it sends nothing while the run's worker is still at work, whose own exit writes what the session cost. Until 2026-10-24 a `claude --bg` session was released by
`claude stop` and `claude rm`; a journal from then reads as it did.

### Why there are no leases

Because we do not own the thing being leased. "Is it still running" is a question we *ask*
(`observe`) rather than a claim we *hold*. That deletes the lease table, the renewal timer, the
liveness probe, the expiry reclaim and the abort plumbing — most of the version of this that tried
to own the process.

## Using it

The engine is an Effect service, `Engine`, and `agent-runtime` its one face: `Engine.layer(options)` takes the engine's options,
whose `root` — where the file-backed store lives — is required and has no default, so an engine built with none does not compile:
whoever composes the program says where its records go (`ae` reads `AE_ROOT` once, in `src/cli/main.ts`, and hands the root down),
and each verb is an Effect whose refusal is a tagged error (`FileRefused`, `TickRefused`, `ListRefused`, …) whose message says
what to do instead, with no verb in front. A program is run at its edge — `ae`, the api's server, a test — with `Effect.runPromise`;
a caller that writes no Effect reaches the system through the api. Keep your `effect` version aligned with this package's: Context
tags are identity-based, and two copies in one tree do not see each other's services. The examples further down are lines of such a
program, `engine` the service it yields (`const engine = yield* Engine`).

```ts
import { Effect } from 'effect'
import { codex, Engine } from 'agent-runtime'

const layer = Engine.layer({ root, harnesses: { claude: 'claude', codex } })

const { entries, cursor } = await Effect.runPromise(
  Effect.gen(function* () {
    const engine = yield* Engine
    yield* engine.file({ brief, cwd, harness: 'codex' })
    yield* engine.tick()
    return yield* engine.feed(0)
  }).pipe(Effect.provide(layer)),
)
```

Bring your own store — a `StoreOps`, each method an Effect, `list` an Effect value, and `subscribe(onChange)`, optional, to wake
`watch`. Each event is handed to `append` as JSON holds it (no key holds `undefined`), and `read` and `feed` must give back what JSON
can hold: an entry with a key holding `undefined` is refused, as one no runtime wrote is. `warm(taskIds)`, optional, is told after each pass which
tasks are still open: a store may keep their journals in memory and should keep no other, as the files store does. `marked` and `mark(marks)`, optional, are the store's settled marks: after a pass skips a settled task the store has no mark of,
it is asked to keep one (the task's id and its attempt count), and a fresh engine's first pass reads `marked` and skips those tasks without opening their
journals. A store answers a mark only while nothing was appended to the task since it was written (the files store compares the journal's size), and drops a forgotten
task's mark in `forget`; a store that omits both has every task folded on a first pass. `readOnce(taskId)`, optional, is `read` keeping nothing in memory: what `kept`
and the bodies' sweep, which walk every task, read each through. `summaries`, optional, gives what `journalSummaryOf` said of each journal the store put away, such as in
a compressed form, so that a new process's first `kept` does not read it.

Nemia's orchestrator brings its own store: the daemon's tasks are rows of the store's database (`tasks` and `task_events`, and
`task_packs` and `packed_tasks` for the old ones, compressed, in its `<store>/db/state.db`), handed to the engine as a `BodiedJournalOps` through the `journal` option, and each body stays a file, kept by
the runtime's own `filesBodies`. No SQL enters this package. `ae` run alone keeps the files store over its own `AE_ROOT`, and it does not
read the daemon's tasks: those are read through `nemia` (for a step's closeout, `nemia step <run> <step>`).

```ts
import { JournalError } from 'agent-runtime'

const tried = <A>(taskId: string, f: () => Promise<A>) =>
  Effect.tryPromise({ try: f, catch: (e) => new JournalError({ taskId, message: String(e) }) })

Engine.layer({
  root, // still required: the engine's runners write under it, whatever store keeps the records
  journal: {
    append: (taskId, event) => Effect.asVoid(tried(taskId, () => db.event.create({ data: { jobId: +taskId, payload: event } }))),
    read:   (taskId) => tried(taskId, async () => (await db.event.findMany({ where: { jobId: +taskId } })).map(r => r.payload)),
    list:   tried('', async () => (await db.job.findMany()).map(j => String(j.id))),
    feed:   (after) => tried('', async () => { /* WHERE id > after ORDER BY id */ }),
  },
})
```

Bring your own harness — three ways, in order of how much you have to write:

| | |
|---|---|
| `'claude'` | Claude Code as the engine runs it: every session on the Agent SDK — a task as a job, always in a process of its own, and a long-lived session (`restartPolicy: 'Always'`) attached in the daemon's holder |
| a `HarnessSpec` | any CLI that runs a prompt and exits — a command and an exit code |
| a `RunnerOps` | four Effect methods, and eight optional ones, `find`, `output`, `outputPage`, `inUse`, `release`, `transcript`, `say` and `refuses`, for anything else at all; its own `refuses` is asked by `file` |

**`src/cli/main.ts` builds its engine from `Engine.layer(…)` once and runs each verb as an Effect**, a refusal worded by the runtime's
`refusalWords` — a `WordedRefusal`: exit code 2, the message led by the verb, the refusal's `reason` kept (`REFUSAL_REASONS`, `src/core/refusal-reasons.ts`), which `ae` prints in brackets after the sentence — through the entries alone. `test/verb-refusals.test.ts` pins the
`Engine` service's verbs and holds each verb's refusal to a tagged error with a `reason`, that `refusalWords` words so.

The bare `file` building block (`src/core/engine/filing.ts`) refuses what `Engine`'s `file` refuses of the task itself, in the same
sentence — `refusalOf` in `src/core/engine/filing.ts` for the task's own fields, and `argsRefusalOf` in `src/harness/args.ts` for the
checks every harness shares of its `config`, which `file` asks and every `Runner` made by `Runner.layer` asks too, so a runner built
with `Runner.of` alone is no way round them; `test/refusal.test.ts` holds both — and fails with `FileRefused`, a tagged error beside
`JournalError`, with nothing journalled. It refuses no harness's words: it has no harnesses to ask, so an unknown harness or a
permission mode the harness rejects is still journalled there (open issue 6). `Engine`'s `file` has them, and refuses them in that
harness's words (`harnessRefusalOf` in `src/service/harness-refusal.ts`).

## Several harnesses, one board

A task picks its harness in the brief. Verified live, concurrently, on one board:

```
t-mtxodj74  claude    succeeded  1/1  Write a JavaScript function isPalindrome(s)
t-mtxodjd4  codex     succeeded  1/1  Write a file REVIEW.md containing three bullet
```

```md
---
cwd: /path/to/repo
harness: codex        # claude (default) | codex | command
---
Review the diff on this branch for race conditions.
```

Three are wired:

| harness | how it runs | who keeps the registry |
|---|---|---|
| `claude` | a job: `query()` in `bin/ae-claude-job.ts`, in a worker we detach, printing the SDK's messages as a stream of JSON lines, holder or not; a long-lived session attached in the daemon's holder alone | **us**, a run file |
| `codex` | `codex exec --json`, in a worker we detach | **us** — a directory of run files |
| `command` | the process a task's `config.command` names, same worker — no agent at all | us |

**A Codex spawn is refused while `codex login status` exits nonzero** (`prepare`, `signedOutRefusal` in `harness/codex/codex.ts`):
the attempt ends `unstartable` in words quoting Codex's last line and naming `codex login --device-auth`, typed as the user the
daemon runs as, after which the step is tried again; an answer past `CODEX_SIGN_IN_MS` (15s), or a `codex` that does not start,
refuses nothing. Measured at codex-cli 0.154.0 (2026-11-11): signed in, it prints `Logged in using ChatGPT` on stderr and exits 0;
under a `CODEX_HOME` with no sign-in, `Not logged in` on stderr, exit 1. A walled session is asked under the home of its own it runs in,
which reads the sign-in from the host's `auth.json` and never from the system's keychain: signed in to the keychain alone, it is refused in
words naming `codex login --device-auth -c 'cli_auth_credentials_store="file"'`, which signs in to the file.

**Where a harness's program is found.** A layer above names a folder, `EngineOptions.harnessBin` (the orchestrator's tools folder's
`bin/`, where a person activates a harness), and the runtime looks there first, at every spawn and every ask, so a harness put there
after the engine started is run by the next session with no restart (`programIn`, `src/harness/harness-bin.ts`). Claude Code is found
by one resolver every road shares, a held session, a job, its sign-in check, its quota and a `claude mcp` child (`claudeExecutableOf`,
`harness/mcp-sign-in.ts`): 1. the one named, the engine's `claudeExecutable`, or `AE_CLAUDE_EXECUTABLE` where the caller reads it;
2. `<harnessBin>/claude`, where it exists; 3. the one the Agent SDK bundles for this platform, which a checkout has and a release does
not; 4. the `claude` on PATH, last, so a checkout never runs a person's own Claude Code over the pinned one without a word. A job is
handed what its spawn found as `AE_CLAUDE_EXECUTABLE`, and its own process resolves the rest (`bin/ae-claude-job.ts`); the quota
never asks the one on PATH. Codex is `<harnessBin>/codex` where it exists, else the `codex` on PATH, spawned and asked its sign-in
alike (`codexProgramOf`): its spec looks for it in its `prepare` and runs it as `io.program`, and the engine gives a spec that looks
(`HarnessSpec.inHarnessBin`) its `harnessBin`. What each harness needs to be installed and signed in is its declaration's `needs`
(`HarnessNeeds`), measured in `docs/harness.md`, *Installing a harness*.

**A Claude Code job's spawn is refused while `claude auth status` says signed out** (`prepare`, `claudeSignedOutRefusal` in
`harness/claude/sign-in.ts`, judged by `claudeSignInOf`, proved by `contracts/claude-sign-in.contract.ts`): the attempt ends
`unstartable` before anything runs, in words naming `claude setup-token` and `CLAUDE_CODE_OAUTH_TOKEN`, which the engine reads when it
starts, or `claude auth login`, typed as the user the engine runs as, after which the task is tried again. The Claude Code asked is the
one the session would run (the engine's `claudeExecutable`, else `AE_CLAUDE_EXECUTABLE`, else `<harnessBin>/claude`, else the SDK's
bundled one, else the `claude` on PATH: `claudeExecutableOf`, below), in the session's
working root and environment, the task's `config.env` included. An answer past `CLAUDE_SIGN_IN_MS` (15s) refuses too, saying the check
did not answer; a Claude Code that does not start, or answers neither way, refuses nothing. It sees a credential's presence, never its
validity: measured at 2.1.322 (`docs/harness.md`, *`claude auth status`*), a placeholder token reads signed in, so an expired, revoked
or mistyped one still fails at the session's first request. Only a job is asked; a long-lived session held attached is not.

**One mechanism for every local harness.** A Claude Code job, `codex exec` and a command each run in the foreground and exit, and
none keeps a registry another process can ask. So we detach a worker per session and keep the registry ourselves
(`bin/ae-worker.ts` writes it, `src/harness/detached/detached.ts` reads it). Until 2026-10-24 Claude Code's `--bg` sessions were
read from its own registry (`claude agents`) instead; no code reads it now.

That costs exactly one thing: **a heartbeat**. A worker that gets killed leaves a run file saying
`working` forever, and nothing on disk tells that apart from a session thinking hard. So the worker
beats every 5s, and a stale beat is dead only once its worker's process is gone too — which is a lease, in the only form a
lease has ever taken. It is the price of not having somebody else's registry to read, and therefore the
price of running more than one harness. It is a handful of lines, because the engine already had a
journal and a seam.

Slow is not dead. The spawn records the worker it launched beside the run (`<name>.launched`: its pid, when that process started
and the boot), and a look that finds a `working` run's beat past `STALE_MS` asks whether that very process is still there: alive,
a worker whose first beat is late under load, or whose beat is, is working; gone, its run is `failed` (`leaseWord`, proved by
`contracts/lease.contract.ts`; `workerSeen`, `src/harness/detached/launched.ts`). A run that names no such worker — spawned before
it was recorded, or on a machine with no `/proc` — is judged by the clock alone, as before. No bound is put on a start: a worker that
never beats while its process lives is ended by its task's deadline. On 2026-11-11 two reviews were read failed 30 s after their
spawn while their workers, slow under a load of 65, were starting, and ran on orphaned (`docs/open-issues.md`).

What is called dead is stopped. The worker writes its harness's pid and start on the run file (`harness`) as it spawns it, and
once a run has ended — its worker wrote its end, or is gone — what is left in its harness's process group is ended by the runner's
`stop` and `release` (`stopRunOf`, `src/harness/detached/left.ts`): SIGTERM from the first ask, kept in `.stop`, and SIGKILL once the
run's stop grace has passed since (`leftSignal`, proved by `contracts/left.contract.ts`). A process that left the group with
`setsid` is not reached. A worker is signalled only where its beat is fresh or its identity is proven: a stale run that names no
worker is left `.stop` alone, so one that starts late starts nothing, and no pid nothing proves is its worker is signalled.

The beat is written on two clocks: `heartbeatAt` on the wall clock, and `beat`, `{ boot, ms }`, on the monotonic clock every
process of a boot shares. The lease is measured on `beat` when it was written in this boot, so a wall clock stepped forward
(NTP, a VM's time sync) never reads a live worker dead; a beat of another boot, or none, is measured from `heartbeatAt`
(`elapsedMs`, `src/core/clock.ts`).

The other way round, the run file removed is a stop: `stop` finds the worker by it, so a worker whose run file is gone,
alone or with its store, ends its harness and exits at its next write, and never writes the file again (open issue 32).

**Adding a harness is a value, not code** — a harness is its declaration plus its driver. Its declaration
(`HarnessDeclaration`, `src/harness/declaration.ts`) lists once what it can do, as `can`: the keys of a task's config it takes, the
sessions it keeps, the Engine verbs it answers; every check that used to name a harness reads it (`misplacedOf`, `takersOf`,
`verbHarnessOf`), and the layers above read it through `agent-runtime/vocabulary`. A spec's `can` is its declaration, and the seven
booleans it replaced (`claudeFlags`, `codexArgs`, `commandArgs`, `env`, `enabledSkills`, `mounts`, `callAdmission`) are
refused by name at `Engine.layer`. `HarnessSpec` is a command, an optional start event, its `can`, and
optionally the words it refuses, a reader of what it prints, and where it keeps its conversation. Given to
`Engine.layer`, it may say `privileged: true` to run its tasks on the host, outside the wall (`docs/backends.md`, *A privileged
harness*), and name a `pool` to share the engine's ceiling with another harness (*Queued and admitted*):

```ts
export const codex: HarnessSpec = {
  name: 'codex',
  can: CODEX_DECLARATION.can,
  command: (r) => ({ cmd: 'codex', args: ['exec', '--json', '-C', r.cwd, ..., r.brief] }),
  refuses: (task) => /* a sentence when the task asks for a sandbox or effort Codex lacks */,
  start: { event: { type: 'thread.started' }, id: 'thread_id' },
}
```

The start event is where the session's own id is read, by the worker, off whole lines of stdout: the first JSON object whose keys
hold `event`'s values, its `id` field a string of hex and dashes, 16 or more. A start printed with anything else there is refused
(`startRefused` on the run file): that session is unread while its process runs, and read as failed, with no id, once it has
ended, so its task settles and `ae forget` can let it go; the harness's others are read. An output its spec's `readOutput` refuses
— a `codex exec --json` line that does not decode — is read the same way, with why said as a warning on every look (`lookOf`).

Exit 0 is success, anything else is failure. That is all a generic harness has to say, and it is
enough. `decide` never learns that harnesses exist — adding all of this changed it by zero lines,
which is the test of whether the seam was in the right place.

### A process as a harness: `command`

A check — `npm test`, a build — is a process, not an agent, and runs on the same worker as one (`commandHarness`,
`src/harness/command/command.ts`). A task gives it four arguments of its `config`, the fields a Pod's container has:

| key | what it is |
|---|---|
| `command` | the program and its arguments, a list of strings, the program first, no shell between: `["sh", "-c", "npm test"]` |
| `env` | variables laid over the worker's own environment, names to strings: `{ "CI": "1" }`. Journalled with the task, so it carries no secret |
| `secretEnv` | variables whose values are secrets, by the secret's name: `{ "API_TOKEN": "api-token" }`. Only names are journalled; the engine's `secrets` (`(name, task) => value or undefined`) gives each value at every spawn and each time a held session is taken up, and it reaches the process alone, never a journal, the feed or a run file, and is masked in what the session says of it (*What a secret's value is masked in*). A name it gives no value for refuses the spawn, and ends a held session `failed` rather than resume it. A local server of `mcp` takes a `secretEnv` of its own, whose values reach that server's process alone, and a remote one a `secretHeaders`, each value a whole header of its connection, on a harness that declares `serverSecrets` (Claude Code) |
| `niceness` | 0 to 19: above 0 the process runs under `nice -n`, and in the idle IO class (`ionice -c3`) where the machine runs that — asked once a process, as the command would run it |
| `terminationMessagePath` | an absolute path the process may write its last words to, read once when it exits (below) |

Each is refused at `file()` when it is not what it says, and on any harness but one whose spec says `commandArgs: true`, which
would run its own session without it; the command harness refuses a task without `command`, one that carries an agent's
argument (`model`, `permissionMode`, …), a `closeoutSchema` and a `resumeFrom`. The brief is not read: the command is the work.

Its exit code is its verdict, on the attempt: 0 succeeded, anything else failed. A command a stop ended has none, whatever it
exited with. While it runs, its stdout and its stderr each go whole to a file of their own beside the run's log (a spec that says
`streams: true`; a long-lived command's in parts, below), cleared when the name is spawned again. Once it has ended, what it printed is
kept once: the log, which holds both, and `<run>.order`, the bytes each stream wrote there in turn, out of which each is read as it was
(`src/harness/detached/kept-once.ts`). They are read by `output`, never off the run directory:

```ts
const id = yield* engine.file({ brief: 'test', cwd, harness: 'command', config: { command: ['npm', 'test'], niceness: 10 } });
// … ticked to its end
yield* engine.output(id, 'stdout');        // all of it
yield* engine.output(id, 'stderr', 4096);  // its last 4096 bytes, starting on a whole character
```

`output` asks the task's latest attempt, observes nothing, and answers `undefined` before an attempt or for a run that kept
no streams. It refuses (`OutputRefused`, exit 2 in `refusalWords`) a stream that is neither, a `lastBytes` that is not a whole
number above 0, a task the board does not have, and a harness that keeps no whole streams, whose `logs` is what it has. On
the command line, `ae output <task> [stdout|stderr]`, which says on stderr when there is nothing kept to print.

A process kept running (`restartPolicy: 'Always'`) prints for as long as it lives, so the runtime keeps the latest part of its output, as
a kubelet does with a container's log. The worker writes each stream in parts (`src/harness/detached/kept-output.ts`): one is closed at the
first line end from 4 MiB on, or at 5 MiB where no line ends (`outputPartCut`, `OUTPUT_BOUNDS`), and the newest two are kept, so a stream
holds its last 4 to 10 MiB; the log's parts are 64 to 128 KiB. The first is `<run>.stdout`, and each later one ends with the position of
its first byte (`<run>.stdout.4194310`). The attempts before the task's last five have theirs removed as the next one is spawned
(`outputCleared`). The bounds are the runner's (`DetachedOptions.keep`), as a log's size is a kubelet's setting and no field of a Pod, and
apply to a spec with `streams` and no `readOutput`, whose sessions' output nothing reads whole. `output` then answers what is still kept,
and cannot say that it is no more than that. The page can, and is how such a stream is read:

```ts
const last = yield* engine.outputPage(id, 'stdout', { lines: 200, bytes: 262144 });            // its last lines
yield* engine.outputPage(id, 'stdout', { lines: 200, bytes: 262144, before: last?.from });     // the 200 before them
yield* engine.outputPage(id, 'stdout', { lines: 200, bytes: 262144, from: last?.to });         // what it printed since
yield* engine.outputPage(id, 'stdout', { lines: 200, bytes: 262144, attempt: 1 });             // the last lines of its first start
```

`outputPage` reads one window of at most `bytes` bytes, whatever the file holds, and answers `{ text, from, to, size }`: whole lines, the
bytes they are at and how many bytes the stream had printed. A byte keeps its place whatever is removed before it: a place whose bytes are
gone is read as the first byte kept, and a page there carries `gone: true`, as the empty page of an attempt no longer kept does. Pages read from `to`, or back from `from`, join into the stream byte for byte: a
line longer than the window is given a part at a time, never cut inside a character, and a last line still being written as far as it is.
It names an earlier attempt by its number, and the latest by none. It answers `undefined` where `output` does, and refuses what `output`
does (`OutputRefused`), and besides an attempt the task has not, `from` with `before`, a place that is no whole number from 0, and
a `lines` or a `bytes` that is none from 1.

`inUse` says what the session of a task's attempt in flight holds of the machine now: `memoryBytes`, its memory in use with the file
cache left out, `cpuSeconds`, the CPU time it has used, and when it was read (`at`). It is read off the kernel's files of the session's
own scope (`memory.current`, `memory.stat`, `cpu.stat`) as it is asked, under a limit or not, and written nowhere. A session that runs in
no scope of its own (a host with no systemd user manager on cgroup v2), one that has ended and a remote agent's answer `undefined`:
nothing is estimated.

A task's `terminationMessagePath` is Kubernetes' name for it, read as the kubelet reads a container's: once, when the process
exits (`src/harness/detached/termination-message.ts`), its first 4096 bytes (`TERMINATION_MESSAGE_BYTES`,
`src/harness/command/vocabulary.ts`, on both doors) kept on the attempt as `terminationMessage`, beside `exitCode`, and nothing where the file is missing or no regular file. A
longer file is cut there with nothing said, as a Pod's status says nothing: a caller that reads the message whole tells a cut one
by its size reaching the cap. Its stdout never answers for
it: what a caller reads off the attempt is only what the process wrote to that file. `decide` never reads it.

A session that ended before it had one — its harness, or the wall's own program, failed before its start event — says why on the
attempt's `error`: the last line its process wrote on stderr, which the worker keeps on the run file (`startError`), or the spawn's own
error. It ends `failed`, reason `harness`, with its exit code; a spawn refused before any process keeps `unstartable`, its words in the same
field. A command has no start event, so its stderr is its own output and only a command that could not be spawned has one.

### Beneath the harnesses: an A2A seam

Each harness is an [A2A](https://a2a-protocol.org) agent of its own, and the engine reaches it through the
`@a2a-js/sdk` client, in this process, with no HTTP between them. A session is an A2A Task named for it, `ae/<task>/<n>`,
whose `contextId` is the harness's own id for the conversation — the `nativeId` that `--resume` takes — or empty until
something has seen it; a spawn is a user Message marked with the runtime's extension (`urn:agent-runtime:session:v1`), the
brief its one text part, the session it continues (`resumeFrom`) its `contextId`, and the rest of the request — `config`
whole and unopened — its metadata; `observe` is a listing, `stop` a cancel, and `say` a plain follow-up message on the
session's Task, in no context or the session's own. What A2A
has no call for is the extension's methods: `findSession`, `sessionLogs`, `releaseSession`, `sessionTranscript` and `observeSessions` (an
`observe` told the sessions the journal expects, below), `harnessQuota` and `harnessModels`, the ones that are no session's (`quota`, below, and `models`). The harness's card lists
the ones its driver answers, and whether its sessions take words, and a verb the card leaves off is offered to nobody.
What a harness says comes back in
the same words: a spawn it refused is `REJECTED` and ends the attempt `unstartable`, one that may have started is
`SUBMITTED` and waits out the grace window, as before.

The agent (`src/a2a/handler.ts`) holds nothing. Every answer is read afresh off the harness and the journal, so a runtime
restarted mid-session answers for a session it never started, before its first tick, and an attempt the harness has let
go is answered from the journal (`test/restart.test.ts`). It is not the SDK's `DefaultRequestHandler`, whose task store
would be a second record beside the journal. Streaming, push notifications and an extended card are refused in the SDK's
own errors, never taken and ignored.

What a Task says (stage 2 part 5). **Its context is the conversation**, so a listing filtered by `contextId` is every
attempt that continued one: a Claude Code job keeps its id on a resume (M12), so a step's tries and a held task's turns
share one. A job's context is empty until its first line names the session. **What the workload closed with is the Task's one Artifact**, `closeout`:
a `data` part, or `text/plain` for prose (Codex's), and the time it was given in its metadata when the harness said. A
listing carries it only when it asks (`includeArtifacts`, A2A's default being no); `getTask` always does; the sighting
`observe` reads is unchanged. **An ended session whose task is held open is `INPUT_REQUIRED` on `getTask`**, whether its
harness still lists it `done` — a job is never let go — or not at all: the journal is read for that, once per read of a
session listed `done`. A listing keeps the harness's `COMPLETED` of the same session, since `observe` reads the harness's
word; the two differ on purpose. `answer` and `close` stay the engine's verbs, journalled; the agent reads the journal and
never writes it. Not done: no collected files as Artifacts (they are the orchestrator's, for its own Task, stage 6); and a
Task is still one attempt, not one runtime task.

**Streaming is done** (`SubscribeToTask`, `a2a/follow.ts`). A harness whose runner follows a session (`follow`) says
`capabilities.streaming: true` on its card and answers a subscription with the Task, then each moment as a status or an artifact
update, until the session settles; one whose runner does not says `false`, and a subscription is refused in the SDK's own error.
Nothing above the runtime reads a session again on a timer: the api relays what the runtime streams, and a step whose session is
not streamed is sent what it has said and told so. What each harness gives:

| harness | streams | what a follower is handed |
|---|---|---|
| `claude`, a job | yes | its state, the text of each message in pieces as it is written (`--include-partial-messages`, `claudePartials`), and each whole event of its transcript once (`followOf`, `test/follow.test.ts`) |
| `codex` | yes | its state, and each event of its rollout once and in order as Codex writes it, its stdout decoded as it comes; no pieces of text: `exec --json` prints each message whole (`followOf`, `codexPartials`, `test/codex-follow.test.ts`) |
| `command` | no | nothing: a process keeps no conversation; its output is `logs` and `output` |
| a remote A2A agent | yes | its Task's own stream where its card says it streams; else, and after five drops in a row, its Task read whole every second at the runtime's edge, each event once (`a2a/remote-follow.ts`, `test/remote-follow.test.ts`) |

**Codex as an A2A agent** (stage 3). The detached `codex exec` driver answers in the same shape, through the real worker
and the SDK's client, with a fake `codex` (`test/codex-agent.test.ts`) and once live (M13, open issue 31):

| A2A | Codex | Proven by |
|---|---|---|
| `contextId` | the thread id from `thread.started`; empty until that line is printed | a Task found by `listTasks({ contextId })` |
| a held task's turns | `codex exec … resume <thread> <words>`, the same thread id and the same rollout file | M13, codex-cli 0.154.0 |
| the `closeout` Artifact | the `-o` file: a `data` part under a schema, `text/plain` without one parsed | a listing without `includeArtifacts` carries none |
| `cancelTask` | SIGTERM to the worker, which ends the harness's process group, then `CANCELED` | the harness and its grandchild end; a done session is refused |
| `INPUT_REQUIRED` | only an ended attempt of a held task, between turns | the answered turn is `WORKING`, then waits again |

What `codex exec` cannot do, said rather than faked: **it takes no words while it runs** — the card says `say: false`, and a
follow-up is refused in A2A's own terms, naming a spawn in the session's context, once it has ended, as the way on, while `wf` and the board keep
the harness's own words (`noChannel`); **it never asks mid-run** — the worker has no `blocked` to write, so a running Codex
Task is never `INPUT_REQUIRED`, only a held one between turns; **it keeps no spend cap**, so a budget is refused at `file`
and at `answer`; and **its context is empty until its first line** is printed. As for every detached run, a cancel that
lands before the worker has published its pid is left on disk, and the worker starts no harness (open issue 30, fixed). A Claude Code job shares the worker.

One verb still reaches the driver directly: `refuses`, which judges a task before any session exists and so is no call to
one. A transcript is read by the session's name through `sessionTranscript`, and the agent finds the session's id as the
engine's own verbs did — the journal's, then `find` for an attempt in flight, then a listing. The same method takes a session's id
instead, which is how `Runner.transcript` reaches it under `a2aRunner`. It is not A2A's `SubscribeToTask`: a
transcript is a history read from a cursor, of a session that has often ended, and A2A refuses a subscription to a Task in
a terminal state, and opens every one with the Task, which here is a listing. The call answers once and holds nothing, so no
subscription outlives it. A test refuses any other driver call made with no A2A call in
flight (`test/driver-calls.test.ts`). A runner an Effect program provides with `Runner.layer` is direct too;
`a2aRunner(ops)` gives it the seam (open issue 27). Only `src/a2a/` imports the SDK, and neither entry exports a name of
its (`test/a2a-boundary.test.ts`).

## A remote A2A agent as a harness

A harness can be an A2A agent another party runs, reached over HTTP by its address (stage 6, part 1). It is configured
where the other harnesses are, by name, and a task picks it by that name, as it picks `codex`:

```ts
const layer = Engine.layer({
  root,
  harnesses: { reviewer: { url: 'https://agents.example/reviewer' } },
  credentials: (scheme, agentUrl, harness) => (scheme === 'token' ? process.env.REVIEWER_TOKEN : undefined),
  missingCredential: (scheme) => `set REVIEWER_TOKEN for \`${scheme}\``, // optional: the end of the refusal's words
});
await Effect.runPromise(
  Engine.use((e) => e.file({ harness: 'reviewer', brief: 'Review this diff …', cwd: '/repo', closeoutSchema })).pipe(Effect.provide(layer)),
);
```

The configuration is `{ url }` — the agent's base URL, whose card is read at `.well-known/agent-card.json` beneath its path
(`https://agents.example/reviewer/.well-known/agent-card.json` above), or the URL itself when it names a `.json` file — or `{ card }`, the card as the JSON the agent would serve. Nothing else:
`Engine.layer` refuses, with exit 2, another key, both or neither, an address that is not `http:` or `https:`, one that
carries a user name or password, and a card that does not decode (below). A task on a remote agent
carries no `config`: the agent runs as its operator configured it, and `file` refuses every harness argument, naming it.
Nothing of the task but its brief, the session it continues (`resumeFrom`, as the message's `contextId`) and its closeout
schema (in the message's metadata, under the runtime's extension) is sent; `cwd` stays here.

**What the verbs are.** A spawn is one SendMessage, asked to return at once; `observe` is one GetTask per open session;
`stop` is a CancelTask; `logs` is a GetTask of the Task's last `LOG_MESSAGES` (20) messages, read as its messages, its
artifacts and its state last, each part quoted to `LOG_PART_CHARS` (2,000) characters and the whole kept to its last
`LOGS_CHARS` (8,000) under a first line that says it was cut, whenever anything was (`logsOfTask`, `src/a2a/map.ts`): an agent
that answers with 100,000 characters puts their end on `logs`, and the session's transcript holds the whole. The session is the agent's Task, named by its id, and its
context is the attempt's `nativeId`, so `answer` on a task held open is a new Task in the same context, as A2A continues
a conversation. A Task's state is the session's, under its own name (`submitted`, `input-required`, …): `INPUT_REQUIRED`
and `AUTH_REQUIRED` are the view's `needs-human`, `waitingFor` `input` or `authentication`, and a state no version of A2A
this runtime knows is `working`, which a deadline bounds. A registry entry written before 2026-09-25 says how its Task was
last seen in the runtime's former words, and is read in A2A's names, in `remote/` and in `remote/done/` alike. The closing statement is the data part of the last artifact that has one, read only once the Task has
completed; a completed Task with none ends `closedOut: false`, which the orchestrator judges, and a remote agent
is free to ignore the schema it was sent. An agent that answers the message with a Message and makes no Task has given
the whole session in its reply: it ends at once, its data part the statement, and its logs are its words. `say` reaches a
Task that asks for input, as a follow-up on it, and is refused while the Task is at work, since A2A gives a running Task
no words. What the in-process seam's extension answers — `findSession`, `sessionLogs`, `releaseSession`,
`sessionTranscript`, `harnessQuota` — is never asked of another party: `find` and `release` are the registry's, and there is no
`transcript` and no `quota`.

**The registry, and what a restart does.** The driver keeps one file per session, `<root>/remote/<session name>.json`,
written whole and renamed. The intent — the name, the harness it went through, the message's id and when, and the process
sending it with the time it gives up (`sending: { pid, until, mono }`) — is on disk before the message is sent, and the Task's
id and context are written as the answer comes back. So a spawn asked again for a name that has an entry never sends a
second message: an entry with a Task adopts it, and the next pass reads it by GetTask; an entry still being sent by a
process that lives is left to it; any other is a send whose answer never came back, so whether a Task exists is not
known, and the spawn fails in words that are no refusal, which the grace window reads `lost` with nothing sent again. A crash between the agent's answer and that write leaves a Task nothing owns (open issue 34). A Task that has ended
is written into its entry and read from there, with no call, and a session let go of moves to `remote/done/`, so a pass
asks nothing about a settled task. A GetTask that fails reads the session as it was last seen: an agent unreachable for a
moment is not a session gone, and a deadline bounds one gone for good. The entry names the harness, never the address.

**A request is bounded.** A pass waits on every harness's observe, so an agent that holds a request would hold the whole
runtime: each request, the card's included, is given up after `REQUEST_MS` (10 s). A GetTask given up reads the session as
last seen; a card not read refuses the spawn.

**The send leaves the pass** (stage 6 part 2). A spawn runs inside the pass, task by task, so a send it awaited held every
other task as long. The card and the auth are still read in the pass, so what can refuse before anything is sent still
does; then the spawn waits `SPAWN_WAIT_MS` (1 s) for the answer. An agent that answers by then is recorded before the spawn
returns, and its refusal — a 401, a redirect, a content type it does not take — is still `unstartable`. One that has not is
left to answer within `SEND_MS` (15 minutes), in this process: until it does, every process reads its entry as a Task
`submitted` (the view's `working`) while the sending process lives, and the answer is written as before — its
Task, or its reply ended. A refusal that comes after the spawn returned ends the session `rejected`, a `harness` end, its
words on `logs`; a send that fails on the way, is not answered within `SEND_MS`, or whose process died is in doubt, never
sent twice, and `lost` past the grace window. The `SEND_MS` lease is measured on the monotonic clock from the send's own
stamp (`mono`, `{ boot, ms }`) within its boot, and on the wall clock from `sentAt` for an entry with none or across a reboot
(`sendHeld`, `a2a/sending.ts`), so a wall clock stepped forward does not put a live send in doubt; `until` stays on the wall clock. A `stop` of a session still being sent cuts the send in the process that makes
it, and the task settles `stopped`; a Task the agent makes of a send let go of is cancelled when its answer comes. A
one-shot process that exits at once after its pass (`process.exit`) cuts its sends with it: in doubt, never sent twice. What
is left of open issue 34 is the crash: a process that dies while a send is under way leaves a Task nobody owns.

**Which binding.** The card's interfaces are read in its order, and the first one this runtime speaks is used for every
call: JSON-RPC (`JSONRPC`) or REST (`HTTP+JSON`), at A2A 1.0. A card that offers only gRPC, or only a version before 1.0,
ends the attempt `unstartable`, in words that name what is spoken; so does a card that cannot be read, since nothing was
sent. A card served as A2A's JSON and one served as the SDK's own objects stringified are both read, security schemes
included (`cardOfJson` in `a2a/card.ts`).

**The card is decoded where it enters**, served or configured, by one schema (`CardSchema`), before the SDK's parser, which
coerces anything. What the runtime reads is held, in A2A's camelCase JSON: at least one interface, each with a string `url`
and `protocolBinding` (and a string `protocolVersion` or `tenant` if given); the security schemes, each of the five kinds
A2A 1.0 defines with the fields the runtime sends (`scheme` for HTTP, `location` and `name` for an API key); and the
requirements, each naming schemes with their string scopes. Every other key is kept and not checked, so a card with no
`name` or `skills` is still taken. A field the runtime reads spelled in snake_case (`supported_interfaces`,
`protocol_binding`, `http_auth_security_scheme`, …) is refused, naming the camelCase key to write. A scheme of a kind
A2A 1.0 does not define is kept and never sent: a requirement that names it is unmet, and the spawn is refused only when
no requirement is met. A card that does not decode is refused in words that name its first wrong field by its path
(`supportedInterfaces.0.url`) and what is there instead: served, the spawn ends `unstartable` with nothing sent, the card
named by its origin and path; configured, `Engine.layer` refuses it with exit 2, and the orchestrator leaves the entry of
`a2a-agents.json` out.

For an agent given by its URL, only an interface on that URL's origin is used: a card that names
its interfaces elsewhere ends the attempt `unstartable` with nothing sent, since the secret goes where the requests go.
Give such an agent by its card, whose interfaces are the caller's own word.

**Auth, and where a secret lives.** As the card declares it: of its security requirements, the first whose every scheme
the caller's secrets meet, each asked of `credentials` by the scheme's name on the card, the agent's address and the harness's name, on every
request, and sent as a header — HTTP `Bearer`, HTTP `Basic` (the secret as `user:password`), an OAuth 2 or OpenID Connect
token as a bearer (the runtime runs no flow), and an API key in a header. An API key in a query or a cookie, mutual TLS,
another HTTP scheme, or a secret `credentials` does not give refuses the spawn before any request, the attempt ending
`unstartable` in words that name the scheme and the fix; a 401 or 403 from the agent does the same, and so does a
redirect, which is never followed: a key in a header of its own would go with it to any origin. A secret is held by
the caller's function alone: it is on no filing, journal, registry entry or feed line, which a test reads byte for byte.

**Following a remote session.** An agent whose card says `capabilities.streaming: true` is followed through its Task's own
stream (`SubscribeToTask`): `follow` relays each answer as the moments a Claude Code job's follow gives — the state, each message once,
an artifact's chunks as they come and the artifact whole at its last — and `transcriptOf` reads the Task (GetTask) from a cursor,
each event under the id the follow gave it. A card that does not say it streams is followed all the same, here at the runtime's
edge: its Task is read whole every second (`READ_EVERY_MS`), each event given once, until it settles or is gone; six reads in a row
that fail refuse the follow, saying its session cannot be followed live. A subscription that drops before the turn is over is read
whole, which gives what the drop missed, and subscribed to again; after five drops in a row that give nothing new the Task is read
every second instead, to its end; one silent for 60 s is read whole and subscribed to again without counting; a Task the agent no
longer has ends the follow. The subscription's headers are bounded as any request is; its body is not. A session followed while its
message is still being sent is `submitted` until the agent answers: then its reply, under the transcript's id, and its state; a
refusal, as `rejected`; or its Task, followed; a send that falls into doubt leaves no Task to follow, and refuses the follow
(`a2a/remote-follow.ts`, `test/remote-follow.test.ts`).

**What a pass costs.** One GetTask per open remote session, in parallel, and none for a settled one: the pass's meter
reads one observe of the harness per pass, `listed` the open sessions (`test/remote-agent.test.ts` prints what it
measured).

**A workflow step on a remote agent** is agent-orchestrator's (part 2): its README's *A remote A2A agent as a step*.

**Not done yet.** The gRPC binding (part 3). Later: the runtime's own adapters mounted over HTTP.

## What a task may say, and what is refused

A brief is markdown: `key: value` frontmatter, one line per key, and the body is the prompt. `#`
after a space starts a comment. The keys are a closed list:

| key | what |
|---|---|
| `cwd` | the directory the session works in; default, where you run `ae` |
| `harness` | `claude` (default), `codex`, `command` |
| `model` | the harness's model name |
| `permissionMode` | the harness's own words — see below; default `auto` for Claude Code, `workspace-write` for Codex |
| `deadlineSeconds` | the time the machine was up since the attempt started — the turn's first, when held open, or its last release from a pause (*A job's drain*) — above 0, on the monotonic clock within a boot and the wall clock across a reboot; absent, no deadline |
| `resumeFrom` | a session id to continue, instead of starting cold |
| `pictures` | `config` only, never a brief's line: the pictures a session is shown in its first message, each `{ path, mediaType }` (PNG, JPEG, GIF or WebP), 100 at most — `claude`, a local session; none on a resumed one, which saw them; a picture that does not read refuses the attempt before it starts |
| `worktree` | `true`, `false`, or a name — the harness cuts it |
| `closeoutSchema` | a JSON Schema file — the workload ends by answering in that shape |
| `tools` | `Read, Grep, Glob` — the only tools the session has; see below |
| `effort` | how hard the harness thinks, in its own words — see below |
| `budgetUsd` | the most one attempt may spend, in dollars, digits only — a job on `claude`; see below |
| `contextTokens` | the session's context window, in tokens, digits only — `claude`, 100000 to 1000000; see below |
| `holdOpen` | `true` or `false` — `true` has the task wait for `ae answer` or `ae close` when an attempt ends, rather than settle; see below |
| `queued` | `true` or `false` — `true` has the task wait for `ae admit <id>` before it starts: the one way to hold a task back under `ae`, which runs its engine with no ceiling; see *Queued and admitted* |
| `restartPolicy` | `Always` — the session stays open between turns, idle, until `ae stop`, attached in the process that holds the sessions; see *A long-lived session* |
| `trustFrom` | `codex` only: an absolute directory you trust in `~/.codex/config.toml`, whose trust extends to the `cwd` — name it to work in a worktree of a repository you trust; see *Letting a sandboxed Codex step commit* |

A brief writes each key on a line of its own, and `ae file` files the harness's (`ae start`, its former name, still files, after
a line on stderr naming `ae file`) — `model`, `permissionMode`, `worktree`,
`tools`, `effort`, `budgetUsd`, `contextTokens` — under the task's `config`, and Codex's own `trustFrom`
under `config.codex`, where `file()` takes them.

**Refused, with exit code 2 and a sentence naming the fix, before anything is filed.** `ae file`
refuses a key not in that list (`afer: implement` is `` `afer` is not a key a brief has ``, with
the list), a key given twice, a line that is not `key: value`, an empty value, a count or a number
of seconds that is not one (`deadlineSeconds: 5m` used to become `NaN`, be journalled as `null`,
and stop its task on the first pass), a `budgetUsd` that is not dollars in digits (`$5` is refused), a `contextTokens` that is not tokens in digits (`200k` is refused, and written back as `200000`), a `holdOpen` that is not `true` or `false`, a `background` at any value (taken away: `TAKEN_ARGS`), a `restartPolicy` that is not `Always`, `maxAttempts` or `resume` at any value (retired: one attempt per start, above), a `cwd` or schema file that
is not there, and a brief with no prompt.

**`file()` refuses the same values at the API**, so the CLI is not the only door that checks — the harness's under
`config`, where a key that is no harness argument is refused by name, and one filed beside `config` instead of in it is
refused saying where it goes:
a harness the engine does not have (it used to run on the fallback, silently), counts and seconds
it cannot use, a retired `maxAttempts` or `resume`, an empty brief, cwd, model, resumeFrom or effort, a `cwd` that is
not absolute (the process that ticks a task need not be the one that filed it, and a detached worker
once resolved a relative one twice; `ae file` resolves it for you), a `tools` that
is not a list of names, a `disallowedTools` that is not a list of permission rules, an `mcp` that is not a map of servers (below), a `projectMcp`, a `projectMcpFrom` or a `checkoutMcp` at any value (taken away: give the servers in `mcp`), an `enabledSkills` that is neither `'default'` nor a list of skill names, or a list on a harness that cannot close a session's skills (below), a `budgetUsd` that is not dollars above 0 or that its harness would not keep (below), a `contextTokens` that is not a whole number of tokens its harness takes, or any on a harness with no window to set (below), a `remoteControl` that is not true or false or that its harness has no flag for (below), a `background` at any value (taken away: drop it, and file a long-lived session `restartPolicy: 'Always'`), a `claude` that is not Claude Code's flags, names one the runtime gives itself, or is on a harness that is not Claude Code (below), a `priority` that is not a whole number from -2147483648 to 2147483647 (below), and a word the
task's harness does not have. Those words belong to the
harness, so each harness says them — `refuses` on a `HarnessSpec`, the lists beside `claudeCodeOps` —
and `domain.ts` never learns them:

| harness | `permissionMode` | `effort` |
|---|---|---|
| `claude` | `acceptEdits`, `auto`, `bypassPermissions`, `default`, `dontAsk`, `manual`, `plan` | `low`, `medium`, `high`, `xhigh`, `max` |
| `codex` | `read-only`, `workspace-write`, `danger-full-access` (and `bypassPermissions`, meaning the last) | `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max` |

Claude Code's permission modes are what 2.1.270 accepts when it parses its arguments (`default` is
taken though its help no longer lists it). Its efforts are refused here because the CLI does not
refuse one: an unknown `--effort` gets a warning and the default. Codex's efforts are the ones its
API named when refusing a bad one, for the default model; Codex itself checks none, and a bad one
fails the session. A harness brought as a `RunnerOps` is asked only its own `refuses`, if it has one.

**A job waits on nobody, and says what it was denied.** Measured on 2.1.280 (`test/live.test.ts`, M1, when jobs ran as `claude -p`): a job in
`auto`, `dontAsk`, `default` and `acceptEdits`, with and without `--permission-prompts none`, told to write outside its
folder, fetch a page and run a command it was not allowed, ended on its own in every one — a call that would have asked
was denied and the session carried on. Each denial is a `permission_denied` line as it happens and an entry of
`permission_denials` on the result, so a job killed before its result still says what it was denied. The job is given
`--permission-prompts none` all the same, so a later default cannot make it wait. The attempt carries them as `denials`
(`{ tool, what, command? }`: a file tool's path, a command's first word, a skill's name; `command` is a Bash call's text with assignment values, secret-named flags, URL credentials and auth headers removed, cut at 300 characters, while the capture still holds a denied call's input whole; and `unchecked`, why nobody judged the call, where auto mode's safety check did not: `NoCheckInSession`, `NoVerdict`, `NobodyToAsk`, or `Unknown` for a word of a newer SDK, read off the result alone), `ae show` prints them as
`denied: Write(/elsewhere/x.txt), Bash(curl), WebFetch`, those nobody judged apart as `not checked: Bash(npm)`,
and `decide` never reads them. A job's denials are journalled while its attempt runs: each a `denied` entry, written once
off the sighting of the working job, before its end (M14, 2.1.289: the line reached the capture about 4 s in, the result about
50 s in); `ae feed` prints it and `ae show` names a running attempt's denials so far. The end's list stands in their place.
`denials: []` says the harness measured and denied nothing — a Claude Code stream with its `init` line or its result — and no
`denials` says it could not; an end an older runtime wrote with `skills` and no `denials` is read as `[]`, since the stream that
says skills is the one denials are read from (`upgrade`).
Codex and a remote agent report none while they work, so their attempts learn them at the
end or never. `auto` on haiku ran as `default` — its `init` line said so — while sonnet kept `auto`. The attempt also carries `skills`: each skill its session loaded,
one per call — a subagent's included — by its name without its plugin's (`write-a-spec`, not `nemia-seldon:write-a-spec`), a
denied load left out. `[]` is a session that loaded none; the key is absent where the harness cannot say: Codex,
and a job that ended before it was read. It carries `files` too: each file its
session read or wrote through its file tools (`Read`, `Edit`, `Write`, `MultiEdit`, `NotebookEdit`), a subagent's included, once,
relative to the folder its `init` line names, a file outside that folder by its absolute path (so a session started in one folder
that works in another, a mounted workspace, still says what it touched there), a denied call left out. `[]` is a session that
touched none; absent where `skills` is, and where the `init` line names no folder.

**An attempt says what it runs on.** Each attempt carries `image`, the code its session's process runs — the real folder of the runtime
package that spawned a job or holds a long-lived session, a Pod's container image — and `harnessVersion`, the version its harness says
it runs: Claude Code's `claude_code_version`, off the last `init` line, since the SDK prints one per turn and a resumed process its own.
Both are journalled while the attempt runs, an `image` entry written off its sighting whenever either differs from the record
(`imageFacts`), so a long-lived session a new holder takes up on other code is recorded again, and a job first seen already over still
is, before its end. A spawn writes its `image` on the job's run file, and each holder on the session's as it writes itself its owner.
Carried, never judged: which release that code is, is the layer above's to say. Absent from an attempt an older runtime recorded,
and `harnessVersion` from a harness that says none (Codex). It carries `ranIn` too, the permission mode or sandbox the session ran
in: Claude Code's last `init` line's `permissionMode`, which can change from one turn to the next, or the sandbox Codex's spawn gave
it (`-s`, its `command`'s `ranIn`, written on the run file), since Codex's output says none. Written in flight on the same `image`
entry and on the end, beside `ranOn`; absent where nothing said one, and never read by `decide`.

The lists are exported, from `agent-runtime` and from the pure door `agent-runtime/vocabulary` (no Effect, no I/O):
`CLAUDE_PERMISSION_MODES`, `CLAUDE_EFFORTS` and `CLAUDE_CONTEXT_TOKENS`, `CODEX_SANDBOXES` and `CODEX_EFFORTS`, with
the models it lists asked of the harness (`models`, `ListedModel`: canonical id, aliases, `keepsAuto`, `efforts`). agent-orchestrator keeps no copy: `wf start` asks `configRefusal` of every
step before a run is written, and its form offers these lists.

What a fence word reaches is answered beside them: `fenceReach(harness)` gives, for Claude Code (`claude`) and Codex, whether a mode or a sandbox fences the session (`by`), how wide each word is (`rank`: plan 0;
dontAsk, default and manual 1; acceptEdits 2; auto 3; bypassPermissions 4 — read-only 0, workspace-write 1, danger-full-access 2),
the word a task naming none runs in (`given`: `auto`, `workspace-write`), the lowest rank that writes unasked (`writes`), the mode
a session held to its directory runs in (`held`: `dontAsk`), the modes a session nobody attends runs in without stopping to ask a
person (`unasking`: `dontAsk`, `bypassPermissions`; none on Codex), and the word of the mode a model's `supportsAutoMode` speaks of (`autoMode`: `auto`; none on Codex). It is `undefined` for any other harness. The runtime refuses none of these itself: `{ model: 'claude-haiku-4-5' }`
is filed in `auto` and runs in `default` (measured on Claude Code 2.1.316 and again on 2.1.322, 2.1.323 and 2.1.325, where the `haiku` alias, now `claude-haiku-5-5`, keeps `auto`). `unruledIn(harness, path)` gives the first character of `path`
that a permission rule of the harness cannot carry, the set its mounts are refused by (`CLAUDE_UNRULED`), and `undefined` for a path
every rule carries or a harness whose fence takes no rule naming a path, so a caller that builds a rule from a path refuses it in its
own words first.

**A spawn that fails** is answered by what the harness can vouch for. When nothing can have
started, and waiting would not change that — the OS would not create the process for a reason that stays (no binary,
no working folder, a file the runner cannot write), a detached worker was never launched, or a brought `RunnerOps` fails
with `refused: true` — the attempt ends `failed`, reason `unstartable`, in the harness's words, and the task settles
`failed` with them: `N attempt(s), none succeeded: the last could not start: <words>; fix what it names and file the
task again`. A long-lived task settles so too, and is not restarted. The OS refusing a process for a short-lived reason
(`TRANSIENT_ERRNOS`: `EAGAIN`, `EMFILE`, `ENFILE`, `ENOMEM`, `refusedOsError`) is no refusal: the runner leaves it
to the grace window, as below, so its attempt ends `lost` and a long-lived task is restarted. Any other failure may
have left a session behind (a launcher can create one and lose its acknowledgement), so the call is
recorded as spawned, with its error, and the grace window decides: the session is adopted if it
appears, the attempt `lost` if it never does. The grace window runs from the spawn on the monotonic clock within a boot,
as the deadline does: a stepped wall clock ends neither early. Either way the tick goes on; it used to reject, and
every task behind the failed one stalled on every pass.

## Narrowing a session: `tools`, `effort` and `mcp`

All four are fields on the task, carried on the `filed` event and `State` and read only by a runner.
`decide` never reads any of them, and a test reads `decide` to keep it so.

| harness | `tools: Read, Grep, Glob` | `effort: high` |
|---|---|---|
| `claude` | `--tools Read,Grep,Glob` | `--effort high` |
| `codex` | `-s read-only` when the list has none of Bash, Write or Edit; otherwise not narrowed | `-c model_reasoning_effort="high"` |

**`--tools`, not `--allowedTools`.** A tool that is not in the session's set does not exist for it;
an unapproved one is still there to try. The flag is variadic, so it is emitted just before
`--permission-mode`, which always follows and ends the list — directly before the prompt it would
take the prompt as a tool name, the same trap as a bare `--worktree`. An empty list is no tools.

**Verified live, not only by `--help`:** `test/live.test.ts` (`AE_LIVE=1`) filed two real sessions (then `--bg`)
told to write a file, one with `tools: Read, Grep, Glob` and one without. On Claude Code
2.1.270 the fenced one wrote nothing and still gave its closeout — `--tools` does not take away
the tool a closing statement is made with — and the control wrote the file.

**Codex has no tool list**, only one shell and three sandboxes, so the list can only take writing
away: a list with none of Bash, Write or Edit runs `read-only` whatever sandbox the task named,
and a list with any of them leaves the sandbox as the task named it.

**`disallowedTools` is the other half of the fence.** `tools` says which tools a session has;
`disallowedTools` says what it may not use of them, in Claude Code's permission rules, one per entry:
`SendMessage`, `Bash(npm run build)`. Claude Code is given the list as `--disallowedTools`, right after
`--tools` and ended by the same flag, and a deny beats every allow: the checkout's
`.claude/settings.json`, `--allowedTools`, the permission mode. So a step in `dontAsk` can be kept from
a command the settings allow for another step's sake. `file()` refuses an entry that is not one rule:
a space or a comma outside the parentheses is two rules to the harness. An empty list denies nothing
and passes no flag. Codex refuses a list that denies anything: it has no tool to take away, and the list
would be dropped without a word.

**Measured on `claude --bg` (no longer run) in `dontAsk`, beside a control** (`test/live.test.ts`, `AE_LIVE=1`, Claude Code
2.1.270): two sessions with `tools: Bash`, each in a checkout whose `.claude/settings.json` allows
`npm run build` and `npm run e2e`, told to run both. The control ran both. The one filed with
`disallowedTools` naming the two ran neither, refused by the deny's own message ("Permission to use Bash
with command npm run build has been denied"), and still gave its closeout. So the engine's one argument
reads as two rules, and the deny beat the settings' allow. **Run it from a checkout Claude Code trusts:**
the test makes its checkouts inside this package, because in a temporary directory a `--bg` session was
not given the directory's settings, and the control was refused too (the directory is untrusted, the
likely reason). By hand on `claude -p`, `--disallowedTools "SendMessage,CronCreate,CronDelete,RemoteTrigger"`
took those four from a session's tools, 30 to 26; no test holds that.

### MCP servers: `mcp`, and no other

A Claude Code session spawned with no MCP flags loads every server the operator has: user scope
(`~/.claude.json`) and their claude.ai connectors — mail, calendar, drive — beside the checkout's
`.mcp.json` (measured on 2.1.270, from the `init` event of `claude -p`). An unattended step could
reach whatever the person who started the engine can. So every `claude` spawn
is `--strict-mcp-config`, which loads only the servers the session is given (on the SDK's `Options.mcpServers`, sent on the `initialize` request, never as
`--mcp-config`) — and `--no-chrome`, below. The runner gives:

| the task | servers given | the session has |
|---|---|---|
| no `mcp` | nothing | no MCP server at all |
| `mcp: { … }` | those | the task's |

— and in neither row the operator's or the checkout's: **the runtime reads no `.mcp.json`**, of a session's `cwd` or of any other
folder, whoever filed the task, and strict keeps Claude Code from loading the `cwd`'s by itself, which the `project` setting source
would. `mcp` maps a name (letters, digits, `-`, `_`) to a server in a
`.mcp.json` entry's shape: `{ "command": "npx", "args": [...], "env": {...} }`, or
`{ "type": "http", "url": "https://...", "headers": {...} }` (`"sse"` too). `file()` refuses any other
shape, with the fix in the sentence: a key an entry does not take, an argument or a value that is not
a string, and a `url` with no `type`, from which Claude Code loads nothing and says nothing. A harness
that reads a config file is given one outside the workspace, owner-only, and rewritten or cleared on every spawn; the map
itself is journalled as filed, like every field on the task, so a secret in it is on disk there too.

**A Claude Code session names no file.** Its servers, a job's and an attached session's alike, are the map itself, on the
Agent SDK's `Options.mcpServers` with `Options.strictMcpConfig` (`attachedOptions`), and the SDK sends it to the Claude Code child on the `initialize` request over stdin (`mcpServersDelivery`,
whose default is `'initialize'` from SDK 0.3.333; `'argv'` is deprecated and not set here). So a server's `env` or `headers` value is
on no command line, and the runtime writes no MCP file at all — it clears a stale one at each spawn, for a session an older
runtime started. The 0600 line of the other paths holds here as well, by another way. A `${NAME:-default}` in a server's arguments is expanded
all the same (measured on Claude Code 2.1.306 on the old argv delivery, and held on the new one by `test/live.test.ts`), so a server given
`--output-dir ${WF_STEP_FILES:-/tmp/playwright-mcp}` writes outside the workspace here.

`mcpServerOf` (`src/harness/mcp.ts`) writes a server's bytes in one key order, a remote one's (`type`, `url`, `headers`, `secretHeaders`, `oauth`) and a local one's
(`type`, `command`, `args`, `env`, `secretEnv`). A header given from a secret is laid in `headers` and passed through it again at each spawn
(`withServerSecrets`, `src/harness/secret-env.ts`), so its sign-in key is that of the same header in plain text: a state read, a held token's file
and a session all compute it with the values given, which is why a spawn's secrets are asked before its tokens. A new value is a new key, and
asks for a new sign-in. A server whose `Authorization` is given is handed no token, and its sign-in is refused. A state read (`mcpState`) takes remote servers alone and refuses a local one, since reading its state would start it.

**Strict is not the whole fence.** Claude in Chrome — which drives the operator's own browser, and
whatever they are signed in to there — is switched on by a user setting
(`claudeInChromeDefaultEnabled`), named in no MCP config, and was still connecting in a `--bg` session
spawned strict (2.1.270). So every Claude Code spawn also passes `--no-chrome`, and a step that needs a browser
names one in `mcp`. A plugin can bring MCP servers too; whether strict holds those
back was not measured, because the one plugin on the machine that found this is disabled.

**Verified live:** `test/live.test.ts` (`AE_LIVE=1`) filed two sessions (then `--bg`), each told to wait
while any MCP server is still connecting and then to name every server and MCP tool it has. On
2.1.270, on a machine with user-scope servers, claude.ai connectors and Chrome switched on, the one
with no `mcp` in an empty directory had none, and its transcript was told of no server at all; the
control, given one stdio server, had that server and its tool, and nothing else. The first run
asked without waiting, and both sessions answered while their servers were still connecting — which
is how Chrome was found.

**Codex is given the servers, but not fenced.** `codex exec` takes them per invocation as one config
override, `-c mcp_servers={"name"={"command"=...,"args"=[...],"env"={...}}}` — one value with every
name quoted, because Codex splits a dotted `-c` key on every dot, quotes or none. A `url` server's
`headers` become `http_headers`; an SSE server is refused, since Codex connects only to stdio and
streamable HTTP servers. But the override is merged into the operator's `~/.codex/config.toml`, not
put in its place — `-c mcp_servers={}` leaves every server there loaded (codex-cli 0.154.0) — and
Codex has no strict flag. **A Codex task still has the operator's Codex servers**
([open issue 9](docs/open-issues.md)). A task's server named like one in that `config.toml` is
refused at spawn, `unstartable`: Codex would merge the two, and run the task's command with the
operator's args and env.

**`enabledSkills` says which skills a session is given**: a list of the harness's names for them — a skill's own name, or
`<plugin>:<name>` — and every other skill, the harness's built-in ones, the user's, the project's and a plugin's, is hidden from
the session and refused when it is called; `'default'`, or absent, is the harness's own set. Claude Code holds a list
through the Agent SDK (`Options.skills`), on which every session of `claude` runs. A
`HarnessSpec` takes one where it declares `enabledSkills`; Codex does not, and a remote agent refuses it with every other
argument. `file()` refuses a value that is neither `'default'` nor a list of names, and a name twice.

`ae file` has no `mcp` or `enabledSkills` key: a brief's values are one line each, so they are the API's for now, and a task filed by hand has no MCP server.

### Settings: the checkout's, never the operator's

Every Claude Code session — a job, or a session held attached — is spawned reading the project's setting sources alone
(`settingSources: ['project']`). It reads the
`.claude/settings.json` of its `cwd`, and neither that folder's `.claude/settings.local.json`, where a Claude Code used by hand writes a
person's "don't ask again", so a job in a person's checkout is fenced as it would be in a worktree, nor the operator's `~/.claude/settings.json`: not their
default mode, allow and deny rules, `additionalDirectories`, enabled plugins, `~/.claude/skills`, hooks, `statusLine`, `outputStyle`, `model`,
`effortLevel`, `env`, `attribution` or `autoMode` profile. So a job does the same whoever runs the engine, and an agent's own skills do
not share Claude Code's 8,000-character skill listing with a person's (the owner's decision of 2026-09-25). What the runtime gives on the
command line still reaches it: `--permission-mode`, `--tools`, the allow and deny lists, and `config.claude`'s `--settings`
and `--plugin-dir`. Claude Code's auto memory still loads; it is keyed by the repository.

A project's allow rules hold only in a directory Claude Code trusts. A worktree is trusted as its repository is. A setting a job needs goes in
the checkout's settings or on the task, never in `~/.claude/settings.json`. For instance, a repository whose commits carry no
`Co-Authored-By` trailer says `attribution` in its own `.claude/settings.json`. Measured on 2.1.282:
`../../docs/spike-2026-09-25-agents-skills.md`, F24.

`settingSources` is on `CLAUDE_OWNED_FLAGS`, so `config.claude` cannot give it again. Until 2026-10-24 a `claude --bg` session
read the operator's settings; none runs now.

## What a session may spend: `budgetUsd`

`config: { budgetUsd: 0.25 }` is the most one attempt's session may spend, in dollars: a harness argument like `tools`,
carried on the task's `config` and read only by a runner, which hands it to the harness as its own cap. The runtime knows
no budget (stage 4b, 2026-09-25): `decide` and the engine never name one, nor judge a cost — `test/core-reads.test.ts`
reads their code to keep it so. It measures what a session spent and reports it (`usage`), and when a harness says it
*ended* a session on its cap, it carries that fact on the attempt as `limit: 'budget'`, unjudged. Whether a run went over
its budget is the orchestrator's to decide:

| harness | given | a session that reaches the cap |
|---|---|---|
| `claude` | `maxBudgetUsd: 0.25` | ends: exit 1, and a result whose `subtype` is `error_max_budget_usd`. Its attempt ends `failed`, reason `harness`, with **`limit: 'budget'`** and what it cost, and its task settles `failed` as any failed end does |
| `codex` | refused at `file()`: `codex exec` has no spend cap, and its stream no cost | — |

**Measured before it was built** (Claude Code 2.1.272, haiku, a $0.01 cap, a session told to read a file forty times).
`claude -p` stopped after two responses: exit 1, `is_error`, `terminal_reason: budget_exhausted`, "Reached maximum budget
($0.01)", and `total_cost_usd` $0.018 — the cap is checked after the response that crosses it, so a session spends past it
by up to one response. `claude --bg`, which no longer runs, kept no cap at all (it spent $0.19 on the same file); so a
budget was refused beside `background: true` until that road was removed.

**A budget spent is spent.** An attempt that ended on its cap ends its task as any end does: it settles `failed`, noting
`1 attempt(s), none succeeded`, and the attempt carries `limit: 'budget'` — `ae show` prints it `failed (budget)`. To run it again,
file the task again with a larger budget; to continue that session, with `resumeFrom` its id: a cap on a resumed job bounds
only its own process's spend (measured on 2.1.280: a resume capped at half of what its session had spent finished). What it
prints is not its own: on 2.1.280 a resume's `total_cost_usd` and `duration_api_ms` carry its parent's on (2.1.272 printed
its own), so the runner takes off what the run it continues printed (`resumeCostCarried`, issue 4). The harness counts one session's spend, and the engine counts none: a task filed again is handed its cap anew,
so what a chain of filings spends together is the caller's to count (the orchestrator's `budget:`).

`ae file` takes `budgetUsd: 0.25` in a brief, digits only, and files it under `config`. A journal written before stage 4b
carried the cap beside `config` and recorded a capped end with reason `budget`; the journal's reader (`upgrade`) reads both in
today's shape — the cap under `config`, the end `harness` with `limit: 'budget'` — and rewrites nothing on disk.

## What a session may use of the host: `resources.limits.memory`

`resources: { limits: { memory: '8Gi' } }` is the most memory a task's process tree may hold, a container's
`resources.limits.memory` in Kubernetes' quantity: whole digits and a unit of `Ki`, `Mi`, `Gi`, `Ti` (powers of 1024) or `k`, `M`,
`G`, `T` (powers of 1000), or none for bytes (`memoryBytesOf`, `src/core/memory.ts`). `resources.requests.memory`, in the same
quantity, is what the engine's admission counts the task at against the machine (*Admitted by the machine's memory*, below); a task
with a limit and no request is counted at its limit, as Kubernetes gives such a container a request equal to its limit. A fraction
(`1.5Gi`), an exponent, `m`, a request above the limit, a limit or a request other than `memory` (`cpu`) and anything else under
`resources` are refused at `file()` (`resourcesRefusalOf`), nothing journalled; so is a limit on a remote agent, whose process is the
other party's. An engine given `defaultLimits: { memory: '6Gi' }` and `defaultRequests: { memory: '2560Mi' }` gives them to every
task filed with no `resources` of its own as each of its attempts starts, as a LimitRange's `default` and `defaultRequest` land on a
Pod only when it is created: nothing is written onto the `filed` entry, a queued task is admitted by the defaults the engine holds when
it judges it (`runsUnder`, `src/core/admission.ts`), and each attempt's `starting` entry records what it ran under, which its cgroup
holds until it ends. A task that names a memory request and no limit keeps its request and takes the default limit beside it, as a
LimitRange's `default` lands on a container that names a request alone; where the engine holds no default limit it runs under its request
alone. So a resize of the defaults reaches every task not yet started, and a later turn or restart of one already
running; an attempt already started keeps its own. A journal an older runtime wrote, with the defaults of its day on `filed`, runs at
that size. A remote agent's task is never given the defaults, so a default makes no remote task unfileable. `Engine.layer` refuses a `defaultLimits.memory` or a
`defaultRequests.memory` it cannot read, a default request above the default limit, and a `cgroupParent` that is not a slice's unit
name (`sessions.slice`).

The limit is the host's to hold, as the kubelet holds a container's: a limited task's process tree runs in a transient scope of
systemd's user manager (`scopeArgv`, `src/harness/cgroup.ts`) — `systemd-run --user --scope --quiet --collect
[--slice=<cgroupParent>] -p MemoryMax=<bytes> -p MemorySwapMax=0 -p OOMPolicy=continue --`. A process passing the limit is killed
by the kernel inside that cgroup alone; nothing outside it, a neighbour's session or the daemon, is touched. Each road:

| road | what runs in the scope | what records `memory` |
|---|---|---|
| a detached job (`command`, `codex`, a `HarnessSpec`, a Claude Code job) | the worker (`bin/ae-worker.ts`) and its harness: systemd-run runs the worker itself, so its pid, group and stop path are unchanged | the worker, on each beat and at the harness's exit, off its own cgroup (`cgroupMemoryOf('self')`); it gives its harness `oom_score_adj` 500, which every child inherits, so the kernel kills a runaway child, never the worker that writes the end; `OOMPolicy=continue` keeps systemd from stopping the rest of the scope |
| a held session (attached, a long-lived one among them) | Claude Code, its children with it | its holder, off Claude Code's cgroup where it rewrites the run file and once before it ends the session: best-effort, since a scope that emptied with Claude Code killed in it reads nothing more, and the last read stands |

The attempt keeps what the cgroup said as it ended, `memory: { limitBytes, peakBytes?, oomKills, oom? }` — `oomKills` the processes
any OOM killer of the kernel ended in it, the machine's own included (`memory.events`' `oom_kill`), `oom` the times its own limit was
reached (`memory.events`' `oom`, absent on a record written before it was carried), so a kill with `oom` at 0 is the machine's, `peakBytes` its `memory.peak` where the kernel keeps one (5.19 on) — carried from the sighting
onto the `ended` entry and the attempt as `terminationMessage` is, absent with no limit and on a journal written before; `decide`
reads none of it. The peak counts the worker's own Node process beside its harness.

**Off systemd.** A host where the scope cannot be made — no user manager reachable (`XDG_RUNTIME_DIR`
unset), cgroup v1, or a systemd older than 253, whose scopes take no `OOMPolicy=` — refuses a limited
task's spawn, so its attempt ends `unstartable`, the refusal saying what to set (`scopeRefusal`, a probe run once a process for
each slice, the same properties around `sh` reading its own `memory.max`). An unlimited task never asks it. What the host measured
before it was built is in `docs/harness.md`, *A memory limit, held by a scope*.

**A session's scope is its Pod.** Every local session runs in a scope of its own where the host makes one, a limited one as above and
an unlimited one with no property (`hostBackend`, `src/harness/host.ts`), so whatever its commands start — a detached server, a test
runner's workers, a shell its harness opened — sits in its cgroup wherever it was started from. The scope's folder is recorded on the
run file: the detached worker reads its own in its first write, inside the scope (`cgroup`, `bin/ae-worker.ts`), and a held session's
holder reads Claude Code's on the first message it sends. Once the session has ended, its stop and its release end the scope whole as
they end its harness's process group: SIGTERM to each process its `cgroup.procs` lists, then, past the run's stop grace, `1` written to
its `cgroup.kill` (`endScopeIn`), SIGKILL to each pid where the kernel has none; a held session's scope is killed at once, as its group
is. The release is refused while anything is left, so the engine asks again on its next pass (level-triggered), and a holder's
`release` does the same for a held session that has ended. `scopeToEnd` (`contracts/scope-end.contract.ts`) guards what may be ended:
a `.scope` folder under the cgroup mount, never the cgroup the runtime runs in nor one it runs inside, so a cgroup read too early, a
daemon run in a terminal's scope, or a holder beside its session never ends itself. An unlimited session whose scope cannot be made
though the probe passed (`systemd-run` refusing later) still runs, bare, as before scopes, and its run file says why (`unscoped`): it
never needed a scope to start. Off systemd, nothing changes: an unlimited session runs bare and its process group alone is ended, and
the orchestrator's sweep of a finished run's processes is the backstop. Measured in `docs/harness.md`, *A session's scope, ended
whole*.

## How much a session keeps in mind: `contextTokens`

`contextTokens: 200000` is the context window a task's sessions are given, in tokens: past about it, Claude Code compacts
the conversation — a summary in place of what the session read — and carries on. Absent, the session runs on the model's
whole window, which on this machine was a million tokens, and none of 234 worker sessions ever compacted: every token that
entered one was read again on every call after it (the pivot measurement of 2026-09-18, open issue 26). A harness argument like
`budgetUsd`, carried on the task's `config` and read only by a runner, on every attempt's spawn — a continuation
included, since a resumed session keeps only the flags it is given. `decide` never reads it. The Kubernetes neighbour is
`resources.limits`: what a workload may hold, set by whoever files it and kept by the node, not the scheduler.

| harness | given | refused at `file()` |
|---|---|---|
| `claude` | `autoCompactWindow: 200000` in its settings | outside 100000 to 1000000, which the CLI refuses while it parses: a spawn would fail on every pass |
| `codex` | — | any: `codex exec` has no such knob |
| a `HarnessSpec` | its `command` is handed `contextTokens` | any, unless it declares the windows it takes (`contextTokens: { least, most }`), and outside them |

**Measured before it was built** (Claude Code 2.1.278, sonnet, open issue 26). A `--bg` session at `--autocompact 100k`
compacted at 64k to 84k tokens of context, wrote a `compact_boundary` line and the summary into its transcript, read on
from where it was, and — continued with the same flag — signed off through `StructuredOutput`; `claude -p` did the same
and gave its `structured_output`. The window is not part of the cached prompt: a resume given the same one, another or none
read the whole prompt from the cache. **A window too small for one turn's reads stalls a session**: reading 22k tokens a
call on a 100k window, Claude Code said "Autocompact is thrashing" after three compactions in a row and ended the turn,
and the session was listed `blocked`, which the engine leaves to a person. An attempt that compacted takes its tokens from
the `cost-state` Claude Code writes as it exits, which counts the summary's calls its transcript does not.

`ae file` takes `contextTokens: 200000` in a brief, digits only, and `ae show` prints it.

## Reachable from a phone: `claude.remoteControl`

`config: { claude: { remoteControl: true } }` bridges a task's Claude Code session to claude.ai, where it can be **driven** —
typed into, its prompts answered, stopped — from a browser or a phone, by anyone signed in to the account, and not only seen. That
is why it is never a default. Claude Code's own flag, among its others under `claude` (below), carried on the `filed` event and
`State`, read only by the Claude runner, on every attempt's spawn; `decide` never reads it. The Kubernetes neighbour is a
container's `stdin` and `tty`: whether anything may attach to the workload, declared on the workload.

| harness | `claude.remoteControl` |
|---|---|
| `claude`, any session | the Agent SDK's `enableRemoteControl` asked on the session's `system`/`init` message (`bridgeDue`, `src/harness/claude/session-bridge.ts`): a job's bridge closes with its process (`keepSessionOnExit: false`), and its process writes the facts in its run's own folder, which each look reads into the sighting; a long-lived session's is kept past a process and re-attached on resume (`reattachSessionId`) |
| `codex`, and any other `HarnessSpec` — agent-orchestrator's `check` | refused at `file()`, naming the harness and the one to file on |
| a `RunnerOps` brought as its own | asked only its own `refuses`: handed `claude.remoteControl` on the spawn, to honour or not |

`true` lets Claude Code name the session; a string is the name. It is not a key a brief has. An SDK with no such control request,
or an answer that does not decode, leaves the session running with no bridge, and its file says why. What it leaves open — what a
person types into it from the web is not journalled — is open issue 23.

**Measured** (2026-10-24, Agent SDK 0.3.308, Claude Code 2.1.308, haiku; `docs/harness.md`, *The claude.ai bridge*): asked at
`init`, a one-turn job's bridge answered 0.5 s later and was `connected` 0.7 s after `init`, mid-turn, long before its result at
21 s; a long-lived session bridged the same way, and a second process resuming it with `reattachSessionId` was given the same
`bridge_session_id`. Until 2026-10-24 only a `claude --bg` session could be bridged (`--remote-control`), and a job refused it.

**It was a harness argument of its own until 2026-09-25**, `config.remoteControl`. That place is refused, at any
value, `false` included, at the top level too, naming the new one (`FORMER_ARGS` in `src/harness/args.ts`), and a journal
filed before reads as filed under `claude` (`upgrade` in `src/core/engine/journal.ts`): `true` as the flag, first in the bag, and `false`,
which asked for nothing, dropped. Nothing on disk is rewritten.

## Claude Code's own flags: `claude`

`config: { claude: { appendSystemPromptFile: '/…/prompt.md', pluginDir: ['/…/nemia-note'] } }` hands Claude Code flags as they
are written: a key is the long flag in camelCase (`--append-system-prompt-file`), `true` the flag alone, a string or a number
the flag and its value, and a list the flag once per entry. They go after the variadic lists and directly before
`--permission-mode`. The five
agent-orchestrator gives — `appendSystemPromptFile`, `systemPromptFile`, `pluginDir`, `settings`, and `remoteControl` (above) — are typed
(`ClaudeFlags`), and any other the CLI has is taken. It is how an agent's body reaches the system prompt and its skills a
plugin directory of the step's own, and the runtime reads none of it: `domain.ts` and `engine.ts` never open `config`.

An **attached** session has no command line of the runtime's making, so each of those keys reaches it on the Agent SDK's own
`Options` where the SDK has one (`attachedOptions`, SDK 0.3.358): `appendSystemPromptFile` and `systemPromptFile` as
`systemPrompt` — the file's text, read when the session is spawned, appended to the `claude_code` preset or in place of it, from the
task's own `cwd` where the path is relative, as Claude Code resolved the flag's path from inside the child and as `pluginDir` is
resolved —
`pluginDir` as `plugins`, and `settings` as `settings`, each key of a settings object as given, `autoMode` (the lines auto mode's
classifier reads) among them. Giving both prompt files is refused: the SDK has the one
option, and what Claude Code does given both is unmeasured. What
stays raw, on `extraArgs`: `--no-chrome` and `--worktree`, which `sdk.d.ts` has no option for, and whatever else a task writes
here — a flag only Claude Code has, which is what this bag is for. The context window, which is `contextTokens` and not a
`claude` key, rides `Settings.autoCompactWindow` in those same settings, and falls back to `--autocompact` for the one task whose
`claude.settings` is a file's path: there is no settings object of the runtime's to put it in, and the runtime rewrites no
settings file. Both reach the same window (measured against Claude Code on SDK 0.3.270, and carried: 150000 asked either way,
`rawMaxTokens: 150000`; a session asked for neither got the model's 200000. `Settings.autoCompactWindow` and `--autocompact` are
both still there on 0.3.358, `sdk.d.ts:11125` and the CLI's own flag, so what moved is neither option).

`file()` refuses a `claude` that is not an object of camelCase keys, two letters or more, whose values each say one thing
on the command line (`false`, `null`, `''`, an object and an empty list do not); a flag the runtime gives itself
(`CLAUDE_OWNED_FLAGS`: `model`, `permissionMode`, `tools`, `resume`, `jsonSchema` and the rest, which are harness arguments
of their own or the runtime's to give — every spawn's argv is held to that list by `test/claude-code.test.ts`); and the
bag on a harness that is not Claude Code — `codex`, or a `HarnessSpec` that does not say `claudeFlags: true` — whose
session would start without it. There is no `codex` bag: `config.codex` is no harness argument. A flag the CLI does not
have is not refused here: Claude Code 2.1.282 exits 1 at its start with `error: unknown option '--frobnicate'` on its
stderr, the attempt ends `failed` with that exit code, and the words are in the attempt's `logs`.

## Queued and admitted: `queued`, `admit`

A task filed with `queued: true` waits for a word before it starts: a pass starts nothing of it, `view` says
`admission: 'queued'` beside a phase that stays `pending`, and `ae ls` prints `queued`. `admit(ids)` — `ae admit <id>...` —
gives the word: it journals an `admitted` entry for each task whose current turn waits for one, and returns those ids. It
reads the journal alone and asks no harness anything. The **next** pass starts an admitted task, as it starts any task not
queued, so a task admitted after a pass starts one pass (about 4 s under `ae up`) after the word. The word is per turn: a task
held open (`holdOpen`) waits for another before each later turn. `admit` does nothing for a task already admitted, filed
unqueued, or whose turn has started, and refuses one it has no record of and a settled one (exit 2, nothing written for
any task in the call). `queued` that is not true or false is refused at `file()` and in a brief, where
`queued: true` is how `ae file` files one.

**The engine admits too, under its ceiling.** `Engine.layer({ root, maxConcurrent })` is how many sessions of each pool may be
at work at once; with it, each pass ends by admitting the queued tasks its pools have room for, and the next pass starts
them (`toAdmit`, `src/core/admission.ts`, pure, called by the pass off the views it built from its one observation). A
session holds a slot while it works, starts, or is admitted and not yet started; one blocked on a person, held for an
answer or between attempts holds none. A free slot goes to the waiting task of the highest `priority` (a whole number in
int32, 0 when not given, as a Pod's), then to the earliest filed, then to the lower id. `raiseWaiting: { priority, afterMs }` raises a
task of a lower priority to `priority` once it has waited `afterMs`, so higher ones that keep coming never hold it for good.
Nothing running is stopped for a waiting task. A harness counts in a pool named as it is; one given as an object may name a `pool` (`Pooled`), so two
harnesses under one rate limit share one ceiling. `poolCeilings: { <pool>: <n> | null }` gives a pool its own ceiling in place
of `maxConcurrent`, or `null` for none: a pool with none never waits for a slot, and only the machine's memory and `unschedulable`
hold its tasks back. With no `maxConcurrent` the pass admits nothing: a queued task waits for
`admit`, as under `ae`, which builds its engine with no ceiling and refuses `AE_MAX_CONCURRENT` (exit 2, naming the option).
agent-orchestrator files every task `queued` with its run's momentum as `priority`, and hands the engine its ceiling.

**Admitted by the machine's memory.** `Engine.layer({ root, maxConcurrent, reserved: { memory: '2Gi' } })` admits by the machine's
memory beside the ceiling, as Kubernetes' scheduler admits a Pod onto a node only while the requests of what runs there fit its
allocatable memory. `reserved` is the floor kept for the daemon and the machine, kubelet's `system-reserved`. Each pass reads the
machine once (`machine`, by default `/proc/meminfo`'s `MemTotal` and `MemAvailable`, `src/service/machine.ts`) and admits a queued
task, in turn, only while both hold (`admitting`, `src/core/admission.ts`, which decides each waiter by `admitOne`, proved
by `contracts/admission.contract.ts`; what the whole pass keeps, summed over its waiters, is held by `test/admission.test.ts`):

- the requests of every task holding a slot, its own among them, fit the machine's total less the floor: what is promised, so a
  session at work that has not yet grown to its request is counted at it;
- it, and every task holding a slot with no process yet (admitted, or starting), fit the memory available now less what is left of the
  floor: what the machine has, so a process the runtime did not start (a build, a server) is counted. The daemon's own memory is off
  the available memory already, so what is used outside the engine's slice fills the floor first and only the rest of it is kept off
  (`floorLeft`); with no slice to tell the tasks' memory from the rest, the whole floor is.

Where the engine makes its scopes in a slice (`cgroupParent`), the slice's own two bounds apply too, as the kubelet holds every Pod
together to the node's allocatable memory: the requests of what holds a slot within the slice's ceiling (`memory.max`), and the
newcomers within what the slice has left now, its ceiling less its working set (`memory.current` less `inactive_file`, the kubelet's
`memory.available`), with no floor taken off either. The slice's folder is worked out from systemd's naming under the user manager
(`sliceFolderOf`), read as plain files each pass; a slice with no ceiling, or whose files cannot be read, adds no bound.

The machine-wide bound spans every pool, checks among them; the ceiling keeps its per-pool meaning. A task that does not fit stays
queued, and one behind it of the same or a higher priority that fits may pass it, as a scheduler goes on to the next Pod. A task that
waits for memory holds its need against every task behind it of a lower priority, as Kubernetes' scheduler tracks the resources it
reserves for a Pod it has nominated: a smaller task of a lower priority never takes, one pass after another, the room a higher one
waits for. What the tasks at work of a higher priority than the later one give back as they end comes off what is held (`comingBack`; a
long-lived task gives nothing back): the later one starts where the need ahead still fits once those have ended. A task that asks 64Mi or less (`SMALL_NEED_BYTES`,
`src/core/small-need.ts`) is not held back by what is held: it starts in the room free now, less the kept memory it may not take. The
room a wait names is the room left to that task, less what is held ahead of it where it is held back. A need no room could give even once
every task holding a slot ended (above the room before the pass and their needs, the machine's total less the floor, or the slice's
ceiling) holds nothing: memory the runtime does not hold is not waited for. With no `reserved`, or a pass whose
reading answers nothing (not Linux), the ceiling alone admits. `Engine.layer` refuses a `reserved` it cannot read and a `machine`
that is not a function.

**Room kept for the turns that matter most.** `keptRoom: { priority, sessions, memory, memoryLentTo }` keeps `sessions` places in each
pool beyond its ceiling and `memory` of the machine's room, which no turn below `priority` is admitted into. `memoryLentTo` names pools
whose tasks may start in the kept memory all the same: short work, which gives it back as it ends. A task it is lent to never takes a
kept place, so its pool's ceiling still holds it, and what it takes is not counted as used of the kept memory: every other turn below
`priority` still sees all of it withheld. A turn at `priority` that waits for memory holds its need against the lent tasks behind it, but
one that asks 64Mi or less (`SMALL_NEED_BYTES`), which may start in the kept memory even then.
`Engine.layer` refuses a `memoryLentTo` that is not a list of names.

**A queued task says why it waits.** A pass journals a `waits` entry for a queued task it did not admit, as a Pod's `PodScheduled`
condition says `Unschedulable`: `{ for: 'slot', pool, ceiling }` where its pool is at the ceiling, `{ for: 'memory', needBytes,
roomBytes }` where the machine had no room (`AdmissionWait`). Its view carries it as `waits` while the task is queued, and `admitted`
and `starting` clear it, as does a `waits` entry with no wait, which a pass that judged nothing (the engine unschedulable, or no
ceiling) writes for a task whose record still holds one, so a paused engine tells no reason it no longer gives. It is written only when it changes, the room compared in grains of 256 MiB (`ROOM_STEP`), so a busy
machine writes a line per grain its memory moves, never one per pass. A status for a person: neither admission nor `decide` reads it,
and the next pass reads the machine again.

**An engine can be unschedulable**, as a node is (`Node.spec.unschedulable`): `Engine.layer({ root, unschedulable })` is a
function the pass asks before it admits, every pass, of each pool a queued task waits in, so it is never fixed when the engine is
built. While it says true of a pool the pass admits no queued task of it, whatever room it has, and judges the other pools as ever, as
a cordoned node still takes the Pods that tolerate it; what is at work goes on, a task `admit` names still starts, and
so does one filed unqueued. Once it says false, the next pass admits as before. One that is not a function is refused
(exit 2). agent-orchestrator hands it a read of its store's own flag file, so no queued task but the machine's own (its
`machine` pool: an upgrade, a need's fix) starts while the store is held, whichever process ticks it (`test/admission.test.ts`).

`file` writes the key on every filing, `false` when not asked for. **A filing with no key reads as queued**: it is a
journal from before stage 4c, and a daemon restarted onto it must start nothing it has not admitted, since the layer above
counts what is at work before it lets more start. So a task filed into an `ae` store by an older engine, and not yet
started, stays `pending` — `ae ls` says `queued` — until `ae admit` names it. A task it had already started goes on as
before. An older engine reading a store this one wrote passes over the `admitted` entries and the key, and reads each task
as it did.

A task filed with no `queued` starts on the next pass, whatever else is at work: a ceiling holds back queued tasks only.
A ceiling handed anywhere but `Engine.layer` is refused by name rather than dropped, since a ceiling taken and ignored would
start every task at once and say nothing:

- `maxConcurrent` that is not a whole number from 1, a `poolCeilings` that is no record of whole numbers from 1 or null, or given
  with no `maxConcurrent`, and a `pool` that is not a name (exit 2, naming the harness);
- a `priority` that is not a whole number in int32 (exit 2);
- any argument to `tick()` (`TickRefused`);
- a third argument to `reconcile`, and a `maxSteps` to `settleTask` that is not a whole number above nought:
  each took the ceiling's `slots` third (`ReconcileRefused`);
- `AE_MAX_CONCURRENT` in `ae`'s environment, set to anything, empty too (exit 2, before anything is read or written).

A journal may carry a `priority` that is not a whole number on its `filed` entry, `null` where JSON wrote a `NaN`: it is
read as none. `tick()` returns `running`, the sessions at work per harness (`claude`, `codex`, `command`, a harness
you add), each counted under the harness its task resolved to: an attempt open whose session is `working`, or not yet seen.

## What "done" means, and who decides it

**A job's end is its exit.** A Claude Code job, a `codex exec` and a command each run to their end and exit, and the worker writes
what they ended with: done, or failed with its exit code. A session held attached ends with its `result`. No harness this runtime
ships is read by a registry's word for whether a session stopped, so none needs a rule for a session that stopped without saying so.

**Quiet is a fact a sighting may carry** (`quietMs`): a session at work that has said nothing for a while. No shipped runner
reports it now; a `RunnerOps` brought as its own may, and `decide` reads it as an end (below). It was Claude Code's `--bg` runner's
until 2026-10-24, when its registry's `state: done` proved no reliable completion signal (twenty sessions measured, open question 2):
a session read `working/idle` over a transcript cold for 90 seconds, or `busy` with its own closeout the last word in it, was quiet.

### Quiet, when a closing statement was asked for and none came

Quiet used to be `done`, for every task, with nothing more said. A task that had asked for a closeout, and whose session
ended its turn without one — a crash, a rate limit, a model that forgot — settled `succeeded` with nothing said, and
whatever waited on it ran: a false completion, the one failure worse than a stall. Measured at shipped defaults before the
fix, with a fake `claude` listing the session working and idle over a transcript quiet for ten minutes: `ended: done`,
`reason: harness`, `settled: succeeded`, no closeout. Only the journal knows whether a statement was asked for, so the
runner reports how long a session has been quiet, and `decide` records what came of it:

| the task | quiet — or its harness's `done` — ends the attempt |
|---|---|
| asked for no `closeoutSchema` | `done`, reason `harness`: quiet is all such a task has |
| asked for one, and this attempt gave one | `done`, with the statement, and **`closedOut: true`** |
| asked for one, and none came — or only one made before the attempt began | `done`, reason `harness`, and **`closedOut: false`** |

**`closedOut` is a fact, and the engine does not judge it** (stage 4a, 2026-09-23). Whether an end without its statement is
a failure, and whether its session is told to sign off, is the workload's question, so it is the layer above's: the
orchestrator reads `closedOut: false` on a succeeded end as unsigned, and continues the session once a round with a sign-off nudge
(`closeoutAsked` and `endWords` in `agent-orchestrator/src/views/`, `retriesDue` in its `retry/retry.ts`). The task here settles
as its harness ended it: it is not retried, not continued, and nobody is nudged. `ae show`
and `ae feed` print such an end `done (no statement)`. The key is written only on an end read off a sighting of a task
that asked for a statement; an end with no `closedOut` key — a journal written before, or a task that asked for nothing — is
not read as unsigned by anyone. A journal written before the key took its name says it `stated`, which `upgrade` reads as
`closedOut`.

Until then, the engine judged it itself: such an end was recorded `failed`, reason **`unsigned`**, continued with a
nudge while attempts remained, and settled `failed` when they ran out. That reason is no `EndReason` now: a journal written
in that time reads such an end as the harness's, `reason: 'harness'` with `closedOut: false`, its `observed` as written and
the reason it was written with kept as **`former: 'unsigned'`** (`upgrade`, `FORMER_REASONS` in `src/core/event-schema.ts`),
so the layer above still tells it apart from a crash. A task whose last attempt ended so settles
`failed` with the note it always had, `N attempt(s), none succeeded: the last ended without the closing statement it was
asked for`, whatever attempts it has left. It is not continued: the nudge is the orchestrator's now, and a session nudged
from both layers would be told twice. An attempt started with a nudge keeps it on its `starting` entry, and is spawned
with those words.

**The harness's `done` is the second door, and it is reported the same way.** A session its harness lists `done` with no
statement was journalled `done`, reason `harness`, and settled `succeeded` until 2026-09-19, with nothing to say it had
not signed: of the 344 tasks filed with a schema in this machine's store that day, 5 had ended so. It carries
`closedOut: false` now, as a quiet end does — held by `src/core/decide.test.ts`.

**The nudge names the tool.** It asked for "your closing statement" and named nothing until 2026-09-17, and twice that
did not get a finished step to sign off: each had done all its work and ended its turn with a prose summary, and each
signed off within thirty seconds of a person's `wf retry --message` naming `StructuredOutput` and saying to change
nothing (issue 25). The nudge that replaced it, the orchestrator's `SIGNOFF`, names the tool too, in its own words.

### Every ended attempt carries its statement or the reason it has none

The contract, over every runner and every way an attempt ends: an `ended` entry carries **the agent's statement** —
`closeout`, the payload its session gave, untouched — or **the machine's reason** it has none, in `reason`. Never
neither, and never words the machine wrote in the agent's name: the engine writes no `closeout` of its own, and a
statement it read is recorded as read.

| `reason` | recorded | the attempt |
|---|---|---|
| `harness` | the harness's own state | its harness ended it, or it went quiet: `done` with the statement, where one was asked for; `failed` or `stopped` as the harness said; `done` with nothing — `closedOut: false` where a statement was asked for (above) |
| `unsigned` | `failed` | only in a journal written before stage 4a, and read as `harness` with `closedOut: false` and `former: 'unsigned'`: the engine judged an end without its statement (above) |
| `lost` | `failed` | vanished, or its worker stopped beating: nobody said anything |
| `unstartable` | `failed` | its spawn was refused, and nothing ran |
| `budget` | `failed` | only in a journal written before stage 4b, and read as `harness` with `limit: 'budget'`: the runtime judged its harness's cut at the task's spend cap. A cut is now carried on the attempt, unjudged, and the end is the harness's own |
| `operator` | `stopped` | a person stopped its task, and the session was stopped before its harness ended it |
| `deadline` | `failed` | its task ran past `deadlineSeconds`, and the session was stopped before its harness ended it |

A statement given before the cut is carried on `operator` and `deadline` ends too; a session its harness had already
ended when the cut came is recorded as its harness ended it, and a task past its deadline settles on that end: the
deadline stops a session that runs and refuses an attempt that would start, and never overrules one that finished.
Until 2026-09-24 it did: a pass steps a task until nothing moves, so the end it recorded was read again past the
deadline in the same pass, and a check that exited 0 at 607 s of 600 settled `failed`, `deadline exceeded after 607s`.

**Two ends left neither, until 2026-09-19.** A stop and a deadline settled the task over its open attempt, with no
`ended` at all: 4 of the 511 settled tasks in this machine's store, all stopped by a person, every one on a task that
had asked for a statement. `decide` now ends the attempt first (`cut`, beside `endOf`), and the task settles on the next
step as before. (Until stage 4b, an attempt its harness cut at its budget while listing it `done` was recorded `done`,
reason `budget`, and settled `succeeded` past the rule the runtime then kept, that a spent budget settles `failed`. The
runtime keeps no such rule now: a `limit` is carried and changes no decision.) `src/core/decide.test.ts`'s CONTRACT walks every
sighting, with and without a schema, a statement, a harness's limit and a cut, to its settle, and fails on either — and on
a limit that changes what `decide` does.

A check (agent-orchestrator's `check:`) keeps its verdict in its exit code, not a statement: one cut at its deadline is
`deadline`, and its exit code, if its process left one, says how it died, not what it found.

### The workload's own word

Everything above is us guessing from outside. A task may instead declare `closeoutSchema` — a JSON
Schema — and the harness asks the workload for a final answer in that shape. **The moment it gives
one, the attempt is over:** no ninety-second wait, no stall to characterise, because the workload
said so. That holds when the harness then marks the session `blocked` as much as when it stays
`working` — a step that called `StructuredOutput` and ended its turn has been seen `blocked`, idle,
and until that was fixed it waited on a person for ever and held its slot.

How each harness is asked — `claude` and `codex` verified live:

| harness | how | where the answer lands |
|---|---|---|
| Claude Code | `--json-schema`: the session gets a `StructuredOutput` tool and calls it to finish, and its `result` carries the answer as `structured_output` (2.1.270) | a job's: the worker's capture of its stream, with no time, the spawn having cleared it before the run began; a held session's: its capture beside its run file |
| Codex | `exec --output-schema`, with `-o` at a file the runner chose outside the workspace (0.154.0, strict schema) | that file |

A detached run's end is written only once the harness's pipes have closed and its output is in the
log. `exit` can come first, and the pass that records the end would then miss an answer still in the
pipe — for good, since an end is written once. Two seconds at most: a child the harness leaves behind
can hold a pipe open for as long as it likes.

Runners report the statement **and when it was made**, unless it cannot be another attempt's. The
engine decides whether it belongs to this attempt, records it on the attempt
(`state.attempts[n].closeout`), and never reads it. Two rules guard that decision, both learned from
real runs:

- **Made before the attempt began, it was inherited, not said.** A resumed Claude Code session's
  transcript holds its parent's entire conversation under the child's own session id — 460 entries,
  measured — so the parent's `StructuredOutput` call arrives looking exactly like the child's. Only
  the time tells them apart, and only the journal knows when the attempt started.
  A runner whose session cannot carry another attempt's statement gives no time, and the engine then
  keeps the statement whatever the clock says. A remote A2A agent is one: its Task was made by this
  attempt's message. A time stamped when the runner read it would fall before the attempt's start
  once the wall clock stepped back, and the statement would be dropped from a completed task.
  The detached runner is another, though it resumes a session: its spawn clears the attempt's
  closeout file and output before it launches the run, and a resumed run's parent wrote its own
  under its own name, so whatever it reads there its own process wrote. A file's mtime is no
  better than a clock: stepped back about a second every thirty seconds under load, it fell before
  a 1.4 s attempt's start, and the statement was dropped. Leaving out the time skips this check.
- **From a busy session, it is not final.** A step once declared itself done, carried on, found it
  could not commit, and revised its verdict eleven seconds later.

It replaced a file the workload wrote into its own directory (`doneFile`), and that file is why the
design looks like this. A file in the workspace travels down a git branch: the next step was cut a
worktree that already said it was finished, two steps settled `succeeded` in six seconds each having
done nothing, and the board called the run healthy. A statement made to the harness lives in the
session, not in the repository.

It layers UNDER the harness's own answer rather than replacing it. An agent kanban solves the same
problem with a terminal "complete" tool call, which it can require because every worker is its own.
Here a structured final answer is the fast path and observation is the floor: a workload
that never gives one ends by quiet — `closedOut: false`, where one was asked for (above).

## What an attempt consumed

Every attempt records `usage` — `{ responses?, toolCalls?, inputTokens?, uncachedTokens?, cacheWriteTokens?, cacheReadTokens?,
peakContextTokens?, firstContextTokens?, firstCacheWriteTokens?, compactions?, outputTokens?, costUsd?, apiMs?, toolMs?, unpricedModel? }` — and `exitCode`, copied from the sighting that ended it, or, for what a harness writes only as its
session exits, read once the session was let go (`measured`, below). An attempt ended on its closing statement while its
process still runs has no exit on its end: the pass keeps looking for its session, and writes the exit once it has one
(`exited`), so a job's attempt can be settled a pass before its `exitCode` is. **Each is `null` when nothing measured it,
never `0`**: a zero that means "nobody counted" reads as "cost nothing". A count its runner could not
see is absent from `usage` in the same way, and `ae show` names it not measured. `decide` reads neither. A journal
written before the model's responses took their name counts them as `turns`, on an `ended`, a `measured` or a `counted`
entry, which `upgrade` reads as `responses`.
An attempt also keeps when it ran — `startedAt` and `endedAt`, the times of its `starting` and
`ended` entries, `endedAt` being `null` while it runs — so how long it took is on the record.

| runner | `usage` | `exitCode` |
|---|---|---|
| `claude` | from its stream's `result`: its cost and API time (`total_cost_usd`, `duration_api_ms`), and its tokens in their classes from the same result's `modelUsage`, every model and subagent together (its `usage` where that is missing or partial); on a resume, less what its parent printed (`resumeCostCarried`); no peak ([issue 4](docs/open-issues.md)). A session held attached reads the same off its run file | the worker's record of the process |
| `codex` | from its `exec --json` stream, as the worker captured it: tool calls, and tokens and their classes from `turn.completed`; no peak, no responses — a Codex turn is a prompt, not a model response — and no cost: the stream carries none (seventeen runs of codex-cli 0.154.0 read) | the worker's record of the process |
| `sdkRunner()` | from the SDK's result message: tokens, their classes when it gives all three, and cost when it gives one; no peak | `null` |

**What a session cost is the harness's figure, never a price worked out here.** Claude Code prints it on a job's `result`.
Until 2026-10-24 a `claude --bg` session's cost was read from the `cost-state` lines Claude Code wrote into its transcript as
its process exited, and journalled as a **`measured`** entry once the session was let go; a journal from then folds as it did.

**A long-lived attempt's spend is journalled as it grows.** A session that runs for days writes no cost until a process of it
exits, so each pass that reads more of a long-lived attempt in flight (`restartPolicy: 'Always'`) than its record holds
journals a **`counted`** entry: its responses, tool calls and tokens, never a cost, which `fold` puts in place of the attempt's
`usage` whole, since a compacted attempt's reading drops tokens the last one had. The same reading on later passes writes
nothing; a reading with fewer responses than the record is no count of this attempt and writes nothing either; a job's spend is
written at its end, as before. Its end keeps what was counted when it carries no usage (`src/core/engine/counted.ts`).

**What a session read, by price.** Measured over 234 worker sessions on 2026-09-18: 96.9% of input tokens were read
from the cache, 3.1% written to it, almost none uncached — a read priced $0.50 a million and a write $10, a
twenty-fold spread that `inputTokens` adds into one number. So an attempt records its input in its three classes as its
runner measured them, and `inputTokens` stays their sum, so a journal written before they were still folds:

| field | Claude Code's count | a transcript (`--bg`, until 2026-10-24) | a job's `result` | `codex exec` (stream) |
|---|---|---|---|---|
| `cacheReadTokens` | `cache_read_input_tokens` | each response's, summed | its `usage`'s | `cached_input_tokens` |
| `cacheWriteTokens` | `cache_creation_input_tokens` | each response's, summed | its `usage`'s | `cache_write_input_tokens`: 0 in every run |
| `uncachedTokens` | `input_tokens` | each response's, summed | its `usage`'s | `input_tokens` less the cached |
| `peakContextTokens` | the three on one response | the largest response, or compaction | **absent** | **absent** |
| `firstContextTokens`, `firstCacheWriteTokens` | the first response's | its first response's three, and its write | **absent** | **absent** |
| `compactions` | `compact_boundary` lines | the attempt's own, absent when none | **absent** | **absent** |

Measured by running each on this machine, 2026-09-19. `claude -p` (2.1.278), whose `result` a job's stream ends with, prints its session's totals in `usage` —
the process's own, for a `--resume` too — and in `usage.iterations` the last response alone, which is not the largest: no
peak. `codex exec` (0.154.0) counts `cached_input_tokens` inside `input_tokens`, and a `turn.completed` totals a prompt's
responses: no peak, though its rollout's `token_count` events carry each response's, unread. A class a runner cannot see
is absent, never 0, and a Codex turn whose cache writes are not 0 gives no input count at all, as before.

**How large a session's context got** is `peakContextTokens`: the largest input — the three classes together — any one
of the attempt's responses read. A compaction's summary call writes no response line, and Claude Code writes the context
it summarised on the boundary (`compactMetadata.preTokens`, at or a few thousand past the last response before it on 25
boundaries read), so that counts as one. It is what a task's `contextTokens` caps: the median worker of 2026-09-18
peaked at 173k tokens and the largest at 831k. It does not say a session reached its window: Claude Code compacts well
short of it — at 173,584 and 173,254 tokens under `--autocompact 200000`, and 63k to 84k under 100k (open issue 26) —
and a compaction's context is the peak. So an attempt counts its own compactions, `compactions`, and that is what says it
got there.

**A resumed attempt's numbers are its own**, as its cost is: its classes and its peak are counted over its own lines.
Its first response reads its parent's whole conversation, so its peak starts where its parent ended, and nothing is
taken off it — that is the context it carried. That first response is kept apart, `firstContextTokens` and
`firstCacheWriteTokens`: a continuation whose cache still holds its parent's conversation reads it there and writes only
what is new, and one whose cache missed writes the whole of it again, at twenty times a read — 43 did on 2026-09-18, 200k
to 640k tokens each, and one number hid it for a week. The attempt's writes in all cannot tell them apart: a warm
continuation that grows from 60k to 150k writes some 90k over its responses. The engine records the counts; the reading
is a caller's (`wf`, the board).

**None of it is priced here.** `costUsd` is the harness's own figure; the engine turns no token into a dollar.

`ae show` prints one line per attempt — when it ran, then what it
consumed, naming what was not measured, and its cost to the cent (`<$0.01` under one: `$0.00` would read as free) — and an
attempt still running as `running since <start>`. After the cost, what the attempt read by class and its peak context, each named not measured where its runner could not see it. `ae ls` prints the latest attempt's cost beside its responses, `$3.01 · 12r`:

```
attempt 1  done  09:00:01 → 09:05:00 (4m 59s)  <responses> responses · <calls> tool calls · <in> in · <out> out · $4.87 · read <r> · wrote <w> · uncached <u> · peak <p>
attempt 2  failed  09:05:02 → 09:05:40 (38s)  exit 1  usage not measured
attempt 3  failed (budget)  09:05:41 → 09:05:44 (3s)  exit 1  responses not measured · tool calls not measured · tokens not measured · $0.02
```

Codex's stream is read by the same rule. Tokens are given only when every turn that started completed
with them, and tool calls only while every item in the stream is of a type seen before —
`command_execution` and `file_change` are calls, `agent_message` is not. Nothing is added to
`input_tokens` or `output_tokens`: in every run measured (codex-cli 0.154.0), cached tokens were a part
of the first and reasoning tokens a part of the second. `cache_write_input_tokens` was 0 in all of
them, so whether `input_tokens` counts it is unknown, and a stream where it is not 0 gives no input
count:

```
attempt 1  done  09:00:01 → 09:02:10 (2m 09s)  exit 0  responses not measured · <calls> tool calls · <in> in · <out> out · cost not measured · read <r> · wrote 0 · uncached <u> · peak not measured
```

## Following a session: `transcript`

`logs` flattens a session to lines of text. `transcript` gives the same session's conversation as
events a board can draw — messages, thinking, tool calls and their results — in one shape for every
harness:

```ts
const { events, cursor } = yield* engine.transcript(taskId)   // from the start
const since = yield* engine.transcript(taskId, cursor)        // only what was written after

type TranscriptEvent = {
  id: string                                   // the harness's own; a tool_result carries its call's
  at: string                                   // ISO 8601: the time on the harness's record
  role: 'assistant' | 'user' | 'system'
  kind: 'text' | 'thinking' | 'tool_use' | 'tool_result' | 'system'
  text?: string
  tool?: { name: string; input: unknown }      // on a tool_use
  result?: { text: string; isError: boolean }  // on a tool_result
}
```

**Pull-only, like everything here.** Nothing is pushed and nothing is remembered between reads: the
caller polls with the cursor the last read returned, and something that streams to a browser does that
polling itself (the api, in plan §4 S). The cursor is a byte offset after the last whole line read, and
a hash of the bytes before it. A line still being written waits for the next read. A cursor from a file
that shrank or was replaced — or from an attempt whose session has since changed — reads again from the
start, rather than from the middle of something else, or nothing for ever; so a caller keys what it
holds by `id` and `kind`, and one handed an event it already has has been read from the start.

**A result pairs to its call by `id`**, so the two can fold into one line, and an event is unique by `id`
and `kind` together. A tool result is `user`, as the model receives it. **The closeout is not hidden:**
Claude Code's `StructuredOutput` is a `tool_use` like any other, and Codex's final answer is its last
message. **Times are the record's**, never the read's: a resumed Claude Code session's transcript holds
its parent's conversation with the parent's times, `at` keeps them, and the caller — which knows when
the attempt began — decides what to show.

| harness | read from | what it cannot give |
|---|---|---|
| `claude` | the session's transcript — a job's while it runs, found by the id its stream names first: the raw JSONL the closeout is read from, not `getSessionMessages`, whose messages carry no time | the text of thinking Claude Code wrote empty — three blocks in four, in the transcripts measured — which is a thinking event with no `text` |
| `codex` | the thread's rollout, `$CODEX_HOME/sessions/YYYY/MM/DD/rollout-…-<thread id>.jsonl`, in a walled session's own home while it is there, then the host's, found by the thread id the worker reads off `exec --json` | below |
| a `RunnerOps` brought as its own | its own `transcript`, when it has one | — |

Claude Code's lines are read as it writes them, measured on the 150 transcripts last written on this
machine: one event per content block; a `system` line as a `system` event; a line Claude Code put into
the conversation itself (`isMeta` — "Continue from where you left off.") as `system` too; a subagent's
lines left to its own transcript, as the SDK leaves them; a block of a type not read named, as `logs`
names one. Words said to a session while it works are a `queued_command` attachment: another session's (origin `peer`)
a `system` event, and its own user's — a person typing into it, or a job's next line on its stdin, with no origin at
all (2.1.280) — a `user` text event, as the words that started its turn are.

**Codex, as far as its records allow** (codex-cli 0.154.0, read on the 37 rollouts on this machine, 2026-10-06). A
rollout says most things twice — as the model was given them, and as the thread items Codex itself
shows — and the items are read: the prompt without the instructions and context Codex puts around it,
each command with its exit code, each file change with its status. The model's own call is an `exec`
script that runs commands, and its output said "Script completed" around a command that exited 2, so it
could not say whether a result was an error. What the records do not give, and so is not given:

- **Thinking text.** Reasoning is written encrypted, and every summary was empty: a thinking event with no `text`.
- **When a command began, or one still running.** An item is written once it has completed, so a
  command's `tool_use` and `tool_result` carry that one time, and a command in flight is not there yet.
- **A Claude Code tool name.** A call is named for its item, `CommandExecution` or `FileChange`, not
  `Bash` or `Edit`; its input is the command and its cwd, or the changes.
- **Anything before the worker has the thread id**, and any item of a type not in those rollouts beyond
  a `system` event naming it.

A record the runtime reads — an `event_msg` whose payload is `task_complete` or `item_completed` — is decoded by its
schema in `ROLLOUT` (`src/harness/codex/rollout.ts`) before any of its fields is read; all 428 in those rollouts decode.
An absent field means what it always has; a field there in another shape refuses the `transcript` verb with words that
name the line by its byte offset and the rollout, its kind, its first wrong field and the fix, so a rollout whose format
moved is never read as saying nothing. Any other record passes undecoded.

**Which session is read.** An attempt that has ended — or whose task settled with it open — is read by the
session id the journal recorded, and no harness is asked. An attempt in flight is found by
name when its task's harness can `find` it — for Claude Code, from a job's run file or the holder's own map — and by observing
that harness alone when it cannot, or finds none (below). A harness that cannot be read this time counts as nothing observed
here: a view is read again. A pass, which acts on what it reads, does not count it so (`observeFor`, below). So does a session not started yet: no events, and the cursor asked with (or one from
the start). Neither is a refusal: ask again.

**Refused, with exit code 2** and the fix in the sentence: a task the engine has no record of, a harness
that keeps no conversation this engine can read — a brought `RunnerOps` or a `HarnessSpec` without
`transcript` — whose tasks have `logs`, and, for the engine's own readers (Claude Code's and a
`HarnessSpec`), a cursor none of them gave. **A brought `RunnerOps`'s cursor is its own**: the engine passes it
through as the runner gave it, and hands the runner none of its own. The start a read of no session
returns reaches the runner as no cursor at all.

## Telling a running session something: `say`

`kubectl attach` speaks to a running container and leaves an audit line; `say` is that. It hands a person's
words to the session of a task's attempt in flight, through the task's own harness, and journals them:

```ts
const said = yield* engine.say(taskId, 'Widen the scope to apps/api too.')
// { at: '2026-09-14T16:06:19.851Z', attempt: 1, text: 'Widen the scope to apps/api too.' }
(yield* engine.view(taskId)).state.said   // every one, in the order said
```

```bash
node bin/ae.ts say <id> Widen the scope to apps/api too.   # the words are everything after the id
```

**Why it exists.** A step steered mid-flight by cross-session message left nothing on its run, so its reviewer
could not tell a change a person had authorised from a step overstepping. Now the words are a `said` entry on
the task's journal — `at`, `attempt`, `text`, `after` — in the feed, in `ae show`, and on `state.said`. **`decide` never
reads it**, and a test pins that: what was said to a session is a fact for whoever reviews the work, not a
judgement on it.

**Where the transcript stood.** `after` is the last event of the session's transcript, `{ kind, id }`, read just
before the words are handed over (`transcriptEndOf`, `src/service/transcript-end.ts`), or null when it held none,
its harness keeps none, or the read failed, which never stops the words. Whatever the session writes of them
stands after that event in its own record, so a reader finds their arrival by the transcript's order, never by
comparing `at`, the engine's clock, with the session's times, another process's clock that may read seconds off.

**The words go first, the entry after.** A `said` on the record is words a harness took, and a `say` that
rejects has journalled nothing. The price is a crash window: a process killed between the two has delivered
words and left no trace. The other order leaves a trace of words that may never have been delivered, on a
record whose whole use is to be believed.

**Words said before the session begins are kept.** A task that has started no attempt — queued for a slot, say — has no session to
hand them to, so `say` journals them as a `said` with `ahead: true`, for attempt 1, and answers with that entry. The attempt is spawned
with the filed brief and, after it, `## Said before you started`: each word in a fence, under who said it and when (`briefWithSaid`,
`src/core/said-ahead.ts`). Who said it is `by`, which the caller gives (`engine.say(id, text, { by: 'owner, on laptop' })`),
and `actor`, the caller's own fields for the same, which the runtime keeps as given and never reads; both are journalled on every
`said`. The journal's order keeps them exactly once: the store refuses an `ahead` entry once the attempt's
`starting` entry is there (`AttemptOutOfOrder`, judged inside its own lock or transaction), and `say` then hands the words to the
session. Between that entry and the harness listing the session, `say` looks again every 100 ms, for at most 15 s from the start: 104 ms
at the median and 184 ms at the most, in 40 starts of the stand-in Claude Code. A task stopped before it started has the words on its
journal and no session that read them. A command (`config.command`) reads no brief, so words to one are refused at any time.

**How the words reached a `--bg` session** (until 2026-10-24) was its inbox socket, the one another session's `SendMessage`
reaches; Claude Code told the model they came from another session, so they could approve no prompt, and a session `blocked` on
a prompt queued them unread (`docs/open-issues.md`, issue 16). No session runs so now.

**How the words reach a job.** A job reads its messages on its stdin (`--input-format stream-json`): its worker writes
the brief there as the first user message, keeps stdin open, and writes each word said to it as another, which the job
takes into the turn it is working (M6, measured on 2.1.280). `say` appends the line to the run's inbox,
`runs/claude/<name>.inbox.jsonl`, which the worker only reads — within half a second — so the file has one writer, the
engine's `say`, as the run file has one, the worker. A job reads its stdin until it ends, so the worker ends it at the job's
first `result` line and the job exits; its closeout, its spend cap and what it is denied are as they are under a prompt
(M8–M10, 2.1.280). Words said once the result is out are refused by the runner (`has given its result and reads no more
words`); the job is still `working` until it exits, so the rejection comes with no exit code, and the next tick settles
the task. Claude Code tells the model the words are its user's, sent while it worked, and `transcript` gives them as a
`user` event.

**A worker says no word twice.** How far into the inbox it has written on is on the run file (`inputAt`), written before
each line is: a worker started again on its run file goes on from there, and a run spawned again under the name starts
at the inbox's end as it was then (`input.from`). So a word is written on at most once, never twice. What a worker
started again cannot give its new harness is the words the one before heard, and words appended in the half second
before the result are journalled and never written on (open issue 29).

| harness | how | refused |
|---|---|---|
| `claude`, a job | a user message on the job's stdin, by way of its worker's inbox | none of its own: a job's words need no approval, and its stdin reads a line of any length Claude Code takes. Once it has given its result, rejected (above) |
| `claude`, held attached | a line beside its run file, which its holder hands the session as a user message | none of its own |
| `codex` | — | once it has started: `codex exec` reads its prompt once and takes nothing while it runs |
| a `RunnerOps` brought as its own | its own `say`, when it has one | when it has none |

**Refused, with exit code 2**, nothing sent and nothing journalled, and the fix in the sentence: empty words; a
task the engine has no record of; a harness with no channel, in its own words; what the harness cannot carry; a
task that has settled, or has been asked to stop; one whose attempt has ended; and one whose attempt, past the 15 s it is looked for, its
harness does not list running — `working` or `blocked`, since a session waiting on a person is running, and is told (above). Where
the fix is to continue a session that has ended, the sentence says so: a new task with `resumeFrom`, which is
what `wf retry --message` does. A harness that cannot be read, or words the harness did not take, reject
without an exit code: nothing was said, so ask again.

## A long-lived session: `restartPolicy: 'Always'`

A task is a job by default: its session runs to its end, and the task settles on it. A task filed with
`restartPolicy: 'Always'` is long-lived — a Pod's `restartPolicy`, of which this is the one value taken today: its session
stays open between turns, and only a `stop` ends it. On Claude Code it runs **attached**, in the process that holds this
runtime's sessions (a daemon, *Attached: Claude Code on the Agent SDK, durable by resume*), and nowhere else: with no holder
its spawn is refused, `unstartable`, naming the holder to start (`LONG_LIVED_UNHELD`, `src/harness/claude/code.ts`). The end of
a turn is **idle** (`idleOf`, `SESSION_IDLE`): the pass does nothing, `view` says phase `idle`, and nobody is asked anything. A
restarted engine reads the same off the record and the run file, so the session outlives the process that ticks it. `say`
gives an idle session its next words, and `stop` stops it.

```ts
const id = yield* engine.file({ brief: 'Watch the queue.', cwd, restartPolicy: 'Always' })
// … its turn ends: view(id).phase is 'idle', and the session is still there
yield* engine.say(id, 'Look again.')
yield* engine.stop(id)       // the next passes stop it, record the end `operator`, and settle it stopped
```

**Idle is read off the sighting.** A sighting carries `held`, whether the harness still holds the session's process (a held
session's run file names its holder); an idle session is held, not busy, and waiting on nobody (no `waitingFor`), or quiet. A
wait on a person — a permission prompt, authentication — is still `needs-human`, a busy one is at work, and a session with no
process has ended.

**A process its harness respawns is waited out.** A long-lived session listed live and not held is **respawning**
(`respawning`, `SESSION_RESPAWNING`): the pass does nothing and `view` says phase `restarting`. The engine journals what it saw
before it decides (`sightingFacts`): a `gap` the first time the session is seen with no process, and a `process`, with its pid,
once it is held again. A gap open `RESPAWN_GAP_MS` (two minutes) is a respawn that is not coming (`RESPAWN_OVERDUE`): the
attempt ends `lost`. It was built for Claude Code's own crash loop of a `--bg` session; a held session is taken up by the next
holder instead (*Taken up*, `attached.ts`).

**An end no stop asked for is restarted, after a back-off.** A long-lived session that ends — done, failed, lost, or
stopped from claude.ai — with no `stop` on the record is started again as a new
attempt, `ae/<task>/<n+1>`, resuming the latest session an attempt recorded and told `RESTART_WORDS` instead of the brief
(`restartOf`; with none recorded, it starts on the brief). Its old session, if its harness still holds it, is stopped first
(`PREVIOUS_LIVE`), and nothing starts while its harness cannot be read (`UNREAD`). The wait is a kubelet's
(`RESTART_BACKOFF`, `backoffOf`): 10 s after one end, doubled for each end in a row, at most 300 s; an attempt that ran
600 s counts them again. It is read off the journal's times and `now` alone (`BACKING_OFF`, then `RESTART_DUE`), so a
restarted daemon waits the same; the wait and the 600 s run on the monotonic clock between moments journalled in one boot,
so a stepped wall clock restarts nothing early and holds no restart that is due, and on the wall clock across a reboot.

**Two things end the task.** `ae stop`: it settles `stopped`, and nothing restarts it. And a spawn its harness refused,
which is no end of a session but its absence, and which waiting would not change: the attempt ends `unstartable` and the
task settles `failed` in the refusal's words and the fix (*A spawn that fails*), on its first attempt as on a restart's — a
long-lived Claude Code task filed where nothing holds the sessions among them.
A launch the OS could not make for a short-lived reason is no refusal: its attempt ends `lost` and is restarted.

**Refused, with exit code 2**, nothing journalled: a `restartPolicy` other than `'Always'`; beside it, `holdOpen` (a turn's
end is idle here, not a wait), `deadlineSeconds` (only a stop ends a session that runs) and `closeoutSchema` (a statement would end its
attempt); and, at the engine's `file`, a harness that ends its session with its turn — Codex, a `HarnessSpec`, a remote agent.
The command harness takes `'Always'` too (`keepsOpen`): a long-lived command task is a process, never idle, started again after each
end no stop asked, under the same `RESTART_BACKOFF`, with no session to resume; `stop` settles it `stopped`.
A consumer's own runner is asked only its own `refuses`. Until 2026-10-24 a long-lived Claude Code session ran as `claude --bg`,
filed with `config.background: true`; that field is refused now (`TAKEN_ARGS`), and `upgrade` drops it from an old journal.

## What a session exports: `telemetry` and `labels`

An engine given a collector, `Engine.layer({ root, telemetry: { endpoint } })` (the absolute http(s) URL of an OTLP/HTTP collector,
refused otherwise), tells each spawn where to export, and a harness that can export hands it to its session; an engine given none hands
nothing. A task filed with `labels`, a Pod's `metadata.labels` — at most 16, each a lowercase word to a text of 1 to 256 characters
with no control character — is journalled with them, and each of its sessions says them on its resource beside the key the runtime says
itself, `task`, the task's id (a label `task` is refused). The engine also hands a spawn the W3C trace context of the span the task was
filed in, journalled with it, so a session that reads it joins the trace of whoever filed it.

```ts
const engine = yield* Engine // built with Engine.layer({ root, telemetry: { endpoint: 'http://localhost:4318' } })
yield* engine.file({ brief: 'do it', cwd, labels: { team: 'a' } }) // its sessions' resource: team=a, task=<id>
```

Claude Code is handed its metrics, events and spans over `http/json` (`claudeTelemetryEnv`, `harness/claude/telemetry.ts`): every
session on the Agent SDK in its environment, with `TRACEPARENT` (`attachedOptions`). No process the runtime starts is handed the
engine's own telemetry: OpenTelemetry's variables, the trace context and Claude Code's switches. A task's process inherits none
(*What a task's process inherits*, below), and one that starts no task — a `claude` verb, an admission command, the quota's ask — is
started without them alone (`withoutTelemetry`, `harness/telemetry.ts`). So a `command` or Codex session exports nothing, and a Claude
Code session exports only as its runner tells it.

**What a task's process inherits.** A process started for a task is given an allow list of the engine's environment, never the whole
(`inheritedEnv`, `harness/inherited-env.ts`):

- the basics any program needs: `PATH`, `HOME`, the user, the shell, the locale and time zone, `TMPDIR`, the XDG folders, the proxy
  and the certificates it trusts;
- what its harness signs in by and is found by (`HarnessDeclaration.inherits`): Claude Code's token, folders, provider switches and
  every `ANTHROPIC_` variable; Codex's `CODEX_HOME` and `CODEX_API_KEY`; a `command` has none;
- the names `Engine.layer({ inherits: ['JAVA_HOME'] })` lets through, whatever the harness: carried by the runners, never journalled;
- for a privileged harness alone, where the machine's own sign-ins answer: `SSH_AUTH_SOCK` and `DBUS_SESSION_BUS_ADDRESS`.

The telemetry passes by none of them. What a task names is laid over that: `config.env`, and `config.secretEnv` with its secrets'
values. A secret exported to the engine's process therefore reaches no task by being there. `contracts/inherited-env.contract.ts`
proves the rule, and `test/inherited-env.boundary.test.ts` holds that every road starts by it.

A session's tools' inputs — a command's text, a file's path, an error's words — stay off unless the collector asks for them:
`Engine.layer({ root, telemetry: { endpoint, toolDetails: true } })` (any `toolDetails` but `true` is refused). Claude Code is then handed
`OTEL_LOG_TOOL_DETAILS=1` beside the rest, in the session's environment. Measured on 2.1.293:
it adds `full_command` (Bash) and `file_path` (Read) to each `claude_code.tool` span, an error's text to `claude_code.tool.execution`'s
`error` (its class otherwise), and `tool_parameters`, `tool_input` and `error` to the `tool_decision` and `tool_result` events; without
it no command, path or error text leaves the session.

A session given a secret that the engine's `secrets` marks (`undetailed(name)`) is started without the details, whatever the collector asks:
Claude Code exports them itself, so nothing here could mask a value in them. It exports the rest as before.

## What a secret's value is masked in

A session can print a secret it was given. Each value the engine's `secrets` answered, 8 characters or more, reads `***` in what the
runtime records and serves of that session:

| What | Masked |
|---|---|
| the log and the streams of a detached run, and all that is read from them: closeout, denials, journal, feed | by its worker, as written |
| a detached run's closing statement where its harness writes the file itself, its termination message, why its start failed | by its worker, before it writes the run's end |
| a held session's capture and its asks | by its holder, as written; an answer reaches the session in its own words, or as the person gave it where two choices or two questions read the same once masked |
| `transcript` and `follow` | as served, by the values the task's secrets have then: the harness's file is its own |

A value is found as it was given and as JSON writes it in a string, also where it comes in two writes. Not masked:

- a value shorter than 8 characters, and one encoded, split or reformatted;
- a file the session writes itself, and what was recorded before the mask;
- a value replaced or removed since: a transcript served later says it, and so does what is recorded of a session that goes on (its next
  try or turn, or its take-up) and repeats it, since only the values given at that spawn or take-up are masked. Revoke it where it was issued;
- a job's raw stream file while it writes a message, which holds the text in pieces, a value across two of them; the live view joins them, and
  the pieces go once the run has ended;
- what an engine that holds sessions serves another engine of the store on its own token-guarded port: the engine that reads it masks.

An end of an output that may begin a value waits for the next output, or the run's end, before it is written.

## A harness's quota: `quota`

A subscription has limits of its own — Claude Code's plan, five hours and a week — that no session's spend says. `quota(harness?)`
asks a harness for them, the default harness when none is named, and answers what it said (`HarnessQuota`): the plan's limits, each
with its key, its use in percent and its reset (`windows`), or why there are none — no plan, a sign-in by a token that cannot read the
plan (`token`), a plan the usage service gave nothing for, an answer in a shape the runtime does not read, no harness binary, a
timeout, a process that ended before it answered.

```ts
const q = yield* engine.quota('claude')
if (q.kind === 'windows') for (const l of q.limits) console.log(l.key, l.usedPercentage, l.resetsAt)
```

Claude Code answers it, as `claude`: the ask is the Agent SDK's own usage question, put to the Claude Code the sessions run — the
engine's `claudeExecutable` where it names one, else the `AE_CLAUDE_EXECUTABLE` of the engine's environment, which every Claude Code job inherits,
else `<harnessBin>/claude` where it exists, else the SDK's own bundled CLI, as a job runs it (`quotaExecutable`), never a `claude` on
PATH — with no prompt (`claudeQuota`,
`harness/claude/quota.ts`), so no model is called and no token spent. On a machine with only a release, that is the Claude Code a person
activated in the tools folder (`harnessBin`): a release bundles none. A Claude Code signed in by `CLAUDE_CODE_OAUTH_TOKEN` alone, a token of `claude setup-token`, answers no plan limits
without asking the usage service, and the quota reads it as `token`, not `no-plan` (`docs/harness.md`, *The quota of a token*), carrying
as `heard` the newest `rate_limit_event` the store's sessions received with a model turn, which does say the plan's windows
(`harness/claude/heard.ts`; *The plan's utilization a session hears*), or null while none has. Each call is one ask, one query of its own, and the SDK owns the process: `claudeQuota` closes that query
before it returns, whatever ended it — an answer, the timeout, an interruption — and no `claude` is left behind by the time it does
(`test/quota.boundary.test.ts`). Through the engine the ask runs behind the A2A seam, which an interruption does not cross: a caller
that interrupts `quota()` gets control back at once, and the ask it left ends at its own timeout at the latest (`QUOTA_TIMEOUT_MS`,
15 s), its process with it. Nothing is journalled and nothing kept, so a caller that reads
often keeps the answer itself. A
harness with no quota — Codex, a remote agent, a brought `RunnerOps` — is refused in words (`QuotaRefused`, worded with exit code 2 by `refusalWords`, as `ae` does),
naming the harnesses that have one; so is a harness the engine does not have, and any argument but one name.

## Waiting for a person: `holdOpen`, `answer` and `close`

A task filed with `holdOpen: true` does not settle when an attempt ends. It waits, with nothing running, until a
person answers it or closes it — A2A's `TASK_STATE_INPUT_REQUIRED`, which is what `view` says: phase `input-required`.
An answer is the task's next **turn**: an attempt that continues the session that ended (`--resume`), told the words in
place of the brief. A close settles it `succeeded`, note `closed`. It is how a plan waits at its gate without a process
kept alive for it, and how its next turn keeps the conversation that made the plan.

```ts
const id = yield* engine.file({ brief: 'Draft the plan.', cwd, holdOpen: true, closeoutSchema })
// … it ends: view(id).phase is 'input-required', and its session is let go as any ended attempt's is
yield* engine.answer(id, 'Cut step 3; keep the rest.', { config: { budgetUsd: 2 } })
// { at: '…', text: 'Cut step 3; keep the rest.', config: { budgetUsd: 2 } } — the next tick resumes the session, told that
yield* engine.close(id)      // once it ends again and waits: the next tick settles it succeeded
```

```bash
node bin/ae.ts answer <id> Cut step 3, keep the rest. --budget 2   # the words are everything after the id
node bin/ae.ts close <id>
```

**On the journal.** `filed` carries `holdOpen: true`; an answer is an `input` entry — `at`, `text`, and `config` when
given, the turn's own harness arguments laid over the filing's (`configForTurn`; only `budgetUsd` today, `TURN_ARGS`) — and a close is `closed`. Each attempt folds with the `turn` it belongs to: the number of `input`s journalled before
its `starting`, absent for the first turn, so a journal written before any of this folds and decides as it did. `decide`
reads the three, and nothing else about them: the task waits while its current turn's last attempt ended; an `input`
after it starts the next turn; a `closed` settles it. Level-triggered like the rest — a restarted engine reads the wait,
the answer or the close off the record.

**A turn is one attempt.** `deadlineSeconds` runs from the current turn's attempt, and the budget is the answer's `config` if it gave
one, the filing's if not. So a task may wait on a person for as long as they take — the deadline times work, not reading —
and a turn whose attempt fails, is lost or cannot start settles the task `failed`, noting the turn, as a first turn's does;
nothing is retried within the task. A caller that wants the conversation to go on files a task again with `resumeFrom`: on
Claude Code that holds the failed attempt too, since a job's resume keeps the session's id (M12). A later turn continues only the session that ended the turn before it: where its harness recorded none, an
answer is refused, and one journalled all the same settles the task `failed` rather than start a session cold on it.
Two answers journalled before the next turn starts are told to it both, in order, and the last budget given is its own:
nothing serialises two writers of one journal, so the record says both and the turn reads both. A `stop` settles a
waiting task `stopped`, as it does any other.

**Refused, with exit code 2**, nothing journalled, and the fix in the sentence: empty words; a `config` that is not an object, or gives a turn any key but `budgetUsd`; a budget that is not dollars
above 0, or one the task's harness would not keep (as `file` refuses one: `codex` keeps none); a task the
engine has no record of; one not filed to be held open; one settled, closed or asked to stop; and one that is not waiting —
not started, an attempt running (`say` reaches a running session; `stop` ends it), between attempts, or answered already
and its next turn not begun. An answer, not a close, is refused too where the attempt that ended has no session recorded. The engine's `answer` and `close` (and the bare ones from `agent-runtime`) refuse in the same words, as
`InputRefused`. A close is a verdict on an ended turn, so it is refused while one runs, not queued behind it.

**Through the seam** (stage 2 part 5), the attempt that ended is `TASK_STATE_INPUT_REQUIRED` on `getTask` while the task
waits, its closeout its Artifact, and each turn's attempt is a Task of its own in one context, the session's. A held task is
not yet one A2A Task across its turns. Measured live on Claude Code jobs (M12) and on Codex threads (M13,
open issue 31).

## A session's end, at once: `ended` and `look`

A detached session's end is on its run file as soon as its worker writes it, and the engine takes it at its next pass. Two verbs say
it sooner. Neither decides anything: the run file stays the record, and only `tick` writes an end.

- **The wake.** Once its worker has written the run's last state, it sends one line, the session's name, on a Unix socket under the
  store, `<root>/wake.sock` (`src/harness/detached/wake.ts`). The send is bounded (`WAKE_MS`, 500 ms) and every error is dropped, so a
  worker never waits long on a listener that is gone. A run that was taken away sends nothing, nor does a run file written before
  the `wake` field.
- **`ended()`** (`src/harness/detached/woken.ts`, its refusal `src/harness/detached/ended-refused.ts`, wired by `src/service/ending.ts`) is a `Stream` of the task ids those lines name. The socket opens when the stream runs and closes, its file removed,
  when it ends. One process subscribes per store: a second is refused with `EndedRefused`, as is a root whose socket path is past
  the 108 bytes a Unix socket allows; the refusal names the path. A socket file a killed listener left is taken over.
- **`look()`** (`src/core/engine/look.ts`) reads the sessions the last pass left at work and no others (the memo's `inFlight`), through the harness look the pass
  makes, and answers the tasks whose sessions have ended. It reads no feed and lists no journal, so it costs what the sessions at work
  cost. An engine that has made no pass names none.

A message lost, or sent while nobody listens, costs the next look, never an end.

## What a read asks of the harness: `observe` and `find`

`observe` lists every session a harness has: for Claude Code its jobs' run files and the holder's, as for Codex; until
2026-10-24 it was also `claude agents --all --json`, about a third of a second a call (2.1.271, 231 rows). A pass needs it, since it decides for every
task at once. A person's read needs less, and used to pay the same: every `view` observed, so a board's open stream on a
running step made two such calls a second (its `view` and its `transcript`), and the api's list of runs one for every
step on every poll (plan §4 S2).

So a harness may also answer `find(name)`: the one session running under a name the engine chose, found without
observing every other — which session it is, and nothing of its state. Claude Code's runner reads it off a job's run file, or
the holder's own map for a session held attached. Each read asks only what it needs:

| read | needs | Claude Code asks |
|---|---|---|
| `tick` | every session's state | `observeFor`, once a pass: the run files expected |
| `list()` | every task's phase | `observe`, once |
| `list(ids)` | the phase of those tasks: the api's list of runs, for the runs it has not kept | `observeFor` the last attempt of each in flight among them, once; nothing when none is in flight |
| `unfinished()` | the phase of the tasks not over, no journal opened of a task the store marks settled | as `list(ids)` |
| `view(id)`, attempt in flight | its session's state — working, idle, blocked — and, for a blocked one, what the harness says it waits for | `observeFor` its own sessions |
| `view(id)`, any other task | its phase, and its session's id once an attempt has ended: both on the record | nothing; `find` for a session whose id the record lacks |
| `logs(id)` | the session's id | as `view(id)` |
| `transcript(id)`, attempt in flight | which session it is | `find`; `observe` when no run file names it |
| `transcript(id)`, attempt ended | the id on the record | nothing |
| `say(id)` | its state | `observe` |

`list()` and `list(ids)` answer `{ views, unreadable }`: a task whose journal does not read is left out of `views` and named once in
`unreadable`, with why in the words the pass says it with (`TickReport.unreadable`), so one bad journal costs the tasks that read it and
not the list. Any other failure rejects the call.

A harness may also answer `observeFor(expected)`: `observe`, told the sessions the journal expects it to list — every attempt of every
task the pass folds, by name, with the harness its task was filed on, and of every settled task its memo keeps whose harness listed a
finished session of it on the last pass that looked — and answering at least those. A release the harness refuses is so asked again on
every pass while the session is listed, and a session seen gone is looked for no more. A pass that folds no task a harness
has is no reason for that harness to read its run files, and Claude Code's sessions are each known by a run file of ours: its
`observeFor` lists the jobs and the held sessions, and spawns no process. Nothing is remembered of what a pass did: `expected` is read
off the journal and the last observation, so a session started before a restart is expected on the first pass after it. The composite tells each harness the names
routed to it, as a spawn is routed, and observes a harness without the verb in full.

`observeFor` answers an `Observation`: the sessions it listed (`seen`), and the names expected that it could not read (`unread`). A
harness whose read fails — a directory that cannot be listed, a remote agent that does not answer — leaves every name routed to it
unread, and the composite still merges what the others listed. A name unread is neither there nor gone, and the pass reads it so (since 2026-09-25; before, a failed
read was an empty listing): its attempt is not counted toward `lost` (`UNREAD` in the lifecycle — a person's stop is cut once the deadline
has passed), and a settled task whose finished session was listed stays looked for, so a release the harness refused is asked again on the
next pass that reads it. A harness's `unread` crosses the A2A seam beside its Tasks (`observeSessions`), and each observe that left
something unread is counted (`ObserveCount.unread`, which `wf up --stats` prints). The full `observe`, which views and verbs read, still
reads an unread harness as nothing.

A session left unread alone — a detached run's output or start event that does not decode, while it runs — is
said why, in its harness's words, on the `Observation` that left it so (`unreadWhy`, by name, across the A2A seam too), and on its task's
view (`TaskView.unreadWhy`) by its last attempt, off the pass's look, `list`'s and `view`'s. Rebuilt on every look and kept by none:
the first look that reads the session drops it, and the full `observe` says none. The warning is still logged on every look.

A Claude Code transcript line is decoded where the runtime reads it (`decodeLine`, `harness/claude/lines.ts`): a `user`, `assistant`,
`system` or `attachment` line read as the session's conversation, the `StructuredOutput` call read as its statement and the line after
it, and the `cost-state`, `agent-name`, `compact_boundary` and response lines read as its usage. Only `type`, and `message` on a `user`
or `assistant` line, must be there; a field that is there has the shape the runtime reads. A line that does not decode fails the read
with words naming the transcript, the line, the field, at most 60 characters of what it found, and the fix: the `transcript` verb
refuses, and the refusal is kept while the transcript is unchanged. A line torn mid-write, one that is no JSON object, and a line of a type the reader does not read pass undecoded.

What a Claude Code job prints on the Agent SDK's stream is decoded where the runtime reads it (`printedLinesOf`, `harness/claude/stream.ts`): a `result` line, a
`system` line of subtype `permission_denied` or `init`, and an `assistant` line with its `tool_use` blocks, each by its schema in
`PRINTED`. Every field the readers read may be absent, and an absent one means what it always has; a field that is there has the shape
the runtime reads: a cost or an API time a number of 0 or more, a token count an integer, `permission_denials` a list whose entries name
their tool, a call's id and tool non-empty strings. An output with one such line that does not decode is refused as a whole, in words
naming the line, its kind, the field, at most 60 characters of what it found, and the fix: that session alone is unread while its
process runs and failed once it has ended (`lookOf`, `harness/detached/detached.ts`), never a job that said nothing. Stderr captured
beside it, a line torn mid-write, and a line of any other type or subtype pass undecoded. Measured 2026-10-06 over the store's 2,346
kept captures (2,392 `result`, 962 `permission_denied` and 2,416 `init` lines, 78,605 `tool_use` blocks): none refused, each read as
before.

What a Claude Code job's capture keeps once it has ended is what those readers read, and nothing more of the conversation
(`claudeStreamKept`, `harness/detached/output.ts`): Claude Code keeps the conversation in its own transcript, which `transcript`
reads. Kept whole: a line that is no JSON object (stderr, the worker's words, a torn line). Kept as `PRINTED` decodes it, every field
no reader reads left out: the `result` line (the final answer, usage, cost, the denials and their inputs, never its text), each
`permission_denied` line, and a `system` `init` line (the folder, the model, the version of Claude Code) only where it changes what a
reader reads (`initKept`, proved by `contracts/capture.contract.ts`): the SDK prints one per turn, each listing every tool and command,
so a session of sixteen turns keeps one. A held session's capture (`<name>.out.jsonl`) keeps each line so as it comes. An
`assistant` line is cut to its `tool_use` blocks, each its id, its tool and its input: whole for a call the stream says was denied,
which is the runtime's own fact, kept as it was called; for any other, only the key a reader reads (`READ_INPUT_KEYS`: a command, by
its first word; a skill; a file tool's path). Every other line goes: text and thinking, tool results, partial messages
(`stream_event`), other `system` lines, rate limits. The capture and its stdout kept whole (`.stdout`) are rewritten so at the read that
keeps what was read (`.said`), once the run file says its worker wrote its end, a lease gone not counting, through a file renamed over
each, its times kept, and only when the reader reads the kept text as it read the whole (`keepCapture`, `harness/detached/said.ts`);
stderr is kept whole. Then the run is kept once, as a command's output is: `.stdout` and `.stderr` go, read from there on out of the log
by its order, and a log with an order is never rewritten (`replaceCapture`). So a kept capture says what its whole stream said, field for field, and `SAID_VERSION` (`said.ts`) stays the
readers': the digest of the readers over the corpus kept so is `SAID_DIGEST` (`test/said.test.ts`).

What the runtime can no longer re-read of a capture kept so, and accepts: an assistant's text and thinking, a tool's result or output,
any key of a call's input but the one a reader reads (a command past its first word, unless the call was denied; a file's content, an
edit's strings, a search's pattern), the partial messages (so `follow` of an ended job shows no open block, and `logs` of one shows the
calls, denials, result and stderr, not the assistant's words), a response's own usage, a result's text, an `init` line's session id,
tools and commands, an `init` line that says nothing an earlier one did not, and every `system` line but `init` and
`permission_denied`. A reader that starts reading one of these reads it from Claude Code's transcript, or only from captures written
after `claudeStreamKept` keeps it. What was written before, and what a worker killed before its end left, is reduced once by
`ae compact [--yes]` (`Engine.compact`, `compactSessions` across the A2A seam, `compactRuns` in `harness/detached/compact.ts`): of every
harness that keeps its sessions' streams, it counts, and with `--yes` reduces, the output of each run whose worker has ended (its run
file says so, or says `working` with a pid no longer there), one at a time: a capture cut where the harness keeps less of one, what was
read kept anew under the kept key, then the whole kept once. It leaves and names output at work, in parts, or that no run file names, a
capture its reader refuses or reads otherwise once kept, and a log that is not its two streams; it opens nothing of a run already kept once. Measured 2026-10-15 on the owner's store, a count with nothing written: 4,247 captures (3,388
`.log`, 3.71 GB; 859 `.stdout`, 1.77 GB), 5,475,575,931 bytes before and 143,325,314 after (97.4% less), two left at work, none
refused; 42 s, 844 MiB at most.

A task whose journal names a harness this engine does not have — filed by an engine that had it, a remote agent whose entry was since
refused or removed — is routed to none, never to the fallback: the composite reads its names unread, so an attempt in flight is held,
neither there nor gone, and followed again by an engine that has the harness; a spawn is refused (`unstartable`, in words that name the
harness and the ones the engine has), so nothing starts; and a view of it is read off the record, asking no harness. Before 2026-09-25 it
ran on the first harness: a queued remote task was spawned as a Claude Code job in its workspace, and one at work on the agent was looked
for in Claude Code's listing and ended `lost` (found in review of thin runtime stage 6, part 2, round 3).

What a blocked session waits for is the harness's own word, carried and never judged: a harness that says it (Claude Code's
`--bg` registry printed `waitingFor: 'permission prompt'`; a remote agent's Task says `input-required`), `observe` puts on the sighting, and `view` puts it
on the task as `waitingFor` where the phase is `needs-human`. It is a container's `state.waiting.reason`, not an
enum of the engine's — `decide` never reads it, and a harness that says nothing leaves it unset. The detached
harnesses say nothing and cannot: `ae-worker.ts` writes `working | stopped | done | failed` and never `blocked`,
so a codex session never reaches `needs-human` at all.

Where a session can be reached from a browser or a phone is the view's `bridge`, carried the same way. A Claude Code session filed
with `claude.remoteControl` — a job or a long-lived one, every one of them on the Agent SDK — asks for the bridge to claude.ai on its
`system`/`init` message (`bridgeDue`), through the SDK's `enableRemoteControl`, the one door to that undeclared control request
(`harness/claude/session-bridge.ts`): a long-lived session keeps its claude.ai session past a process and re-attaches it
(`keepSessionOnExit`, `reattach`), a job's closes with it. A held session keeps the bridge's facts on its run file; a job's own process
writes them on a file of its run's own folder (`<name>.own/bridge`), which a look reads — never only in a process's memory. The sighting carries
`{ url }` or `{ url: null, why }` (`bridgeOf`), and the view tells three cases apart (`bridgeOfTask`): a task that asked and is up
carries `{ url }`; one that asked and is not up carries `{ url: null, why }` — not answered yet, refused, an SDK with no such method
(`BRIDGE_ABSENT`), or a session ended; one that did not ask carries none. An absent link is never read as not bridged.

A view of a task with no attempt in flight carries no `usage`: an ended attempt's is on `state.attempts`. Measured on
a loop of twenty reads each against that machine's board (236 tasks), before and after:

| read | before | after |
|---|---|---|
| `view` of a settled task | 320 ms | 0.2 ms |
| `transcript` of a running task, read whole | 334 ms | 14 ms, most of it the transcript |
| `view` of a running task | 323 ms | about the same: it observes |
| `list()` | 339 ms | about the same: it observes |

So the open stream on a running step makes one observe a second, not two, and a list of runs observes only the steps still
running. Every read asks the task's own harness and no other — `view` as `transcript` and `logs` do. Until plan §6 item 27 a
view observed every harness, settled or not.

A settled task is viewed off its record on every harness, since 2026-09-25: its phase is its outcome, and the one thing a
sighting gave it — its session's id — is on the record too, the handle its harness reported when the attempt ended, which
a check's `logs` (its verdict) are read by. Before, a harness that cannot `find` was observed on every view of a task settled
days ago: with 192 runs in the store, a pass of the tick made 183 observes, 171 of them the `check` harness listing about
300 run files each — 52,497 listings and about 1.5 s every 4 s. A pass now observes the `check` harness once, and once
more for each check in flight (`test/io.test.ts`).

A brought `RunnerOps` without `find` is observed as it always was, on its own and no other harness (`test/find.test.ts`).

## Letting a sandboxed Codex step commit

Codex's `workspace-write` sandbox keeps `.git` read-only on purpose — including the real git
directory behind a worktree's `.git` pointer — because a writable `.git/hooks` would let an agent
plant code that runs outside the sandbox the next time anyone runs git. No writable-root flag
changes that: `--add-dir` was tried against a real run and removed ([openai/codex#27418](https://github.com/openai/codex/issues/27418)).

What does work is a Codex **rule** plus **trust**. A repository that ships
`.codex/rules/git-commit.rules`

```
prefix_rule(pattern = ["git", ["add", "commit"]], decision = "allow")
```

lets exactly `git add` and `git commit` run outside the sandbox. `git push`, `git -c … commit` and
`rm -rf .git` do not match and stay inside it. Codex loads a project's rules only when the project is
trusted, and the one configuration measured to let a step commit from a worktree had the repository
**and** the worktree trusted.

So the Codex spec **extends trust and never grants it.** When the directory a task extends trust from
is already trusted in your own `~/.codex/config.toml`, the task's `cwd` is trusted for that run too
(`codex.prepare`). That directory is the task's `config.codex.trustFrom`, written `trustFrom:` in an `ae`
brief; a task that names none is extended no trust, and no git is asked.
A directory you have not trusted gets nothing, because trusting it would also load whatever other
Codex settings it ships — not a decision an engine gets to make for you.

A step that still cannot commit is not stuck. Committing is the workflow layer's job: it commits
what a step leaves behind. The rule is what lets Codex do it itself.

## Which runner: CLI or Agent SDK

**Every Claude Code session runs on the Agent SDK.** `ae`, and `Engine.layer` until its process takes `hold()`, run a Claude Code
task as a job: `query()` in a process of its own (`bin/ae-claude-job.ts`), which the engine's worker detaches, so the session
outlives the engine, and a restart or an upgrade of the daemon never touches it. Once the process holds, a long-lived task runs
attached in it (*Attached*, below), and only a long-lived one: a job keeps its own process. No
environment variable selects another. `sdkRunner()` exists too, but only as a `Layer`: you compose it yourself, and tick in the same
long-lived process that spawned the sessions, because they die with it.

```ts
import { Effect, Layer } from 'effect'
import { Journal, sdkRunner, file, tick } from 'agent-runtime'

const board = Layer.mergeAll(Journal.layer(Journal.filesOps(root)), sdkRunner())
await Effect.runPromise(file({ brief, cwd }).pipe(Effect.provide(board)))
// then, in this same process: tick() on a timer, provided the same `board`
```

The engine does not change between them — only what is true after a crash does. That is the whole
reason `Runner` is a seam and not an import.

| | `'claude'` (a job, or attached) | `sdkRunner()` |
|---|---|---|
| owns the session | a job: **its own process**, detached; attached: **the holder**, durable by resume | **this process** |
| engine dies mid-session | a job runs on, the next tick adopts it; a held session is parked and taken up by the next holder | session dies with it |
| told to stop for a while | a job finishes its call and is held at its next one (*A job's drain*, below) | not wired |
| run state | a run file per session | an in-memory map |
| narrow the tools, a spend cap, MCP servers | `tools`, `disallowedTools`, `budgetUsd`, strict MCP (`attachedOptions`) | not wired: it passes only `model` and `permissionMode` |
| the conversation, one session by its name, telling it something | `transcript`, `find`, `say` | not wired |
| good for | the fleet, long work, unattended | one task in the foreground, with a human watching |

The SDK's `query()` owns a child process and streams from it for the life of the iterator ("The SDK does **not** support detached
or background sessions that outlive the calling process"). So a job's own process is what lets a session outlive the engine, and
the holder's resume is what lets a long-lived one outlive its holder. Until 2026-10-24 that was `claude --bg`, a session Claude Code
itself detached and listed in `claude agents`; and a job could run as `claude -p` (`claude-detached`). Neither runs now.

### The sessions' drain: a job held at its next call, continued within its cap

`Engine.drainSessions({ graceMs })` puts the sessions' drain, one file for the whole store, `sessions-drain/drain.json` (`sessionDrainFile`, `src/core/engine/drain.ts`),
and `drainSessions(null)` lifts it; anything else is refused `DrainRefused`. It is a fact apart from the holder's drain (`drain`), so a
daemon's restart, which puts and lifts that one, never holds or releases a job. Every job's own process reads it on each poll
(`bin/ae-claude-job.ts`): a call in flight finishes, and the next call of the main thread waits at its `PreToolUse` hook, as an
attached session's does under a let-go; a sub-agent's call is never held. The drain has a folder of its own, made before a job starts and
given to a walled job to read, so a pause put or lifted while it runs is seen behind the wall. The job writes what it does in its
run's own folder (`<name>.own/hold`: `calling`, `draining`, `heldBack`), which each look reads into its sighting (`heldBack` on the view).

Past the drain's grace with a call still in flight, or held past `JOB_HOLD_MS` (23 h, under Claude Code's 24 h hook timeout,
`HOOK_HOLD_S`), the job **parks**: `parked` on its hold file with the call it cut, then the SDK's `interrupt()` and the end of its
prompt, so Claude Code saves its total as it leaves. Its end is journalled with `parked` beside it, never as a reason of its own, and
`decide` continues it as the next attempt of the same task — a restart inside one task, never a new try — once the drain is lifted
(`PARK_HELD` while it stands), after the restart's back-off, resumed in its session and told the call that did not finish
(`cutWords`, else `PARKED_WORDS`). It is handed what is left of its turn's cap (`parkedCapLeft`, `src/core/cap.ts`); a park that left
nothing ends failed with `limit: 'budget'` instead, and nothing continues it.

A crash takes the same road only for a job that was held or draining: a job whose worker's lease is gone and that has a session is
read `parked` where its hold file says `heldBack`, `draining` or `parked`, or a sessions' drain stands at the look (`heldSighting`). Any
other crash ends failed as before, for the layer above to judge. Everything here is read off files on each pass, so it survives a
restart of the daemon.

**No pause ends a try by its deadline.** The engine journals `held` the first time it sees an attempt in flight `heldBack`, and
`released` the first time it sees one held without it, for any task, as it journals a `gap` (`sightingFacts`, `src/core/deadline.ts`).
While the attempt is held, or a sessions' drain stands (`Now.drained`), `observe` gives no `DEADLINE_PASSED`; and the deadline counts
again from when the session last went on, as Kubernetes resets a resumed Job's `startTime`: from the latest of the turn's first start,
an attempt's release, and the start of an attempt that continues a parked one (`deadlineFrom`). Three laws of
`contracts/observe.contract.ts` hold it.

**Attached sessions under the sessions' drain.** The drain a person's pause puts holds the attached sessions too, through their holder:
while it stands, the holder holds each session's next main-thread call at its hook, and the session's sighting says `heldBack`, with the
call it stopped after. A call in flight runs on. On each look past the drain's `at` plus its `graceMs`, a session still in a call has
its turn interrupted through the SDK (`Query.interrupt()`), and the holder keeps the cut call on the session's run file. The session
keeps answering under the same session id, with its input open, and its sighting still says `heldBack`. Once a look reads the drain
lifted, the session is told `cutWords(tool)` as words of its own, and it goes on as the same try on the same Claude Code process. If its
holder lets go before the lift, the next holder resumes it told the same words. A put of the drain with the grace it already has keeps
the drain as it stands, so a pass can put it on every tick without moving the `at` its grace counts from. A put with another grace
stamps it anew, so a grace of 0 (`--now`) cuts at once.

### Attached: Claude Code on the Agent SDK, durable by resume

Beside the job, `query()` in the process that holds the engine's attached sessions (`harness/claude/attached.ts`). The process
takes `hold()` in a scope; while it holds, a long-lived `claude` task (`restartPolicy: 'Always'`) spawns attached, and a job still
runs in a process of its own (`withAttached`, `src/harness/claude/code.ts`); any other engine, or the same one before `hold`, refuses
a long-lived one `unstartable`. The Claude Code either road drives is the command `EngineOptions.claudeExecutable` names, else the one
in `EngineOptions.harnessBin`, read at each session's start, else the Agent SDK's own bundled CLI, else the `claude` on PATH
(`claudeExecutableOf`) — a held session is given it here, a job's own process as `AE_CLAUDE_EXECUTABLE`.

The run file is one state machine: its word is read afresh from the file before each write, and `attachedMove` (`src/harness/claude/attached-machine.ts`, proved law by law in `contracts/attached-machine.contract.ts`) says what each event does to it, so `writeRun`, the file's one writer, writes nothing the move refuses. This diagram is the machine's, generated, never drawn: the repository's diagram test (`tools/guards/test/diagrams.test.ts`) fails when it differs, naming the command on its marker.

<!-- diagram:attached:begin — generated, from the repository's root: node -e "import('./packages/agent-runtime/src/harness/claude/attached-machine.ts').then((m) => console.log(m.attachedDiagram()))" -->
```mermaid
stateDiagram-v2
  [*] --> none
  none --> working: a new session started
  working --> idle: a turn ended with nothing owed
  working --> parked: its holder let it go
  working --> completed: it completed
  working --> failed: it failed
  working --> canceled: it was canceled
  idle --> working: a holder took the session up
  idle --> working: words heard, a cut told, or words left unanswered
  idle --> parked: its holder let it go
  idle --> completed: it completed
  idle --> failed: it failed
  idle --> canceled: it was canceled
  parked --> working: a holder took the session up
  parked --> completed: it completed
  parked --> failed: it failed
  parked --> canceled: it was canceled
```
<!-- diagram:attached:end -->

- **Who holds them.** One process: the one whose engine took `hold()`. It spawns, adopts and resumes; another engine reads the
  run files under `<root>/runs/attached/` and writes a stop (`<name>.stop`) or words to say (`<name>.say.jsonl`) beside one, which
  the holder's next look reads; the words a session has heard are counted on its run file (`heard`), so a resume hears none twice.
  A holder is its pid and its start time (`ownerStart`): a pid another process has taken since is a holder gone.
- **What it keeps.** Its run file (state, Claude Code's session id, the process group, the call in flight) and a capture of the
  messages a reader reads, appended as they come: a denial reaches the attempt while it works, and the statement and the usage
  at the result, less what the session it resumed had spent (`carried`, as the job's `resumeCostCarried`). The conversation is Claude Code's own transcript (`transcript`), and a follow of the session reads its whole events from that
  same file, with the cursor `transcript` takes back, beside its state and the pieces of the text it is writing
  (`follow`, `attached-follow.ts`): a follower in the holder's own process, from the moment it joins, or one in another process,
  over the port the hold serves.
- **What the hold serves.** `hold()` answers an address and a bearer token — or `null`, where the engine has no harness configured
  as the literal `'claude'`, as every engine but a holder has not. While it holds, a `node:http` server is bound on `127.0.0.1` at a
  port the machine chooses, speaking A2A's JSON-RPC over a reading surface alone — the card, `GetTask` and `SubscribeToTask` — for
  each such harness and no other: those sessions are the ones this process holds attached, and the only ones a second engine cannot
  read live for itself. Every other method of A2A is refused in the SDK's own error (`a2a/listener.ts`, `a2a/served.ts`). One token is minted per hold, kept `0600` under `<root>/a2a/holder-token`, never printed, and checked on every
  request, the card's read included: without it, or with a wrong one, the answer is HTTP 401. Whoever took the hold hands the
  address, the token and a harness's card to whoever should read it — the runtime writes no file of another layer's. An engine
  given a holder for that harness (`holder: { <harness>: () => ({ card }) }`, refused before it builds for a harness it does not
  run as `'claude'`, and for an entry that is not a function) and a `credentials` that answers for the card's `bearer` scheme
  follows a session of the holder's through the port, and spawns, says, stops and reads every transcript from the files itself, so
  a viewer still reads the conversation with the holder gone (`a2a/holder-follow.ts`).

  The entry is a function, asked at **every** follow of that harness's sessions, and never a card captured when the engine was
  built: a layer above may build its engine once for its whole process — the api does — while a holder's port is ephemeral, so a
  captured card would be whichever holder was up at startup, and a viewer would dial a dead port after any restart of the holder.
  Answering `undefined` means no one holds those sessions now, and that follow reads the files, exactly as an engine given no
  holder at all does; a card it answers that this runtime cannot read is refused at that follow, in words, with nothing dialled.
  The port goes with the scope: the server stops, every open socket is destroyed, and the token's file is forgotten
  (`holderTokenOf` reads it while it is there, for whoever hands a viewer its credentials).
- **The fence.** One translation of a task into a Claude Code session (`attachedOptions`), which a job's own process uses too, each
  fact on the SDK's own
  `Options` where it has one — the servers as `mcpServers` with `strictMcpConfig`, the agent's prompt as `systemPrompt`'s `append`
  on the `claude_code` preset, the context window as `autoCompactWindow` in the one `settings` object — and on `extraArgs` where it
  has none. A call that would ask a person is answered in the holder (`canUseTool`): denied, and written as a denial.
- **Let go.** As the holder's scope closes, new calls wait at their `PreToolUse` hook, it waits within one budget (`LET_GO_MS`) for
  each call in flight, then writes each session `parked` and ends its Claude Code through the SDK — an `interrupt` to a session at
  work, then the end of its input — so Claude Code prints the turn it cut and saves its running total, which the resumed process
  carries on: the attempt's last result is its whole spend, across processes (`docs/harness.md`). What outlives the budget is killed,
  and its spend lost (`docs/open-issues.md`). A call still held at its hook then is never written in flight, nor run.
- **Taken up.** On a look, a holder adopts a session parked, or one whose holder's process is gone: it kills what is left of
  its Claude Code's process group, unless that pid is another process's now (`childStart`), then resumes it under the same id (`--resume=<id>`, no fork), told it was paused, or, after a
  crash, which call did not finish. It is handed what is left of its attempt's spend cap (`--max-budget-usd`, the cap less what the
  attempt spent so far), never the whole cap again; one that has spent it all is not resumed, and ends `failed` with
  `limit: 'budget'`, as a job its cap cut does. A non-holder reads such a session as `working`.
- **The drain.** `drain(pid)` writes a file naming a holder and when it started: its new calls wait until `drain(null)`, so a
  restart can wait for the calls in flight before it signals. A drain naming a process that is gone holds nothing, nor one left
  for a process whose pid a later one was given.

### Why the name is the key

We choose it before the session exists, so a crash cannot lose it. Three cases, one rule:

| crashed after | next tick finds | does |
|---|---|---|
| journalling `starting` | no session named `ae/t/1` | spawns it |
| the spawn call | a session named `ae/t/1` | **adopts it** |
| journalling `spawned` | a session named `ae/t/1` | adopts it |

Verified live: kill the journal entry that records a spawn, restart, tick three times — one
session, adopted, ran to completion. This is Kubernetes adopting an orphaned Pod by label
selector, and it is why no attempt can ever run twice.

## A sign-in's state

The engine holds, in memory, one word for each remote MCP server's sign-in, by server and harness folder (`src/service/mcp-sign-in.ts`):
`none`, `waiting`, or how the last one ended (`connected`, `expired`, `failed`). It moves only by `signInMove`
(`src/service/sign-in-machine.ts`, proved by `contracts/mcp-sign-in.contract.ts`), which the store asks before each write: a sign-in
already waiting is not started again, whichever road it took; only a waiting sign-in's own session or poll settles it; and a sign-out
forgets whatever was held. The runtime declares the words itself and may not import `objects`: the orchestrator holds them equal to the ones
`objects` serves.

<!-- diagram:sign-in:begin — generated, from the repository's root: node -e "import('./packages/agent-runtime/src/service/sign-in-machine.ts').then((m) => console.log(m.signInDiagram()))" -->
```mermaid
stateDiagram-v2
  [*] --> none
  none --> waiting: a sign-in started
  waiting --> connected: its session or poll says connected
  waiting --> failed: its session or poll says failed
  waiting --> expired: its time passed
  waiting --> none: a person signed out
  connected --> waiting: a sign-in started
  connected --> none: a person signed out
  expired --> waiting: a sign-in started
  expired --> none: a person signed out
  failed --> waiting: a sign-in started
  failed --> none: a person signed out
```
<!-- diagram:sign-in:end -->

## Files

Folders by feature, held by path in `test/layout.test.ts`: the two entries alone sit flat in `src/`; `core/` is the
judgement and `core/engine/` its shell; `harness/` is the seam and each harness's driver; `a2a/` alone imports the A2A SDK; `process/` is a leaf every folder may import, reading the machine's processes;
`service/` is the engine as an Effect service, and `cli/` the `ae` command. A folder another folder reads has a face, `index.ts`, and a test
of pure code sits beside it.

| file | what |
|---|---|
| `src/vocabulary.ts` | the vocabulary door's export list, pure: what `agent-runtime/vocabulary` gives |
| `src/testing.ts` | the testing entry's export list: what `agent-runtime/testing` gives a test of a layer above, the engine's stand-in and the wait |
| `src/waits/index.ts` | the wait's face: `until`, `bell` and `WAITED`, as a test of this package and the testing entry read them |
| `src/waits/waits.ts` | the one copy of the wait a test makes on the event it counts, never on a length of time (`until`), the bell its source rings (`bell`) and the bound a waiting test takes (`WAITED`) |
| `src/process/processes.ts` | this user's processes read off `/proc`, each with its start, name, working folder and the variables asked for (`processesNow`), and ended by pid and start, never a pid taken since (`endProcesses`): what the orchestrator's sweep of a finished run's processes reads and ends |
| `src/process/alive.ts` | whether a process is there, as signal 0 finds it (`alive`): it answers, or it is another user's (`EPERM`); the runtime's one copy, a leaf every folder may import |
| `src/index.ts` | the export list of `agent-runtime`, by name, all Effect — the boundary; `decide` is not on it |
| `src/core/session.ts` | a session's state in A2A's names, the end each records and the phase a person reads (`endOf`, `TaskPhase`, `LIVE_PHASE`): read by both `domain.ts` and `lifecycle.ts`, so neither imports the other's values |
| `src/core/domain.ts` | events, `fold`, **`decide`** and what it reads — `lifecycleOf`, `observe` — pure, no I/O, the whole judgement, and the session name read back (`nameParts`) |
| `src/core/state.ts` | the runtime's state of a task and what the machine sees of it, as data (`State`, `Attempt`, `Event`, `Sighting`, `Now`, `Action`): read by `decide` and its contracts, and handed on by `domain.ts` |
| `src/core/name.ts` | the join key a session is named by before it is spawned (`nameFor`), read by `domain.ts` and its contracts |
| `src/core/waiting.ts` | whether a task waits on a person's answer (`waitsForInput`) or on the layer above's word to start its turn (`awaitsAdmission`, `admissionOf`), read by `domain.ts` and its contracts |
| `src/core/attempt-fold.ts` | an event about one attempt written into that attempt's fold (`foldInto`), for `fold`: pure |
| `src/core/cap.ts` | a spend cap handed on, pure: the cap less what was spent (`capLeft`) and whether that is a cap spent whole (`capSpent`), for a holder's take-up of an attached session and for a parked job's continuation, whose cap is its turn's less what the parked attempts it continues spent (`parkedCapLeft`) — asked by the engine and the holder, so `decide` reads no spend |
| `src/core/restart.ts` | how a task restarts inside itself, pure: a long-lived task's back-off, a kubelet's (`RESTART_BACKOFF`, `backoffOf`), and the words a restarted session or a parked job's continuation is told (`RESTART_WORDS`, `PARKED_WORDS`, `cutWords`), re-exported by `domain.ts` |
| `src/core/turn.ts` | a task's turn by pure arithmetic over its fold (`turnOf`): its attempts, the session it continues, its words and its configuration, re-exported by `domain.ts` so `deadline.ts` reads it without a cycle |
| `src/core/verbs.ts` | `verbMove`, the lifecycle's answer to a person's verb: the state the next pass reads, or a refusal naming the verb and the state; pure, proved by `contracts/verbs.contract.ts` |
| `src/core/lifecycle.ts` | the lifecycle as an XState statechart, used as a pure transition function: its states, the edge for each event and the one action it names, the refusal of an event with no edge, and the diagram generated from it |
| `src/core/path.ts` | a task's path through the lifecycle, replayed off its journal (`pathOf`): the state after each entry, the entry's kind and its time, for the `path` verb — pure, a reader's, never a pass's |
| `src/core/event-schema.ts` | every event a runtime has written, as an Effect Schema, former shapes included: `Journal.layer` checks what any store gives back against it before `upgrade`, and fails a task's read with a `JournalError` naming its file, the entry and the field (`entryWords`); a feed entry it refuses is skipped and said (`FeedRefusal`) |
| `src/core/refused.ts` | where a schema refused a value, read off Effect's issue tree by each issue's `_tag` (`refusedIn`): its path, the value Effect kept (`reportInput`), the message the schema declared and what it expected, never Effect's English; what `firstRefusal` words a refusal from, the runtime's copy of objects' |
| `src/core/quote.ts` | how a sentence quotes what it did not write, pure: a value cut to 60 characters, another party's address, status text or words to 200, the cut marked `…` (`quote`), and a long list shown by its first three and how many more (`firstOf`) |
| `src/core/memory.ts` | a memory limit read off its Kubernetes quantity (`memoryBytesOf`), the words for one it cannot read (`memoryQuantityRefusal`), and the bytes of a whole amount of a unit (`quantityBytes`, proved by `contracts/memory.contract.ts`) |
| `src/core/model.ts` | the runtime's model as Effect Schemas, a declaration nothing reads through yet (`docs/model.md`): its ids (`TaskId`, by `taskIdRefusal`; `AttemptNumber`; the harness's `SessionId`), its entities, the task's invariant (its attempts number from 1 with no gap) and its diagram (`runtimeModelDiagram`) |
| `src/core/brand.ts` | an id of the model in its two forms, from Effect's `Brand` (`brandedId`, `brandedCount`, `foreignId`): checked on create, nominal on read |
| `src/core/er.ts` | a model's entity-relation diagram, drawn from its schemas (`erDiagram`): a block per entity, then each relation, as Mermaid reads them — pure |
| `src/core/output-page.ts` | a page of a stream cut from one window of its bytes, pure (`outputPageIn`): which bytes it takes of those kept (`outputWindowOf`, proved by `contracts/output-window.contract.ts`), which lines it holds (`outputPageCut`, proved by `contracts/output-page.contract.ts`), which attempts of a long-lived task keep theirs (`outputKept`), and what it asks refused (`outputPageRefusal`) |
| `src/core/output-part.ts` | where the output of a long-lived run is cut into parts (`outputPartCut`, proved by `contracts/output-part-cut.contract.ts`), and the shipped sizes (`OUTPUT_BOUNDS`) |
| `src/core/own.ts` | a dictionary read that names its miss (`own`): the value a record holds under a key as its own, or `undefined`, a prototype's key included — pure |
| `src/core/text.ts` | the text before a separator, or the whole of it (`firstPiece`): `split(separator)[0]`, typed as the string it always is — pure |
| `src/core/due.ts` | how long until the engine's next move by its own clock, pure (`dueIn`, proved by `contracts/due.contract.ts`): each duration `observe` judges (a deadline, the grace window, a respawn's gap, a restart's backoff) as a clock, and the soonest that counts, which a pass reports as `TickReport.dueInMs` |
| `src/core/clock.ts` | how a duration the runtime decides on is measured, pure (`elapsedMs`): on the monotonic clock when both moments were read in one boot, on the wall clock otherwise |
| `src/core/labels.ts` | a task's labels, a Pod's `metadata.labels`: what the runtime refuses of them (`labelsRefusalOf`), and the key it says itself beside them, the task's id (`TASK_LABEL`) |
| `src/core/index.ts` | the face of `core/`: what the other folders and the entries take of it; nothing of `core/engine/` |
| `src/core/engine/engine.ts` | applies one decision, then the pass over every task |
| `src/core/engine/reconcile-refusal.ts` | what `reconcile` and `settleTask` refuse past the task and the observation (`ReconcileRefused`) |
| `src/core/engine/counted.ts` | what a long-lived attempt in flight has consumed so far, journalled as it grows (`counted`), off the pass's sighting |
| `src/core/engine/denied.ts` | what the harness denied an attempt in flight, each call journalled once as the sighting names it (`denied`) |
| `src/core/engine/image.ts` | the code an attempt in flight runs on and its harness's version, journalled whenever its sighting says other than the record (`image`, `imageFacts`) |
| `src/core/engine/noted.ts` | what a task's sighting says of its attempt in flight, gathered for the record before `decide` reads the fold (`notedOf`) |
| `src/core/engine/filing.ts` | filing a task, admitting, stopping, answering and closing it, each with what it refuses (`refusalOf`): a fact journalled for the pass to act on |
| `src/core/engine/verb-refusal.ts` | the words of a refused person's verb, one row for each lifecycle state (`REFUSED_IN`), read by `stop-refusal.ts` and `filing.ts` |
| `src/core/engine/stop-refusal.ts` | why a stop is refused (`stopRefusalOf`, `StopRefused`), read by `requestStop` and its contract, and handed on by `filing.ts` |
| `src/core/engine/append-refusal.ts` | the Task door's rules for one append, pure and proved (`contracts/journal.contract.ts`): a task filed once, under an id a file can be named by, written to only once filed, and started at `attempts.length + 1` |
| `src/core/engine/append-refusals.ts` | why the Task door refuses an append, a list and its word (`APPEND_REFUSALS`, `AppendRefusalReason`), read by the door and its contract |
| `src/core/engine/stamped.ts` | the moment an entry is journalled (`stamped`), on the wall clock and the monotonic one, and a spawn's entry stamped with it |
| `src/core/engine/journal.ts` | append-only JSONL per task, plus the board-wide feed; `upgrade`, which reads a line written before an event's shape changed in today's, whoever's store it is — nothing on disk is rewritten |
| `src/core/engine/feed-bound.ts` | when the files store's head is due to rotate by size, and the floor a rotation keeps its history from (`feedBound`, proved by `contracts/feed-bound.contract.ts`) |
| `src/core/engine/feed.ts` | the files store's feed: read from a cursor that keeps its place (`readFeed`), rotated by size (`FEED_FILE_BYTES`) and so a forgotten task's lines go (`rotateFeed`: a head with its first cursor, `feed.jsonl`, and the lines before it kept in `feed.sealed.jsonl`), and every append and rotation one at a time under `feed.lock` (`withFeedLock`, `FEED_LOCK_WAIT_MS`) |
| `src/core/engine/bodies.ts` | a journal's long texts kept once, as bodies named by the sha256 of their text (`BodyOps`, `<root>/bodies/<ref>`): an entry cut into its stored shape (`split`), read back whole and checked against its name (`resolver`), and the references an entry holds (`refsOf`); the texts it reads back are kept in one cache of `BODY_CACHE_BYTES`, least-recently-used, by content, never by task |
| `src/core/engine/sweep.ts` | removing a body nothing names, the one way a body goes (`sweep`, `removeBody`): every journal and the feed read for its references, a day's grace for a put whose line is on its way |
| `src/core/engine/kept.ts` | what the store keeps of each task, measured (`journalsKept`): its journal and the bodies it is first to name, in bytes on disk (`diskBytesOf`), and the sessions its journal names, run or continued, read off the stored entries so no body is read |
| `src/core/engine/memo.ts` | the settled tasks an engine's passes may skip until the feed names them, and the cursor into the feed: a cache of `fold`, started by a fresh engine from the store's settled marks, folding every task it holds none of |
| `src/core/engine/settled-mark.ts` | the settled marks: what a store keeps of a settled task so a fresh engine's first pass skips it (`markOf`, `markDivergence`, the files store's `settled.jsonl`; `forget` rewrites it without the forgotten tasks) |
| `src/core/engine/now.ts` | now on both clocks (`instantNow`): `Date.now()`, and `process.hrtime` under the boot's id read from `/proc/sys/kernel/random/boot_id`, with no monotonic reading where there is none |
| `src/core/engine/tally.ts` | what the runtime's own reads and spawns have cost the process, as running totals (`Engine.io()`): a thin wrapper around its readers and `sh`, not a syscall tracer |
| `src/core/engine/index.ts` | the face of `core/engine/`: the engine's verbs, journal, memo and tally, as the face takes them |
| `src/harness/seam.ts` | the compute seam — `spawn`/`observe`/`stop`/`logs`, and the optional `find`, `release`, `transcript`, `say`, `forget`, `kept`, `recordsIn` and `removeRecords` — the `Runner` service, the free harness `testOps`, and `composite`: dispatch by harness, merge what they all see |
| `src/harness/origin-kinds.ts` | where a transcript event came from, a list and its word (`ORIGIN_KINDS`, `TranscriptOriginKind`), read by the seam and its contract |
| `src/harness/forget.ts` | what every harness's `forget` and `kept` share (`forgetFiles`, `keptOf`): the files it keeps of a session, removed whole whatever modes the session left (`removeWhole`) or, dry, listed, what it leaves that is not its own, and the same files named for a measure |
| `src/harness/records.ts` | whose folder a harness's record of a session is in, by its real path (`recordPlace`, proved by `contracts/record-fate.contract.ts`), and where a harness says it keeps them (`RecordsLayout`) |
| `src/harness/error.ts` | `RunnerError`, the one error a harness fails with, beneath the seam and every runner, whichever verb it was asked |
| `src/harness/args.ts` | a task's harness arguments, `HarnessArgs`: the adapter's configuration, carried as one `config`, and the checks every harness shares of it (`argsRefusalOf`), asked through every `Runner` |
| `src/harness/reach.ts` | what a harness's fence words reach, `fenceReach`: each word's rank, the one a task naming none runs in, the held and unasking modes, the word of the mode a model may drop, the words that refuse what no allow rule reaches and the tools that need none; and `unruledIn`, the first character of a path its permission rules cannot carry |
| `src/harness/choices.ts` | the words each default harness takes per key of a task's config, `HARNESS_CHOICES`: its efforts, its permission modes or its sandboxes, the lists `configRefusal` judges by |
| `src/harness/config-folders.ts` | the folders a harness reads as its own configuration inside a folder it is given to read, `CONFIG_FOLDERS`, and the first a path passes through, `configFolderIn`: pure, for a caller that puts files into a mounted folder |
| `src/harness/image.ts` | the code a runner's process runs, `IMAGE`: the real folder of this package, a Pod's container image, written on a session's run file and recorded on its attempt |
| `src/harness/mounts.ts` | a task's mounts, `Mount`: the folders beyond its `cwd` a session may reach, each read-only or writable, and the check of their shape every harness shares (`mountsRefusalOf`) |
| `src/harness/admission.ts` | a task's admission, `Admission`: the command run before each call to the tools it names, the call it reads and the answer it gives (`AdmissionCall`, `AdmissionAnswer`), and the check of its shape every harness shares (`admissionRefusalOf`) |
| `src/harness/settings.ts` | a harness's own project configuration in a directory, as a session started there gets it: `projectAllows`, the allow rules it grants, `[]` where the file is absent or names none and `undefined` for a harness that reads none |
| `src/harness/harness-homes.ts` | where each harness keeps its user's own folder (`harnessHomes`): where its variable moves it, else under the home; the person's, which a scan of the disk leaves out |
| `src/harness/user-agents.ts` | where each harness keeps its user's own agent files (`userAgentFolders`): Claude Code's `agents` in its config folder, which the store lists to copy into its library |
| `src/harness/trust.ts` | a harness's trust of a folder, off the harness's own file: whether it is given (`trustedFolder`), what it is in a person's words (`folderTrust`), the act of giving it (`trustFolder`) and of taking it back from a folder Nemia made and every folder inside it (`untrustFolder`, refused for the home directory or a folder holding it), each `undefined` for a harness that keeps no trust |
| `src/harness/secret-env.ts` | the secrets a task names in `config.secretEnv`: what the engine's `secrets` answered for each (`secretEnvOf`, proved by `contracts/secret-env.contract.ts`) the asking that lays the values on a request (`secretsGiven`), at a take-up of a held session too, and the runner that asks at every spawn (`secreted`); and those a local MCP server names, handed to a job in its environment (`mcpSecretsHanded`), taken out of it (`mcpSecretsTaken`) and laid on that server (`withServerSecrets`); the values to mask, a request's (`secretValuesOf`) or a task's now (`secretValuesNow`) |
| `src/harness/secret-mask.ts` | the mask over a secret's value: what is looked for (`masksOf`), over bytes or a text that come in pieces (`byteMask`, `textMask`), a whole text (`maskedText`) and a JSON value (`maskedJson`); what passes, waits or is masked is `maskCut`'s, proved by `contracts/mask-cut.contract.ts`. Plain, for the worker |
| `src/harness/telemetry.ts` | where an engine's sessions export (`Telemetry`), the runner that tells each spawn (`telemetered`), the trace context of the span that filed a task (`traceparentOf`), and the telemetry's variables, which no child inherits from the engine's process (`withoutTelemetry`) |
| `src/harness/inherited-env.ts` | what a process started for a task inherits of the engine's environment (`inheritedEnv`): the basics, its harness's own names, those let through and, on the host, where the machine's sign-ins answer; proved by `contracts/inherited-env.contract.ts` |
| `src/harness/mcp.ts` | a task's MCP servers: what is refused, the configs written, and Claude Code's flags for them; for Codex, the server names its config already has and a task's servers as its `mcp_servers` table |
| `src/harness/mcp-transports.ts` | the transports of an MCP server, a list and its word (`MCP_TRANSPORTS`, `McpTransport`), read by `mcp.ts` and its contract |
| `src/harness/mcp-state.ts` | the state of each server a caller hands — connected, needs-auth, failed, pending, disabled — read in one short-lived Claude Code session (`mcpServersRead`), with a look that failed and a state word this runtime does not know both answering unread |
| `src/harness/mcp-callback.ts` | whether a pasted address completes a waiting MCP sign-in (`callbackRefusal`, proved by `contracts/mcp-callback.contract.ts`): read by `new URL` (`pastedOf`) and compared with the redirect the sign-in asked for, before the held session is handed it |
| `src/harness/claude/login.ts` | Claude Code's own account sign-in through the SDK: `claudeLoginCodeOf` (proved by `contracts/claude-login-code.contract.ts`) and `claudeLogin`, a held session asked `claudeAuthenticate`, handed the code, awaited on `claudeOAuthWaitForCompletion` |
| `src/harness/mcp-sign-in.ts` | a remote server signed in to and out of by the browser on Claude Code: a held session asked `mcpAuthenticate` and watched until `connected` (or handed a pasted callback, `submit`), and the sign-in cleared by an add, then `claude mcp remove --scope local`; no client secret is stored |
| `src/harness/mcp-device.ts` | a remote server signed in to by a code (RFC 8628): its provider's metadata read to choose the road (`routeOf`), the code asked (`deviceCodeOf`), the poll (`pollOnce`) and the refresh (`refreshOnce`), each with the client id alone; its three decisions are proved by `contracts/mcp-device.contract.ts` |
| `src/harness/mcp-token.ts` | the tokens of the servers signed in to by a code, one 0600 record each under the engine's root, which no session is given: the host's refresh of one, under a lock when due (`heldToken`), the `token.json` derived from it for the sessions, and the runner wrapper `tokened` that refreshes what is due before a spawn and hands it those files' paths on `SpawnRequest.mcpTokenFiles`, laid as each server's `headersHelper` (`withTokenHelpers`); the lock's decision is proved by `contracts/mcp-token.contract.ts` |
| `src/harness/mcp-handed.ts` | what a session is handed of a held token, `token.json` alone in a folder of its own (`handedFileOf`), and its reading by the helper, which writes nothing, asks no provider and waits while the host refreshes (`tokenHanded`); what it does with what it read, `tokenHandOf`, is proved by `contracts/mcp-token.contract.ts` |
| `src/harness/handed.ts` | the copy of a harness's sign-in a walled session reads, kept fresh whatever the harness: brought up to date (`settled`, `synced`), one refresh at a time, and the watch of the harness's own file (`signInWatch`); what a copy needs, `handedStepOf`, is proved by `contracts/handed.contract.ts` |
| `src/harness/taken.ts` | the conversation of a session that ran under a folder of its own, taken back into the host's (`recordsTakenBy`, `takenBackBy`); what becomes of the record, `recordTaken`, is proved by `contracts/record-taken.contract.ts` |
| `src/harness/transcript.ts` | the one transcript reader behind every harness's `transcript`, and its cursor |
| `src/harness/sdk.ts` | the same four verbs on the Agent SDK, with the tradeoff written down |
| `src/harness/index.ts` | the face of the seam, as the A2A seam and the face take it; `core/` imports `seam.ts` and `args.ts` by their own path |
| `src/harness/claude/folder.ts` | a task's harness folder as Claude Code reads it (`claudeFolderEnv`: `CLAUDE_CONFIG_DIR` the folder, `CLAUDE_SECURESTORAGE_CONFIG_DIR` the engine's own store, or a walled session's copy of the login; the session's own folder where it is walled, the task's else), made ready before an unwalled session (`claudeFolderPrepared`: its `.claude.json` seeded, the sign-in cache entries of servers whose token is held taken out), and the variable that names a walled session's temp folder to it on macOS (`claudeTempEnv`: `CLAUDE_CODE_TMPDIR`): what keeps one factory's servers' sign-in memory apart from another's |
| `src/harness/claude/trust.ts` | Claude Code's trust of a folder in its `.claude.json` (`claudeConfigFile`, in `CLAUDE_CONFIG_DIR` when set): read by `claudeTrusts`, one key set by `claudeTrust`, and the keys at or under a folder removed by `claudeUntrust` (which keys go: `claudeKeyUnder`, proved by `contracts/trust-taken-back.contract.ts`), each keeping every other key and a write that lands meanwhile; the runtime's own folder made to trust what the engine's file does and no more by `claudeTrustFollowed`, and a walled session's own given the accepted trust alone by `claudeTrustGiven` |
| `src/harness/claude/taken.ts` | a walled session's own config folder: made ready on the host with the trust and the conversation it resumes (`claudeFolderReady`), and its conversation taken back once nothing of it runs, the folder then removed (`recordsTaken`, `claudeTakenBack`, by `harness/taken.ts`) |
| `src/harness/claude/code.ts` | Claude Code as the engine runs it by default: every session on the Agent SDK: a task as a job on its own process (`claudeJobSpec`, the bin), holder or not, and a long-lived one attached (`withAttached`), refused `unstartable` with no holder (`LONG_LIVED_UNHELD`); a job's bridge file and hold file read into its sighting (`heldSighting`) |
| `src/harness/claude/job-hold.ts` | what a held session and a held job share: the hook's hold, a sub-agent's call, the calls in flight, and the job's own hold file (`readJobHold`, `writeJobHold`), beside the store's sessions' drain (`src/core/engine/drain.ts`) |
| `src/harness/claude/job-hooks.ts` | a job's hold at its hooks (`jobHoldOf`): its `PreToolUse` hook holding a new main-thread call while the drain stands and cutting one that comes once it has parked, its `PostToolUse` hooks, and the look `bin/ae-claude-job.ts` runs every poll |
| `src/harness/claude/unchecked.ts` | why a call Claude Code refused was judged by nobody, from the word its result gives the refusal (`uncheckedAfter`, proved by `contracts/unchecked.contract.ts`): what `Denial.unchecked` holds |
| `src/harness/claude/job-env.ts` | the environment a session run to its end is given, a job's or an attached one's (`CLAUDE_JOB_ENV`) |
| `src/harness/claude/attached.ts` | Claude Code attached on the Agent SDK (`attachedSessions`): the holder's `hold`, adoption and resume, and the runner's verbs over the run files |
| `src/harness/claude/session-bridge.ts` | the claude.ai bridge of an attached session, behind one door: the SDK's undeclared `enableRemoteControl` read off the `query()` object, its answer decoded, and refused in words where it is absent |
| `src/harness/claude/startup-failure.ts` | why Claude Code refused a session its start, from its result's `startup_failure_reason` (`startupRefusalOf`): the updated Consumer Terms in words that say what to do, any other reason in Claude Code's word and text; a job ends with it on stderr |
| `src/harness/claude/code-mode.ts` | Code Mode's start check over a session's messages: the refusal Claude Code says before `init` (`code-mode-opt-in`), or its notice that a continued session goes on without Code Mode, judged for a task that asked (`codeModeStartOf`), handed to the job and the held session |
| `src/harness/claude/attached-session.ts` | one attached session over `query()`: its input, its hooks for the call in flight and the drain, `canUseTool`, its capture |
| `src/harness/claude/permission.ts` | a call Claude Code would prompt for, held as an ask (`permissionAskOf`) and the person's answer turned into `canUseTool`'s result (`permissionAnswered`), with the rules an always allow keeps (`rulesSaved`), proved by `contracts/permission.contract.ts` |
| `src/harness/claude/permission-words.ts` | the words a permission ask is shown in and answered by, and the command a shell call was typed with (`commandOf`), read by `permission.ts` and its contract |
| `src/harness/claude/attached-follow.ts` | an attached session followed live (`pushesOf`): the fan-out its message loop feeds, what each follower is said — its state, its text as it is written, its transcript's events with their cursor — and when a follow ends |
| `src/harness/claude/attached-file.ts` | the store of an attached session's run file (its one writer, `writeRun`, which leaves the secrets' values out), its stop, the drain, and the two notes a resumed session is told |
| `src/harness/claude/attached-machine.ts` | the run file's machine: its words, `attachedMove`, the tables over the words, and its diagram |
| `src/harness/claude/session-options.ts` | a task as the SDK's `Options` (`attachedOptions`): the job's fence, folders, servers, model, budget and schema |
| `src/harness/claude/sign-in.ts` | whether this machine's Claude Code is signed in, asked before a job's spawn: `claude auth status` run bounded by `CLAUDE_SIGN_IN_MS` (`claudeSignedOutRefusal`), its answer judged by `claudeSignInOf` |
| `src/harness/claude/models.ts` | Claude Code's models (`claudeModels`): the Agent SDK's `supportedModels()` put with no prompt, its rows read by `listedOf` into models by canonical id, each with its aliases, whether it keeps `auto` and its effort levels |
| `src/harness/claude/store.ts` | Claude Code's own credentials file, read and never written: the login and each server's browser sign-in by its key (`claudeStored`, `mcpKeyOf`), of a refresh token only whether there is one |
| `src/harness/claude/handed.ts` | what a walled Claude Code session is handed of those sign-ins (`withClaudeHanded`): copies with no refresh token, alone in folders it may only read, refreshed by Claude Code outside the wall and synced as its file changes (`claudeSynced`, `claudeWatch`); and the config folder of its own it runs under; the rest by `harness/handed.ts` |
| `src/harness/claude/quota.ts` | Claude Code's quota (`claudeQuota`): the Agent SDK's usage question put to the Claude Code the sessions run (`quotaExecutable`) with no prompt, and its answer read (`quotaOfUsage`) or its refusal (`quotaOfRefusal`) |
| `src/harness/claude/heard.ts` | the plan's utilization as the sessions heard it: the newest `rate_limit_event` any session of the store received, decoded (`heardOf`), kept in one file of the store (`claudeHeardFile`, `keepHeard`) by a held session, copied there from each job's own by the runner's look (`heardCopied`), the newest alone (`heardTaken`, proved by `contracts/heard-taken.contract.ts`), and read (`readHeard`) onto a token's quota |
| `src/harness/claude/lines.ts` | the transcript lines the runtime reads (`LINES`), each decoded where it is read, and why a line is refused |
| `src/harness/claude/stream.ts` | the lines of a Claude Code job's stream the runtime reads (`PRINTED`), decoded, and why an output is refused |
| `src/harness/claude/transcript.ts` | a Claude Code session's transcript: where it is (the session's own folder, then the host's, then the engine's), its closeout, its lines as events, and its usage and cost |
| `src/harness/claude/admission.ts` | admission as Claude Code runs it: a `PreToolUse` hook merged into `--settings` (`admittedFlags`), and the adapter `ae admission` runs (`admitCall`, `admissionHook`), which `bin/ae.ts` loads alone, before any engine |
| `src/harness/claude/memory.ts` | auto-memory off in every session the runtime starts: the setting (`AUTO_MEMORY_OFF`) merged into the settings a task gives, for the SDK (`memorylessSettings`) |
| `src/harness/claude/retention.ts` | how long a session in a folder handed to it is told to keep its transcripts (`keptTranscripts`), so `removeRecords` is the one that removes them; nothing in the user's own folder |
| `src/harness/claude/telemetry.ts` | a session's telemetry as Claude Code reads it: its variables, its tools' details only when asked, in every session's environment on the Agent SDK (`claudeTelemetryEnv`) |
| `src/harness/claude/pictures.ts` | the pictures a session is shown in its first message (`config.pictures`): each read into an image block beside the brief (`pictureBlocks`, `openingOf`), none on a resumed session, and one that does not read a refusal before the attempt starts (`PictureUnread`) |
| `src/harness/claude/vocabulary.ts` | Claude Code's modes, their ranks, efforts and context windows, the models it drops `auto` on, and what it refuses to be asked for |
| `src/harness/claude/index.ts` | the face of `harness/claude/`, as the face takes it |
| `src/harness/claude/rules.ts` | Claude Code's permission matching (`toolOf`, `bashCovers`, `denyingRule`, deny before ask before allow) and the tool sets measured on it, as `CLAUDE_RULES`, `CLAUDE_DECLARATION.rules` |
| `src/harness/cgroup.ts` | a session's scope held by the host: the scope of systemd's user manager its process tree runs in, under a memory limit where it has one (`scopeArgv`), the probe that says why a host cannot make one (`scopeRefusal`), the cgroup a process sits in (`cgroupNow`), what a cgroup's files say of its memory (`cgroupMemoryOf`), which recorded scope may be ended (`scopeToEnd`), what it still holds (`scopeLeftIn`, `scopeLeft`) and its end (`endScopeIn`) |
| `src/harness/host.ts` | the host backend (`hostBackend`): the scope a spawn asks for, every session's where the host makes one, its limit's bytes where it has one, and the argv before its command, or the words that say what to set |
| `src/harness/wall-backend.ts` | the wall backend (`wallBackend`): the harness process inside bubblewrap (Linux, WSL2: the machine's own, else the release's copy, `bwrapOf`) or Seatbelt (macOS), what it renders (`bwrapArgvOf`, `seatbeltProfileOf`) and the probe that says what to install (`wallNow`, in a child of its own); it grants a session its login's copy to read and a temp folder of its own, and keeps from it the folders `denied` names at each start; `src/harness/wall.ts` is its decision (`wallOf`), and `src/harness/wall-holds.ts` the path test both share |
| `src/harness/writes-only.ts` | one command of the host's that reads all of the disk and writes only the paths it is given (`writesOnly`), by the same bubblewrap or Seatbelt: no session's wall, and no backend |
| `src/harness/session-temp.ts` | a walled session's own temp folder on macOS, inside the user's: its path, worked out from the store and the session's name (`sessionTempOf`), its making anew as the session starts (`sessionTempMade`) and its removal (`sessionTempGone`) |
| `src/harness/chosen-backend.ts` | the backend every start asks (`chosenBackend`): the wall where the machine can wall, else the host where the layer above lets the session run bare (`EngineOptions.wall.bare`), else a refusal with the commands (`startsOn`, proved) |
| `src/harness/backend.ts` | where a session runs, the seam (`Backend`, `placementOf`, `wallsOf`): what a start asks of it, and what it enforces or refuses (`docs/backends.md`) |
| `src/harness/claude/scope-fallback.ts` | a held session's Claude Code started behind an unlimited scope's argv, or bare where the scope is refused after the probe passed (`scopedOrBare`) |
| `src/harness/command/command.ts` | a process as a harness: the program a task's `config.command` names, its `env` and `niceness`, its streams kept whole, and what it refuses |
| `src/harness/codex/codex.ts` | Codex through `codex exec`: the trust it is extended, and its spec |
| `src/harness/codex/folder.ts` | the host's Codex home, its sign-in file's name, and the setting that has Codex read that file alone |
| `src/harness/codex/program.ts` | what a walled session reads of the host's Codex home where its program lies there: the program's release alone (`codexProgramReads`) |
| `src/harness/codex/handed.ts` | the copy of Codex's sign-in a walled session reads, with no refresh token (`codexSignInCopy`; what it carries, `codexCopyOf`, is proved by `contracts/codex-copied.contract.ts`), and its renewal by the host's Codex |
| `src/harness/codex/home.ts` | the home of a walled Codex session's own: made ready on the host (`codexHomeReady`), and its rollout taken back once nothing of it runs (`codexRecordsTaken`) |
| `src/harness/codex/vocabulary.ts` | Codex's sandboxes, narrowest first, its efforts and its default sandbox, with no I/O |
| `src/harness/codex/stream.ts` | what a Codex session prints under `exec --json`: each event the runtime reads decoded by `CodexEventSchema`, a stream that does not decode refused, its usage, and what a follow reads of it (`codexPartials`: no pieces of text, its lines decoded) |
| `src/harness/codex/rollout.ts` | the Codex rollout records the runtime reads, each decoded by its schema in `ROLLOUT`, a record that does not decode refused |
| `src/harness/codex/transcript.ts` | a Codex thread's rollout: where it is, and its records as events |
| `src/harness/detached/start-worker.ts` | how a detached run's worker is started: what its request must hold before a run file is written (`startable`: a folder, a limit the host can hold) and the worker launched, in its scope where the host makes one, an unlimited run handed the scope's argv to fall back bare where it is refused (`startWorker`) |
| `src/harness/detached/detached.ts` | a runner for any harness that runs a prompt and exits: `HarnessSpec`, the detached worker's run files, the lease, the four verbs over them and `release`, `stopRunOf` the stop both take, and `output`, a stream kept whole |
| `src/harness/detached/records.ts` | a detached runner's `forget`, `kept`, `recordsIn` and `removeRecords` (`recordOps`): a session's files beside its run file, and the harness's records of it, found and judged anew at each removal |
| `src/harness/detached/detached-options.ts` | how a detached runner's workers run, beside its spec (`DetachedOptions`): their stop grace and heartbeat, each defaulted to the shipped bound, and a beat the lease would read as dead refused (`workerBoundsOf`) |
| `src/harness/detached/worker-bounds.ts` | the detached worker's two shipped bounds, named once (`WORKER_STOP_GRACE_MS`, `WORKER_BEAT_MS`), importing nothing, as the worker it is read by imports nothing else |
| `src/harness/detached/looked.ts` | what a detached look at the names it was told found: each sighting, the names left unread and why each was (`unreadWhy`), and every warning to log |
| `src/harness/detached/follow.ts` | a detached session followed live (`followOf`): its run file, its whole stdout lines read for the text being written, and its transcript, each read on from where the last read stopped, on a watch's wake or each second |
| `src/harness/detached/carried.ts` | a resumed session's own share where its harness prints its parent's totals on: the parent's cost, API time and whole session's tokens (`carriedOf`) taken off the resume's, falling back to its own `usage` (`lessCarried`) |
| `src/harness/detached/output.ts` | what a detached session's output says: a Claude Code job's result and stream, decoded by `stream.ts` or refused, read for closeout, usage (every model's, `modelUsage`, else the main thread's), cost, a spent budget and denials, and the stream for the skills loaded and the files touched |
| `src/harness/detached/harness-io.ts` | what a detached harness's command is told of the files its runner named for it (`HarnessIO`): the closeout's schema and answer, the MCP config, the spawn request, a Claude Code job's bridge file, and its hold file, the sessions' drain and the hold's bounds |
| `src/harness/detached/spawn-files.ts` | the files a spawn clears and writes beside a run before the worker is launched, and what they say to the harness (`spawnFiles`, `HarnessIO`): the closeout's schema, the MCP config, what the spec prepares, and the spawn request a spec that reads one is given (`needsRequest`); and the stdin the worker writes (`spawnInput`) |
| `src/harness/detached/own-home.ts` | the runner of a detached harness whose walled sessions each have a home of their own (`ownHomeOps`, `HarnessSpec.home`): its request handed the home and the copy of the sign-in at its spawn, its conversation taken back at its release and its forget |
| `src/harness/detached/own-folder.ts` | a run's own folder, `<run>.own/`, the one place under `runs/` its walled session writes: its name, its making anew at a spawn (`ownFolderMade`), and where a file of it is read (`writtenFile`) |
| `src/harness/detached/run-file.ts` | a detached run's file as the worker and the spawn write it: its schema (`RunFileSchema`), its read (`runFileIn`), the first one a spawn writes, and its state as a sighting says it, its heartbeat's lease (`STALE_MS`, `leaseWord`, proved by `contracts/lease.contract.ts`) included |
| `src/harness/detached/launched.ts` | who a detached run's worker is: the process the spawn launched, by its pid, start and boot (`writeLaunched`, `.launched`), and whether a look finds it running, gone or cannot tell (`workerSeen`) |
| `src/harness/detached/left.ts` | what an ended detached run left in its harness's process group (`groupLeft`), the first time a stop was asked of it (`firstAsked`, `.stop`), and the signal it is sent (`leftSignal`, proved by `contracts/left.contract.ts`) |
| `src/harness/detached/kept-output.ts` | the files a detached run's output is kept in: a long-lived run's written in parts (`keptWriter`), read across them, or out of the log of a run kept once (`keptRead`, `streamIn`), and removed for the attempts too old to keep theirs (`outputCleared`) |
| `src/harness/detached/kept-once.ts` | an ended run's output kept once (`keepOnce`, and `keepCounted` for its own worker): the order of its streams in its log, counted as it is written (`turnsCounted`) or worked out from the three files (`orderIn`), written before the streams' files go, where `keptOnce` says they may (proved by `contracts/kept-once.contract.ts`) |
| `src/harness/detached/output-page.ts` | a page of a file that keeps growing, read by its window alone (`filePage`, exported for a caller with such a file of its own), and of a stream a detached runner keeps in one (`outputPageOf`) |
| `src/harness/detached/said.ts` | what was read of a finished run's output, kept beside its log keyed by the log's size and mtime and the readers' version — or a former one they only added fields to (`SAID_EXTENDED`) — so each process reads a log once per change of it; and an ended run's capture rewritten there to what its spec keeps (`keepOutput`, `keepCapture`), only when it reads the same, and then kept once |
| `src/harness/detached/sighted.ts` | the facts a detached sighting takes from what its output said — a limit, denials, skills, files, the model, the mode and the harness version — each only when said, an empty list kept (`sightedOf`) |
| `src/harness/detached/compact.ts` | the output already on disk reduced (`compactRuns`), a detached runner's `compact`: of each run whose worker ended, one at a time, each capture rewritten to what its readers read and the whole kept once, or left and named with why |
| `src/harness/pass.ts` | whether a harness refuses a variable or a flag an author passes through its block, and why (`passRefusal`, proved by `contracts/harness-pass.contract.ts`) |
| `src/harness/declaration.ts` | what a harness declares it can do (`Capability`, `HarnessDeclaration`, `HARNESS_DECLARATIONS`, `DEFAULT_HARNESS`), and the checks that read it: `misplacedOf`, `takersOf`, `verbHarnessOf` (laws in `contracts/capability.contract.ts`), `ownArgsOf` |
| `src/harness/command/vocabulary.ts` | the command harness's declaration, `COMMAND_DECLARATION`, pure |
| `src/a2a/map.ts` | the runtime's words in A2A's and back, pure: a session is a Task named for it, a spawn a user Message marked with the runtime's extension and `config` in its metadata, words said to a session a follow-up on its Task, a sighting or a journalled attempt a Task, its context the harness's id for the conversation and its closeout its one Artifact |
| `src/a2a/follow.ts` | a session followed through A2A's `SubscribeToTask`: the handler's answer over a driver's `follow` (`subscription`), each moment a status or an artifact update, and the client's read of it back (`followThrough`) |
| `src/a2a/handler.ts` | one harness as an A2A agent: the SDK's `A2ARequestHandler` over its driver, and the runtime extension's methods (`SESSION_METHODS`), `forgetSession`, `sessionKept`, `sessionRecordsIn` and `removeSessionRecords` among them, holding nothing — every answer read afresh off the harness and the journal |
| `src/a2a/served.ts` | what a holder serves on its own port: the card it declares — one JSONRPC interface at that port, and the bearer scheme a client reads the requirement off — and the reading surface over `HarnessHandler`, which serves the card, `GetTask` and `SubscribeToTask` and refuses every other method of the SDK's handler (`REFUSED`) |
| `src/a2a/listener.ts` | the port itself: a `node:http` server bound ephemerally on `127.0.0.1`, the bearer token checked before anything and refused in HTTP 401, the JSON-RPC road and the card's path per harness, the event stream framed by hand, and the server, its sockets and the token let go with the scope (`servedOf`, `Served`) |
| `src/a2a/holder-token.ts` | the holder's bearer token: minted at the hold, kept 0600 in a 0700 folder under `<root>/a2a/`, compared in constant time, and forgotten as the hold ends |
| `src/a2a/holder-follow.ts` | the viewer's side: one live session of a holder's followed across processes over that port and nothing else dialled (`holderSeamOf`, which replaces `follow` alone), and what `Engine.layer` refuses of a `holder` entry (`holderRefusal`) |
| `src/a2a/client.ts` | the engine's side of that seam: an in-process `Transport` to the handler, and a harness's verbs as calls through the SDK's `Client` and the extension's methods, as its card offers them; `transcript` and `refuses` passed through |
| `src/a2a/card.ts` | a remote agent's card as it enters, served or configured: `CardSchema` decodes what the runtime reads of it before the SDK's parser, a card that does not decode is refused naming its first wrong field, and a configuration is judged (`remoteConfigRefusal`) |
| `src/a2a/remote-client.ts` | a remote agent's connection: its card read and held to its origin, the interface chosen, auth as the card asks it, and a `fetch` that bounds each request (a subscription's headers alone) and follows no redirect |
| `src/a2a/remote-events.ts` | a remote agent's Task as a transcript (`transcriptOfTask`), and a subscription's answers as the moments a follow gives (`followedOfRemote`), each event once |
| `src/a2a/remote-follow.ts` | a remote agent's session followed through its Task's own stream, a dropped subscription read whole and made again, its Task read every second where it does not stream or keeps dropping, and its conversation read by id or by name |
| `src/a2a/remote.ts` | a remote A2A agent as a harness: its card read and the binding chosen, auth as the card declares it, the registry under `remote/` (the intent before the send, the Task on its answer, never a second send), and the verbs as SendMessage, GetTask and CancelTask |
| `src/a2a/entry.ts` | the remote harness's registry entry: its shape, an older one read in today's words, its file under `remote/`, and the remote `forget`, which removes the entry and names the Task the agent keeps (`forgetEntryOf`), and the remote `kept`, which names the entry and no record (`keptEntryOf`) |
| `src/a2a/sending.ts` | a send under way: its lease (`sendHeld`), `SEND_MS` on the monotonic clock from its stamp within a boot and on the wall clock from `sentAt` otherwise, and whether the process making it lives |
| `src/a2a/said.ts` | the remote harness's own words told from another party's: the errors it throws in its own words, the A2A errors that refuse a send, and any other error's words quoted to 200 characters (`wordsOf`) |
| `src/a2a/index.ts` | the face of `a2a/`, as the face takes it: it imports no name of the SDK's |
| `src/service/drain.ts` | the two drains' refusals (`DrainRefused`): the holder's (`drainRefusalOf`) and the jobs' (`drainSessionsRefusalOf`), and what each pass reads of the engine's options and store: its admission and whether the sessions' drain stands (`passReadsOf`) |
| `src/service/engine.ts` | the engine as an Effect service, `Engine`: `Engine.layer(options)` assembles each harness behind its A2A agent, the store and the memo, and its verbs are Effects that fail with tagged errors (`ListRefused`, `TranscriptRefused`, `say.ts`'s `SayRefused` and `SayUnsent`, and the core's) |
| `src/service/test-engine.ts` | the engine's stand-in, `testEngine()`: the `Engine` service kept by hand in a layer, with what it was asked to read back and `settle` to move a task; it keeps `file`, `view`, `list`, `unfinished`, `stop`, `logs`, `feed`, `output`, `outputPage`, `inUse`, `say`, `answer`, `forget` and `kept`, held to the real engine by `test/engine-walks.ts`; an answer is the task's input, and the next `settle` begins its turn |
| `src/service/forget.ts` | the engine's `forget` verb, `forgetVerbOf`, and `ForgetRefused`: every guard asked of every id first, then each session's files through its harness, the feed's lines and the journal; without `yes`, a count (`ForgetReport`); with `records`, the sessions' records too |
| `src/service/kept.ts` | the engine's `kept` verb, `keptVerbOf`, and `KeptRefused`: what the store and the harnesses keep on the disk by task (`KeptReport`), each harness asked once with every session, a path counted once, nothing removed |
| `src/service/records.ts` | the engine's `removeRecords` and `strayRecords`, `recordVerbsOf`, and `RecordsRefused`: what the harnesses recorded of settled tasks' sessions, and what no task names, removed or counted |
| `src/service/record-fate.ts` | whether a record goes when asked, or why it stays (`recordFate`, proved by `contracts/record-fate.contract.ts`) |
| `src/service/transcript-gone.ts` | whether a conversation with no record reads as removed or missing (`transcriptGone`, proved by `contracts/transcript-gone.contract.ts`) |
| `src/service/settled.ts` | the guards `forget` and `removeRecords` share: each task settled, its journal read, its harness holding no session of it (`settledTasksOf`) |
| `src/service/journal-sessions.ts` | the sessions a task's journal says it ran and continued, as a harness is asked about them (`sessionsOfJournal`) |
| `src/service/compact.ts` | the engine's `compact` verb, `compactVerbOf`, and `CompactRefused`: each harness with a `compact` asked to count, or with `{ yes: true }` rewrite, its ended sessions' captures (`CompactReport`) |
| `src/service/bodies.ts` | the engine's verbs over the store's bodies, `sweep` and `removeBody`, behind a refusal of an argument they do not take (`BodyRefused`) |
| `src/service/machine.ts` | the machine's memory as `/proc/meminfo` says it, its total and what is available now (`machineMemory`, `meminfoOf`), and the slice its scopes are made in (`sliceFolderOf`, `sliceMemoryOf`): what a pass's admission reads once while the engine keeps a `reserved` floor |
| `src/service/mcp-state.ts` | the engine's `mcpState` verb, `mcpStateVerbOf`, and `McpStateRefused`: the state of each server a caller hands, read through Claude Code's own `query()` inside one short-lived session at the engine's root, and refused before one is opened where the record is no record of remote servers or no harness reads one |
| `src/service/mcp-sign-in.ts` | the engine's `mcpSignIn`, `mcpSignInState` and `mcpSignOut`, `mcpSignInVerbsOf`, `mcpSignInCallback`, and `McpSignInRefused`: a waiting sign-in held in the engine's memory, by server name for a code and by callback port for the browser, until it connects, is cancelled or its time passes; its word moves only by `signInMove`, through the one store (`signInsHeld`); nothing journalled |
| `src/service/mcp-refresh.ts` | the refresh of the MCP tokens the sessions at work use, and of the walled ones' copies of Claude Code's sign-ins, on each tick (`tokensKept`, each a `RefreshSource`): started in the background where due, never waited for, asked again after `REFRESH_RETRY_MS` where the provider was not reached, the next one lowering `TickReport.dueInMs`; when is `refreshTurnOf`, proved by `contracts/mcp-token.contract.ts` |
| `src/service/harness-sign-in.ts` | the engine's `harnessSignIn`, `harnessSignInState`, `harnessSignInCode` and `harnessSignInCancel`, `harnessSignInVerbsOf` and `HarnessSignInRefused`: a harness's account sign-in held in memory by the harness's name, its word moving by `signInMove`; the pasted code read by `claudeLoginCodeOf` and kept nowhere; nothing journalled |
| `src/service/sign-in-machine.ts` | a sign-in's machine, pure: `signInMove` (proved by `contracts/mcp-sign-in.contract.ts`), what a sign-out ends in each word (`SIGN_OUT_ENDS`) and its diagram (`signInDiagram`) |
| `src/service/test-kept.ts` | the stand-in's `kept` and `removeRecords`, which answer by what a test planted with `keeps` |
| `src/service/test-mcp-state.ts` | the stand-in's `mcpState`, which answers the state a test planted with `plantMcpState`, or a look that failed (`failMcpState`) |
| `src/service/test-sign-in.ts` | the stand-in's three sign-in verbs, which spawn nothing: a sign-in answers an address from the client id and waits until a test settles it (`settleSignIn`) |
| `src/service/watch.ts` | the engine's `watch`, on its `feed`: each entry in order, at least once, drained on the store's push and on a timer |
| `src/service/options.ts` | what `Engine.layer` is built from and answers with — `HarnessConfig`, `Pooled`, `EngineOptions`, `TaskSpec`, `TickReport`, `EngineIo` — and what the engine refuses of its options before it builds anything (`optionsRefusalOf`) |
| `src/service/harnessed.ts` | a harness as a verb asks it, its name, runner and config together (`Harnessed`, `harnessedOf`), and the refusal of an engine whose default harness is none of its own (`noFallbackRefusal`) |
| `src/service/harness-refusal.ts` | `harnessRefusalOf`: what the engine refuses of a task on the harness it names, in that harness's words — a knob the harness lacks, an argument only another takes (`mountsMisplaced` among them), a session that would not stay open, and the harness's own `refuses` |
| `src/service/interrupt.ts` | the engine's `interrupt` verb, `interruptVerbOf`, and `InterruptRefused` and `InterruptUnsent`: the turn the attempt in flight is in ended through its harness, the session left open, and nothing journalled |
| `src/service/answer.ts` | the engine's `answerAsk` verb, `answerVerbOf`, and `AnswerRefused` and `AnswerUnsent`: a question of the attempt in flight's session, held open waiting on a person, answered through its harness so the held call returns the answer, and nothing journalled |
| `src/service/answer-options.ts` | `answerOptionsRefusalOf`: why `answer` refuses its options (the turn's cap given beside `config` rather than under it), asked first by the engine and by its stand-in alike |
| `src/service/say.ts` | the engine's `say` verb, `sayVerbOf`, and `SayRefused` and `SayUnsent`: words handed to the attempt in flight through its harness, then journalled with where its transcript stood (`after`) |
| `src/service/transcript-end.ts` | `transcriptEndOf`: the last event of a session's transcript as a `TranscriptMark`, or null when there is none to read; never fails |
| `src/service/follow.ts` | the engine's `follow` verb, `followVerbOf`, and `FollowRefused`: the session of a task's latest attempt, followed live by its harness |
| `src/service/masked.ts` | what `transcript` and `follow` serve, a secret's value masked by the values its task's secrets have now (`masksNow`, `maskedEvents`, `maskedMoments`) |
| `src/service/in-use.ts` | the engine's `inUse` verb, `inUseVerbOf`: what the session of a task at work holds of the machine now, read off its own scope |
| `src/service/output.ts` | the engine's `output` and `outputPage` verbs and `OutputRefused`: one stream of a task's latest attempt, kept whole by its harness, and a bounded page of one of any attempt's |
| `src/service/attempt-asked.ts` | why a read refuses the attempt it names (`attemptRefusal`), for a transcript and a page of a stream |
| `src/service/test-output.ts` | the stand-in engine's `output` and `outputPage`, over the text each attempt's session was said to have printed |
| `src/service/default-harnesses.ts` | `DEFAULT_HARNESSES`, the harnesses an engine runs when its options name none, where the options and the engine both read them |
| `src/service/harnesses.ts` | `configRefusal`, what the default harnesses refuse of a task's configuration, exported for the layers above to ask before they file |
| `src/core/refusal-reasons.ts` | `REFUSAL_REASONS`: the closed PascalCase reason every `*Refused` carries, chosen by fault, the runtime's own |
| `src/service/refusal.ts` | `refusalWords`: a verb's refusal in words — a `WordedRefusal`, an `Error` led by the verb whose `exitCode` is 2, keeping the refusal's `reason` — for a caller that answers with a sentence and an exit code: `ae` and the orchestrator |
| `src/service/index.ts` | the face of `service/`, as the face takes it |
| `src/service/test-verbs.ts` | the stand-in engine's Engine verbs, dispatched by the same declarations as the engine's |
| `src/service/verb-harness.ts` | which harness an Engine verb that is not a task's goes to, read off the declarations by `verbHarnessOf`, and its refusal |
| `src/service/written-verb.ts` | the one skeleton of `say`, `interrupt` and `answerAsk`: the words given, and the attempt open to take them |
| `src/cli/main.ts` | the verbs, and the brief: parse (closed keys), call, print |
| `src/cli/compact.ts` | what `ae compact` is asked (`--yes` or nothing) and the lines it prints: per harness its captures, their bytes before and after, and each left with why |
| `src/cli/lines.ts` | the lines `ae` prints for a person: a task, an attempt, a journal entry, a usage, the limits a task was filed with, and the sessions a pass left running (`runningText`) |
| `bin/ae.ts` | the `ae` entry point: a refusal prints its sentence and exits 2 |
| `bin/ae-mcp-headers.ts` | the `headersHelper` of a server signed in to by a code: prints the current `Authorization` header from the file its session was given, and only reads: the host refreshes |
| `bin/ae-worker.ts` | the detached worker: babysits one harness process, keeps the run file |
| `bin/ae-claude-job.ts` | a Claude Code job's own process: one session on the Agent SDK's `query()`, built from the spawn request the runner wrote, printing each message as one line of the stream a job's readers read |
| `src/core/decide.test.ts` | every branch of the decision, no harness needed |
| `test/engine.test.ts` | the crash cases, what a pass reports (`running` per harness) and that it chooses no order, the pass refusing an argument, the fields carried, against a fake harness |
| `test/command.test.ts` | the command harness against the real worker: a long stdout read back whole, stderr apart, the exit code, `env`, `niceness`, a stop, a lingering child, a respawn, and its refusals |
| `test/memory-limit.test.ts` | a host that makes no scope (the probe's program `false`): a limited task, its own limit or the engine's default, ends `unstartable` with no run file, and an unlimited one runs |
| `test/memory-limit.boundary.test.ts` | a memory limit on a real cgroup: a runaway child of a 256Mi task killed in its scope, the attempt carrying the limit, the kill and the peak, and a neighbour untouched; skipped with the probe's words off systemd |
| `test/attached-memory.test.ts` | a held long-lived session under a memory limit: refused its start where the host makes no scope (its unlimited neighbour started), ended `failed` rather than taken up again when a holder that makes none finds it parked, and run in a scope of its own whose memory its run file and sighting say where the host makes one |
| `test/detached.test.ts` | the worker, the lease, the composite, each spec's argv and refusals — `sh` as the harness |
| `test/detached-left.boundary.test.ts` | a slow worker read working and a gone one failed, and what an ended run left in its harness group stopped by `stop`, `release` and the engine's pass — `sh` as the harness |
| `test/mcp.test.ts` | what each harness is given for MCP, at shipped defaults — fake `claude` and `codex` on `PATH` |
| `test/io.test.ts` | what a pass costs as the runtime reports it: a tick's `ms` and each harness's observes, and `io()`'s bytes read and processes started |
| `test/engine-verbs.test.ts` | the engine's verbs as a caller of `agent-runtime` drives them, over a store and a harness of its own (`test/promise-runner.ts`), and every refusal at `file()` at shipped defaults; the engine refusing `maxConcurrent`, `poolCeilings` and a harness's `pool`, and `tick()` refusing an argument |
| `test/verb-refusals.test.ts` | the `Engine` service's verbs, pinned (`VERBS`): each verb's answer, the same from an engine built once and one provided per call, and each refusal a tagged error with its `reason` that `refusalWords` words as `verb: …` with exit code 2 and the same `reason` |
| `test/forget.test.ts` | forgetting settled tasks on the files store: the count and the removal, each guard made to refuse with nothing removed, a forget cut short finished, an append to a forgotten task refused, another engine's pass, `sweep` after it, a detached run's files, and `ae forget` and `ae feed` |
| `test/kept.boundary.test.ts` | `kept` on the files store and a real harness folder: a task's harness, and its journal, bodies, output, files and records in bytes on disk, a detached session's streams apart, a person's own transcript in the same folder never counted, a body counted once, no body read, the parts no more than a walk of the root, a harness with no `kept`, one that fails, and what a forgotten task leaves |
| `test/records.boundary.test.ts` | removing records on the real files: a transcript gone and its journal still read, a shared session kept to its last task, a transcript in the user's own folder every call leaves and names, linked folders, strays |
| `test/records-kills.test.ts` | a removal of records killed before each of its writes, and two that share a session in each order tried, with a planted fault each search finds |
| `test/feed-rotation.test.ts` | the feed rotated under its lock: readers parked before it read on, the forgotten counted; a feed with no header; a rotation stopped between its renames, and two racing; a stopped holder failing an append after `FEED_LOCK_WAIT_MS`, a dead one broken; a stopped writer keeping a rotation out; and what an append counts |
| `test/admit.test.ts` | queued and admitted: the wait, the word, the pass after it, the pre-4c reading, `admit`'s refusals at shipped defaults, and a count proving the word asks no harness |
| `test/secret-env.test.ts` | a task's `secretEnv` through the real worker: the process sees the value, no file the engine wrote holds it though the process prints it, and a secret the engine does not give refuses the spawn; and a held session's: no file holds the value from its start to its take-up, which asks for it anew |
| `test/telemetry.test.ts` | what a session is handed to export: the collector, the labels with the task's id and the filing's trace through the engine, Claude Code's variables in a job's environment, no child inheriting the engine's own, and each refusal — the real worker, a scratch collector and a stub `claude` on `PATH` |
| `src/core/engine/counted.test.ts` | a long-lived attempt's counts journalled once a reading, none for a job, and how `fold` and the view read them |
| `src/core/engine/journal.test.ts` | the store and the feed's cursor, and a journal written before the harness's arguments were one `config`, read in today's shape |
| `src/core/engine/drain.test.ts` | the sessions' drain put and lifted, alone in its own folder |
| `src/core/engine/drain.ts` | the store's drain record: its files' places, the sessions' drain in a folder of its own, written by `replaceFile` and decoded by schema; a harness's sessions are held by it where the harness declares `drain` |
| `src/core/own-bytes.ts` | the read of a file a session can write (`ownBytesOf`): no link followed, no FIFO waited on, and none but a regular file read |
| `src/core/replace.ts` | `replaceFile`, the one write-to-a-temporary-then-rename of the runtime's files, with fsync where asked |
| `test/harness-args.test.ts` | the checks every harness shares of a task's `config`, made to refuse in their own file and through a `Runner` |
| `test/core-reads.test.ts` | `domain.ts` and `engine.ts` read no harness argument: the `config` they carry is handed on unopened |
| `test/brief.test.ts` | the brief parser, made to refuse; `ae file` exits 2, `ae start` still files with a hint naming it, and `ae` exits 2 with `AE_MAX_CONCURRENT` set |
| `test/usage.test.ts` | the transcript count and cost — a resumed session's own share, from its `cost-state` lines — and "not measured" rather than 0 |
| `test/transcript.test.ts` | a session's conversation as events, from a transcript file and a rollout the test writes: the cursor, words sent in, and each refusal at shipped defaults |
| `test/hold-open.test.ts` | a task held open, through the engine and the Effect layers: it waits with its session let go, an answer after a restart resumes it, a close settles it, and every refusal of `answer` and `close` |
| `test/say.test.ts` | telling a running session something, at shipped defaults — a job on the stand-in Claude Code the Agent SDK runs, which writes down every user message it read: the words and the entry, every refusal, `ae say` |
| `test/find.test.ts` | which harness a read asks, at shipped defaults: a runner without `find` observed while its task runs, one with it asked by name for an attempt's session, neither once settled; a view that asks its task's own harness and no other |
| `test/a2a.test.ts` | the A2A mappings round-tripped, and a harness driven through the SDK's `Client`: its words, its refusals and its defects reach the engine unchanged |
| `test/a2a-handler.test.ts` | a harness's A2A agent called directly: every refusal made to refuse with the harness asked nothing, paging, and answers from the journal |
| `test/codex-follow.test.ts` | a Codex session followed live, its run file, stdout and rollout written by the test: its state, each rollout event once and in order, no piece of text, the end, and a stdout line that does not decode refused |
| `test/codex-agent.test.ts` | Codex as an A2A agent through the real worker and the SDK's client, a fake `codex` on PATH: its context, its closeout Artifact, a cancel that ends what it started, a held task's turns in one context, no words while it runs, and a subscription to a working session answered |
| `test/restart.test.ts` | the seam's task store is a view: a runtime restarted mid-session answers for a session it never started before its first tick, stops it through its agent and settles it; a spawn it died inside is adopted, never started twice |
| `test/driver-calls.test.ts` | a task taken through every verb the engine has, with the harness's A2A agent marked: no driver call is made outside an A2A call but `transcript` — made to refuse part 2's shape, which named four |
| `src/a2a/map.test.ts` | a remote agent's Task in the runtime's words and a spawn in A2A's, pure: every state, where a statement is read, and none before completion |
| `src/a2a/vocabulary.ts` | a remote A2A agent's declaration, `REMOTE_DECLARATION`: nothing, pure |
| `test/remote-agent.test.ts` | a remote agent end to end against the SDK's own server over HTTP (`test/remote-server.ts`), on each binding and in each order: every refusal at shipped defaults with nothing sent, a restart that never sends twice, the secret on no file, and what a pass costs |
| `test/real-trust-file.test.ts` | the text that sets one folder's trust, run over this machine's own `.claude.json` in memory: equal but for the one key, nothing written |
| `test/a2a-boundary.test.ts` | only `src/a2a/` imports the A2A SDK, its face left out, and neither entry exports an SDK name or value — each made to refuse planted source |
| `test/journal-words.test.ts` | the journal's words for six runs through `builtEngine` (`test/engine.ts`), pinned: the seam beneath the harnesses changes none of them |
| `test/readme.test.ts` | this file, held to the code |
| `test/live.test.ts` | the `tools` fence, the `disallowedTools` deny (run from a checkout Claude Code trusts), the strict MCP fence, `say` into a working job, a job stopped at its budget, what a job was denied (M1, M14), a resume's own spend and denials (M3, M5, M7), the checkout's settings (M11), a job held open (M12) and a Codex thread (M13), an attached session's options, skills and cost carried across a resume and a let-go's cut, against real Claude Code — `AE_LIVE=1` only |
| `docs/harness.md` | what Claude Code does as the steps meet it, measured |
| `docs/open-issues.md` | what is still wrong or half-verified |

If a change wants an `if` in `engine.ts`, it probably belongs in `decide`. That line is what keeps
this small, and it is the one rule worth defending.

## Use it

```bash
cat > brief.md <<'MD'
---
cwd: /path/to/repo
permissionMode: acceptEdits
---
Fix the failing parser test. Do not change the test.
MD

node bin/ae.ts start brief.md    # file it
node bin/ae.ts up                # reconcile on a timer — this is the daemon
node bin/ae.ts ls                # every task, desired vs observed
node bin/ae.ts show <id>         # the journal, then one line per attempt, with what it cost
node bin/ae.ts logs <id>         # the session's own output
node bin/ae.ts say <id> "…"      # tell its running session something; journalled
node bin/ae.ts admit <id>        # let a task filed queued start, on the next pass
node bin/ae.ts stop <id>
node bin/ae.ts sweep            # count the bodies no journal names; --yes removes them
node bin/ae.ts forget <id>       # count what a settled task keeps; --yes removes it
node bin/ae.ts compact          # count what ended sessions' output would take reduced; --yes reduces it
```

```bash
node bin/ae.ts feed 0            # everything that has happened; prints the next cursor
node bin/ae.ts watch             # the same, followed
```

**The feed is the engine's API to whatever is built on top of it.** A workflow layer files a task,
watches for its `settled` event, and files the next one — it never reads a task journal and never
learns what `decide` is:

```ts
import { Effect } from 'effect'
import { Engine } from 'agent-runtime'

const next = Effect.gen(function* () {
  const engine = yield* Engine
  const { entries, cursor } = yield* engine.feed(lastCursor)
  for (const { taskId, event } of entries) {
    if (event.kind === 'settled' && event.outcome === 'succeeded') {
      yield* engine.file({ brief: `Review what ${taskId} did`, cwd, harness: 'codex' })
    }
  }
  return cursor
})
const cursor = await Effect.runPromise(next.pipe(Effect.provide(Engine.layer({ root }))))
```

The cursor is a byte offset into the feed as it was ever written. The feed is bounded: the head, `feed.jsonl`, is rotated into
`feed.sealed.jsonl` once it holds `FEED_FILE_BYTES` (16 MiB) of lines, and every rotation keeps only the lines that end within that
much of the end, so the feed stays near twice it. A cursor before the oldest line kept has `expired`: its read answers the cursor the
kept lines begin after on `expired`, with those lines, `watch` tells `onError`, and `ae feed` and `ae show` print a line saying
that a task's journal holds the whole history. A forget rotates the feed too (`src/core/engine/feed.ts`): `feed.jsonl`
starts with a header naming the cursor its first line is at, the lines before it move to `feed.sealed.jsonl`, and a
forgotten task's lines leave both. A reader at any cursor ever handed out gets what is still there, in order and never a
line twice, and `forgotten`, how many lines after its cursor went; `ae feed` prints it as "N lines of forgotten tasks
were here, after cursor C". Every append and every rotation takes `feed.lock` (`FEED_LOCK_WAIT_MS`, then it fails naming
the process that holds it, and a holder that died is broken): `io()` counts the store's `writes`, its `locks` and the
milliseconds it waited (`lockWaitMs`).

`AE_ROOT` points at a different board, the way a kubeconfig points at a different cluster. With it unset the board is
`~/.agent-engine`, which keeps the package's former name on purpose: the package became `agent-runtime` on 2026-09-23,
and a new default would orphan every task's journal and the feed already there. `AE_ROOT` and the `ae` command kept
their names too.
There is no ceiling: `ae tick` starts every task filed without `queued`, and `ae` refuses to run at all with
`AE_MAX_CONCURRENT` set, which was the ceiling until stage 4c part 2 (*Queued and admitted*, above). To hold tasks
back, file them `queued: true` in the brief and start each with `ae admit <id>` when it may run. The pass walks the
board in the order the store lists it and chooses nothing; `decide` is handed one task and the time. The bracket
counts the sessions at work per harness:

```
$ ae tick
2 action(s) over 4 task(s)  [claude:2]
$ ae ls
t-mtxp3z06  claude    working             cost not measured  Write the number 1 into N1.txt
t-mtxp3z5p  claude    working             cost not measured  Write the number 2 into N2.txt
t-mtxp3zb3  claude    pending             queued  Write the number 3 into N3.txt
t-mtxp3zgs  claude    pending             queued  Write the number 4 into N4.txt
```

### Bodies: a long text kept once

The files store keeps each long text of an entry once, under `<root>/bodies/<sha256 of its text>`, and the entry names it
(`src/core/engine/bodies.ts`): a filing's brief in its parts (`briefParts`, given on the filing, which must join into its `brief`;
else the brief as one part), the schema its end is held to, a `starting` nudge and an `input`'s text. A text under 1024 bytes stays
in its line. Every read resolves each name, so the journal, the feed, `view` and `ae show` give the event as it was appended, key for
key; a line written before bodies reads as it always did, and a store that keeps no bodies (`PlainJournalOps`, the in-memory one
with `bodies: false`) appends whole events as before.

A body goes only through `ae sweep --yes` (`Engine.sweep({ yes: true })`, or `removeBody` for one), which reads every journal and
the feed from its start first and keeps a body any of them names, or one put in the last day. A task forgotten
(*Forgetting a settled task*, below) leaves its bodies for the next sweep, which keeps any another task still names; removing a body by hand makes every task that names it unreadable, its read failing with a
`JournalError` that names the body's path: restore it from a backup.

### Forgetting a settled task: `forget`

A settled task's journal, the files its harness keeps of each session and its lines in the feed go only through
`ae forget <id>... [--yes]` (`Engine.forget(ids, { yes: true })`, `src/service/forget.ts`). Without `--yes` it counts, per
task: its journal's bytes, its lines in the feed, each session's files, and what its harness keeps that is not the
runtime's to remove (a conversation Claude Code or Codex keeps, the Task a remote agent keeps), named. With it, each
session's files go through its harness (`RunnerOps.forget`, `forgetSession` across the A2A seam), then the feed's lines and
the journal in one call to the store (`JournalOps.forget`), the journal last, so a forget cut short is finished by asking
again. The feed is read once either way: the files store counts each task's lines off its raw lines (`feedLines`), and with
`--yes` its rotation answers the lines it forgot of each (`ForgottenFeed.linesByTask`). So a line of the task that no runtime
wrote, which a read of the feed skips and the rotation removes, is counted, and a count says what `--yes` removes; a store with
neither is counted off its feed read whole, decoded lines alone. An append to a forgotten task, but a new filing, is refused: nothing writes to it again.

Every guard is asked of every id before anything is removed, and a refusal (`ForgetRefused`, exit 2) ends "nothing was
forgotten": an id the store does not list; a journal that cannot be read; a task not settled (stop it, let it settle,
then forget it); a task filed on a harness the engine does not have, whose files could not be found; and a session its
harness still holds — at work, or its process kept (`held`) — or could not be read for. A session listed ended and let go
is no refusal: the pass lets a finished session go first. A store with no `forget` refuses too.

### What is kept on the disk, by task: `kept`

`Engine.kept()` (`src/service/kept.ts`) answers, for every task the store lists, what is kept on the disk for it, in bytes as
the file system counts them (`lstat().blocks * 512`), and removes nothing: `harness`, the harness its journal says it was filed
on; `journal`, its journal's file; `bodies`, the bodies it is the first task in the store's order to name, each body counted
once; `output`, its sessions' streams the runtime keeps (a detached session's `.log`, `.stdout`, `.stderr` and `.order`, their parts included,
`SessionKept.output`); `files`, the rest its harness keeps of its sessions (a run file, what was read of it, a registry entry),
both of which `forget` would remove; and `records`, the harness's own record of each session, which `forget` leaves. A harness says which paths are a session's through `RunnerOps.kept` (`sessionKept` across the A2A seam),
asked once an ask with every session of its tasks, from the list its `forget` uses. A journal is read as the store holds it:
no body is read to measure.

Which record is the runtime's to count: only one found by a session id a task's journal names (an attempt's `nativeId`), never
one found by its folder. Claude Code keeps every session of a folder together, a person's own beside a task's, so a
transcript under an id no journal names is a person's and is never counted. A harness that keeps no record, or a session whose
record was not found, answers no `records` key, never a zero. A journal names a session's id only on the attempt's end, or on the
task's settling for an attempt left open: the record of an attempt still at work, a long-lived session's for as long as it runs, is
in no `records` byte until then. What could not be measured of a task is said on its `unread`.

What a forgotten task leaves: `forget` removes the journal and the harness's `files`, and leaves the harness's record unless it is asked
for with `records` (*Removing a finished task's records*, below). With
its journal gone nothing names that record, so it is counted for no task from then on, though it is still on the disk:
`records` falls at a forget and the disk does not (`test/kept.boundary.test.ts`). No `ae` command prints `kept`.

`sessions`, on each task with `records`, says that total by session and by place: the session's id, the attempt it is said on, its bytes,
and whose folder its record is in (`RecordPlace`). One an earlier task also names is counted there, and said here at 0 with `countedIn`.

### Removing a finished task's records: `removeRecords`

`Engine.removeRecords(ids, { yes: true })` (`src/service/records.ts`) removes what the harnesses recorded of the sessions settled tasks ran
and continued, a Claude Code transcript and the folder beside it, and keeps the tasks: the journal and the sessions' files stay. Without
`yes` it counts. `Engine.forget(ids, { yes: true, records: true })` takes the records with the rest. Both refuse as `forget` refuses, every
id asked first. No `ae` command does either.

A record goes only from a harness folder a caller handed the task (`config.harnessFolder`), a walled session's own folder, or the folder
the runtime makes (`claude-folder` under its store), judged by its real path, links followed. Everything else stays, and the answer names
it with why (`RecordLeft`): `UsersOwn`, in the machine user's own folder (`~/.claude`, or the one the engine's `CLAUDE_CONFIG_DIR` names;
the host's Codex home holds every rollout once its session has ended); `Outside`, in no folder handed, as in a home only the run file names; `Named`, a kept task that has not let its records go names the session,
as one that continues it does; `Unsure`, a journal did not read, so it may name it.

Before anything is removed each task's journal takes one `records-let-go` entry. So a removal cut short is finished by asking again, the last
of two tasks that share a session takes its record, and `transcript` answers such a task with no events and `gone: 'removed'` (`'missing'`
where the journal says nothing of it). One Codex has compressed is there, so it reads empty and is not said gone. A harness with no
`removeRecords` has its records left and named, never said to go. A session whose record is gone cannot be continued: a task whose `resumeFrom` names one is refused
at its spawn, saying to file it again without.

`Engine.strayRecords(folders, { sessions, yes })` reports the records under `folders` and the runtime's own that no kept task names, and with
`yes` removes them. It looks in no other folder: one that is the machine user's own is named on `left`. A record written since an attempt in
flight started stays, `Unsure`: a journal names a session's id only once its attempt has ended.

The runtime is the one that removes them: a session in a folder handed to it is told to keep its transcripts for a hundred years
(`cleanupPeriodDays`, `src/harness/claude/retention.ts`), and one in the user's own folder is told nothing.

### `tick` and `up`, and why both

`up` is `tick` on a timer — `engine.up()` (`start`, its former name, is the same function), with a guard so a slow pass never overlaps the next.
So the question is not why `tick` exists but why `up` does, and the answer is only convenience:
somewhere has to hold the timer, and a shell loop pays a Node start per pass.

**`tick` is the one that earns its place, because it is the conformance test for level-triggering.**
A level-triggered engine reads the world, decides, and acts — carrying nothing between passes. If
repeated one-shot `tick` cannot drive a task to completion but `up` can, some state is hiding in
the process, and that is a bug however well the suite passes. It is not a hypothetical: the
quiescence clock was exactly this, and `up` hid it completely.

So: `up` for a daemon, `tick` for cron, CI, a git hook, or one deterministic pass while debugging —
and `tick` in a loop as the thing that must keep working, or the claim at the top of this file is
not true. The **one** exception is `sdkRunner()`, whose sessions live in the process that started
them; there a long-lived ticking process is required and one-shot `tick` genuinely cannot work.

`ae watch` follows the journal. It is `engine.watch` — the store pushes (the file journal watches
the feed) and the timer is only a backstop — not a poll loop, which is what it used to be while
the *workflow* layer above it used the good API. A CLI should be the best consumer of its own
engine, not the worst.

## Deliberately missing

Not "todo" — *excluded*, so the core stays legible: no board, no DAG or dependencies, no worktree
management (the harness cuts worktrees; the engine only asks for one), no pull requests, no spend
ceilings across tasks (one attempt's own cap is a harness argument on its task, `config.budgetUsd`), no approvals, no multi-machine anything. Each is a kind built **on** this one, the way
`tekton.dev` is built on `batch/v1`. None of them requires changing `decide`, which is the test of
whether this core is the right size.

## What is left

**Watch instead of poll.** `ae up` ticks on a timer. A run file changing is the hint
that skips the wait; the tick stays as the fallback that makes missing one free. Worktrees and
sequencing, once listed here, are done — sequencing as `agent-orchestrator`, a consumer of this engine.
Everything else that is still wrong or only half-verified is in `docs/open-issues.md`.

Anything that makes `decide` longer than a screen is a second kind wearing a disguise.
