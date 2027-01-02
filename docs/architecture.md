# Architecture

Five packages and three apps. Four packages and the apps are layers; the fifth, `packages/sdk`, is a client of the api that a person
installs. Each layer owns one thing and is reached through a
short list of entries, its public contract. The rules below keep it that way, and each is a test that fails the suite when
broken. This page says what the tests hold; the tests are the rules.

## The layers

| Layer | Owns | Public contract |
|---|---|---|
| `packages/agent-runtime` | Agent sessions on a harness, durably: a job that runs to its end, and a long-lived session that runs until stopped (`restartPolicy: 'Always'`, attached, the runtime's README, *A long-lived session*). How a session runs: its command, mounts, restart and spend, the journal, the attempts, the harnesses' vocabulary. The `ae` command. | `agent-runtime` → `src/index.ts`, the runtime in Effect. `agent-runtime/testing` → `src/testing.ts`, the engine's stand-in and the wait a test makes on its event (`until`, `bell`, `WAITED`), for test files alone. `agent-runtime/vocabulary` → `src/vocabulary.ts`, the harnesses' words, what their fence words reach (`fenceReach`), the first character of a path a harness's permission rule cannot carry (`unruledIn`) and the folders a harness reads as its own configuration in a mounted folder (`configFolderIn`), pure. `decide` is exported by none. |
| `packages/agent-orchestrator` | A folder of markdown as a workflow, and a run of its steps: which task to file next, what a person must decide, what the run's record says. The revisions of each kind a run resolves — each pinned at the definition index's revision in the run's namespace, with the digest of what it held, on the run and on each filed step. Each run's judgement, held in memory by the daemon that judged it (the informer, *Who owns what*). The in-process `nemia` command (`bin/nemia.ts`, and `bin/wf.ts`, the alias), which the client spawns for the verbs about this machine alone. | `agent-orchestrator` → `src/runner.ts`: the controllers, everything that reads or writes the disk, and the refusals by kind, `NotFound`, `AlreadyExists`, `Conflict`, `Invalid` and `Forbidden`, re-exported by name. `agent-orchestrator/run` → `src/run.ts`: `assess` (`src/tick/assess.ts`), the words a run is described in, and the shell a check runs under (`checkArgv`, `CHECK_DEADLINE_SECONDS`), re-exported by name. `agent-orchestrator/workflow` → `src/workflow.ts`: the format, pure. `agent-orchestrator/testing` → `place/memory/index.ts`, the test place (`testPlace`), for test files alone. `agent-orchestrator/bin` → `bin/nemia.ts` and `agent-orchestrator/bin/wf` → `bin/wf.ts`, the CLI's entries, resolved and spawned by `apps/cli/src/local.ts` alone and imported by no file. |
| `packages/objects` | The objects' shapes: what every kind Nemia serves is, as a `nemia/v1` object (`apiVersion`, `kind`, `metadata`, and its spec and status), the metadata every object carries and the envelope of a list of it (`src/meta.ts`), and the HttpApi definition that serves them. The commands' words and the parser that reads a command line by them (`src/command.ts`, `src/commands.ts`), which the client, the api and the orchestrator read alike. How a proposed object reads against its definition, field by field and line by line (`src/proposal-diff.ts`), which the board draws and the orchestrator counts for the proposals list, as the parser is read alike. It imports `effect` alone (`packages/objects/CLAUDE.md`). | `objects` → `src/index.ts`, which re-exports the door files `src/door-<concept>.ts` whole, each naming the Schemas and constants of its concept. |
| `packages/ui` | What a surface draws with: the design system kit, vendored whole and unchanged (`src/ds`), Nemia's own parts that reach more than one surface, those a closeout's view is drawn by (`src/parts`, with the facts they read in `src/facts`), the theme generated from its `DESIGN.md`, and the colours the kit has no role for. It may import `objects`' shapes and no other package of ours, takes no router and no client of the api, and reads nothing of Vite's, so a page drawn on a server draws with it too (`packages/ui/test/outside-vite.test.ts`). | `ui/ds` → `src/ds/index.ts`, the kit whole; `ui/ds/components/<Part>`, one part; `ui/ds/utils` and `ui/ds/icons`; `ui/parts` → `src/parts/index.ts`, Nemia's own parts; `ui/facts/<name>` → `src/facts/<name>.ts`, what they read, one file each; `ui/stories/<name>` → `stories/`, what a story or a test shares, for those files alone; `ui/styles.css` → `styles/styles.css`, the one sheet a surface imports. |
| `apps/api` | The workflows behind HTTP, and the feed as a stream, read through the orchestrator's live reader (`followFeed`) on the hub its daemon publishes to. | Its routes. |
| `apps/web` | The board people look at. It talks to the api over HTTP, decodes each answer it reads with a schema of its own (`effect`), imports none of our packages but `objects` and `ui`, names no store path, and builds no command of its own: a command or a store folder it shows is text the api answered (`STORE_PATHS` and `COMMAND_TEXT` in `apps/web/test/structure.test.ts`, both empty). | Its pages. |
| `apps/cli` | `nemia` and `wf`, as a client of the api, beside the board: every store verb is the client's, its words `objects`' (`COMMAND_WORDS`, the names `MOVED_COMMANDS`), parsed, helped, run and printed here through the api serving the store over HTTP under every context, the person's files read here, a daemon started on demand where none serves; its reads (`doctor`, `daemon`, `READ_VERBS` in `apps/cli/src/route.ts`) and its own verbs (`CLIENT_VERBS`) ask the api too; a verb about this machine (`MACHINE_VERBS`) and a help of one run on the orchestrator's own CLI, spawned with the same words. `--local` is refused, naming the command without it, and a daemon of another release than the client's is refused, naming `nemia version`. A context of the client's own config (`apps/cli/src/context.ts`, kubectl's way, `nemia config …`, `NEMIA_CONTEXT`) names a remote daemon and a person's token for it: every command asks that daemon, a verb about the machine still runs here, and a word that is neither is refused, naming `nemia --help` and `NEMIA_CONTEXT=local`: nothing is forwarded. It imports no package of ours but `objects`, and nothing of the api. | Its commands. |
| `packages/sdk` | What a person writes a program with, published to npm as `@nemia/sdk`: which question a hook is asked, what its answer writes, the place kept in the events, and the build that writes a program's bundle and its `program.yaml`. | `@nemia/sdk` → `src/index.ts`, `@nemia/sdk/run` → `src/run.ts`, and the `nemia-sdk` command. |

`packages/sdk` is above the api as the board and the cli are, and nothing of ours is above it. It reaches the api over HTTP alone, with
the token the program is given, and takes the shapes of what is served from `objects` by `import type`: no value of ours and no `effect`
is in a program (its lint block, proven by `packages/agent-orchestrator/test/imports.boundary.test.ts`; the entries:
the orchestrator's `contract.test.ts`). So it calls `fetch` in one file, `src/api.ts`, and not `objects`' typed client, which adds over a
megabyte of code and 55 MB of memory to every program; `packages/sdk/test/requests.test.ts` holds each call to an endpoint of the `Api`.

`apps/docs`, the documentation site, sits beside the layers and is none of them: it imports `ui`, by its entries, to draw a
closeout's parts as the board does, and no other workspace package (`apps/docs/test/structure.test.ts`); the rest it reads as the
repository's text at build, by path from its root. Its pages draw each state
machine from between its `diagram:<name>` markers in the package docs, never from a copy (`apps/docs/src/mermaid.ts`).

The order is `web, cli → api → orchestrator → runtime`, with `objects` and `ui` at the bottom beside the runtime. Each layer reaches exactly the
one below it, and nothing reaches up or skips one; the objects are the one exception, the words every layer above the runtime shares:
the web, the cli, the api and the orchestrator each import them through their one entry, `objects`, values included, and never a path
into them, and the runtime never imports them (`packages/agent-orchestrator/test/imports.boundary.test.ts`, the orchestrator's and the
runtime's `contract.test.ts`, the web's and the cli's `structure.test.ts`). `ui` is reached by a surface alone: the web and the docs import it by its
entries, and the cli, the api, the orchestrator and the runtime never do (each one's lint block and `imports.boundary.test.ts`; the
entries: the orchestrator's `contract.test.ts`):

- the web reaches the api over HTTP alone, and the shapes of what it serves by `objects` (`apps/web/test/structure.test.ts`, and the
  web's lint block);
- the cli reaches the api over HTTP alone, the shapes of its answers by `objects`' Schemas, the store's
  daemon by its lease (`daemon.json`'s `url`) in `src/where.ts`, and the in-process path by spawning `agent-orchestrator/bin` from
  `src/local.ts` (`apps/cli/test/structure.test.ts`, the cli's lint block, and the resolve in
  `packages/agent-orchestrator/test/contract.test.ts`). That path runs the verbs about this machine alone; every store verb is the
  client's, through `objects`' one typed client of its `Api` (`apiClient`), which the board makes too and nothing else builds
  (`tools/guards/test/one-api-client.test.ts`);
- the api reaches the orchestrator's public entries alone (the entries: `packages/agent-orchestrator/test/contract.test.ts` and the
  api's lint block; that its source imports no runtime: the api's lint block, proven by
  `packages/agent-orchestrator/test/imports.boundary.test.ts`). The api's source reaches only the orchestrator; its tests may import the
  runtime's public entries to build fakes;
- the orchestrator reaches the runtime's behaviour through its one client, `src/runtime-client.ts` (`CLIENT` in
  `packages/agent-orchestrator/test/boundary.test.ts`), and its vocabulary through its pure door, `agent-runtime/vocabulary`, from
  any file.

Spawning a package's `bin/` — `nemia watch --once` in the web app's e2e test, say, or the client's old path — is using its CLI, not
importing it.

## Who owns what

The runtime owns how a session runs; the layers above own what it means. The Kubernetes test settles a new field on the runtime's
task: if the Pod spec (`core/v1`) has one — a container's command, args, env, volumes, restart policy, resources, priority — it is the
runtime's. Where a session runs is the runtime's too, a backend it chooses alone (`packages/agent-runtime/src/harness/backend.ts`,
`packages/agent-runtime/docs/backends.md`): no task, step or workflow names one. It walls
wherever the machine can; whether a session may start where it cannot is asked of the layer above at each start
(`EngineOptions.wall.bare`), which answers with a person's word on the store (`nemia bare`, `packages/agent-orchestrator/src/wall/`).
A factory's programs and the machine's own jobs (a need's fix, a server's upgrade) run on the host backend always, by the engine's harness
map alone (`privileged`, `HARNESSES` in `packages/agent-orchestrator/src/runtime-client.ts`).

A branch's own code never runs there. What the daemon installs for a run (`src/workspace/install.verb.ts`) and the line a program needs run in a
run's folder (`POST /api/namespaces/{ns}/runs/{name}/exec`, `nemia exec`, `src/exec/exec.verb.ts`) are each a task on the `check` harness,
the install at a check's rank and the line ahead of every session that waits. Both are walled as a check is: the folder and a cache of the run's own written, the network open, no sign-in and an empty home. A program
keeps what needs its sign-in, the commit and the push, and hands over the rest.

**Above the runtime by design**: run slots, worktrees, a run's setup, where a run's branch stands, what a check means, budgets across tries, gates, the
inbox, factories, stats, agent definitions.

**A machine's needs, the readiness read, fixes and tickets are the orchestrator's** (`src/needs/`, `src/pairing/`): whether a need
holds a run is a meaning, decided in `assess` beside a person's hold (`needsHolding`), its checks run by a sweep beside the passes
(`src/needs/needs.verb.ts`, `src/needs/sweep.verb.ts`) and handed to the pass level-triggered; a fix is filed on the runtime as a
`machine` task, whose output is the runtime's; a pairing or a first-visit link mints a person token at its claim through the token
store; a file's upload link and a factory's export link, tickets too, mint none, and their claim answers who asked for them. A harness's install and sign-in are needs too, declared by its runtime adapter (`HarnessDeclaration.needs`, on the vocabulary
door) and read above it only through `HARNESS_DECLARATIONS` (`harnessNeedsOf`, `src/needs/harness.ts`): the orchestrator, the api, the
client and the board name no harness. Where a harness's program is run from is the runtime's, by the Kubernetes test (a container's
command): `EngineOptions.harnessBin`, the tools folder's `bin`, looked in first at every spawn. The runtime adds one read, Codex's
sign-in (`codexSignIn`), which the spawn's refusal shares. The api
serves them and lets three routes through with no token, each named by its method and path (`POST /api/pairings`, `POST
/api/pairings/:id/claim`, `POST /api/links/claim`; `needOf`), each judging its own secret; it refuses a public or wildcard bind at its start unless acknowledged (`NEMIA_BIND_PUBLIC=1`), as `nemia service install` does.

**A condition a step waits on, and the programs that write it, are the orchestrator's** (`src/condition/`, `src/program/`): what a
written condition means for a check is decided from the run's record alone (`conditionStanding`), and kept as a file of the run's asks
laid on the record as a person's route is; a decided one is filed as a check's task. A template's programs are kept running by a
program controller (`src/controller/program.verb.ts`), each as a task on the `program` harness (the command harness in a pool with no ceiling) the runtime restarts (`restartPolicy: 'Always'`: how often and
how soon are the runtime's, which task runs is the controller's).

**Each run's judgement is the orchestrator's, held in memory by the daemon that serves it — the informer** (`Informer`,
`src/rest/informer.verb.ts`): a per-daemon cache of each run's judgement, filled by the tick's pass as it judges each run it reads, and
read by the api's run object and its sub-resources (tries, a try, a closeout, told), so a request and the tick never judge one
run twice in a pass. An entry is served while the inputs it was judged on still stand — the run's stamp, its tasks on the engine's
feed, its branches' tips, its factory's programs where it waits on one — and a write made through the api drops its run's entry, so the run is judged again at once. Nothing of it
is on disk: a restarted daemon rebuilds it from its first pass, and a cold answer equals a warm one. Where no pass holds a run — a
read of the CLI in process, `--local` — the run is judged on demand. The api holds one per app (`apps/api/src/layer.ts`); the tests
that tick judge every answer from it afresh too (`WF_VERIFY_REST`).

**A long-lived Claude Code session runs attached, by the runtime's own rule** (`attachedLongLived`,
`agent-runtime/src/harness/claude/code.ts`): a task filed `restartPolicy: 'Always'` is spawned on the Agent SDK's streaming input
while a holder of this store holds its sessions, and where none does its spawn is refused, `unstartable`, naming the holder to start
(`LONG_LIVED_UNHELD`). Every other Claude Code session is a job on the Agent SDK too (`bin/ae-claude-job.ts`). Nothing above the
runtime asks for it, and no field says it: the policy is the Pod spec's, and how the session is run is the runtime's. A turn's end is
not that session's end — its run file says `idle`, its input stays open, and an `is_error` result (an interrupted turn's
`error_during_execution` among them) fails nothing — so the sighting of such a session is `input-required`, which `decide` reads as
idle (`idleOf`), with `held` and the holder's `pid` on it.

**The claude.ai bridge of any Claude Code session is the runtime's**, opened through the Agent SDK's own control request on the
`query()` object at the session's `system`/`init` message (`enableBridge`, `bridgeDue`, `src/harness/claude/session-bridge.ts`), for
a job and a held session alike; its facts kept on the run file (a job's on the bridge file in its run's own folder) and its link answered on the
sighting. A job's bridge closes with it. A session whose SDK carries no such request runs on without one and says why.

**Ending the turn a session is in is an engine verb**, `interrupt` (`src/service/interrupt.ts`): the turn of the attempt in flight
ended through its harness, the session left open to hear the next words, journalled nowhere — the next pass reads the session's state as
it reads any other — and refused in words where the harness cannot end a turn without ending its session. The orchestrator's `chatStop`
asks it and records the stop for the person (`src/chat/chat.verb.ts`).

**A harness's trust of a folder is the runtime's to read and to give** (`trustedFolder`, `folderTrust`, `trustFolder`,
`agent-runtime/src/harness/trust.ts`: one key of the harness's own file, every other kept), and **the repository a folder is in is the
place's to answer** (its `root` verb). The orchestrator asks both when a place joins a factory, from one function (`trustPlaces`,
`src/trust/trust.verb.ts`), and says no harness's word of it: every sentence that names the harness, its file or its key is the
runtime's, carried whole (`HARNESS_WORDS` in `packages/agent-orchestrator/test/words.test.ts`).

**A factory's MCP servers are the orchestrator's record and the runtime's bytes.** The record is a row of the keyspace's `servers` table
(published under the key `/registry/servers/<name>`), read and written by `packages/agent-orchestrator/src/factory/servers/` — its store taking the store's root as
a required `home: string`, as every store function does since the root became a service (`StoreRoot`). What a session is handed is the
runtime's: `mcpServerOf` (`agent-runtime/src/harness/mcp.ts`) is the one producer of a server object's bytes, in one fixed key order,
feeding both the session's `Options.mcpServers` and the state read, because the harness files a sign-in under those bytes and two
spellings are two servers to it. An agent's `mcp:` name resolves against the factory's record and the library servers it added, and
nowhere else (`serversOf`, `src/filed/filed.ts`): no `.mcp.json` is read, and a name the factory does not hold is refused at the write. **A local server is recorded as a
package at an exact version, and its install is the orchestrator's**: one keeper of the daemon (`src/factory/local-servers/keep.verb.ts`) is the one
writer of the packages' folder, `tools/mcp/npm/` under the store's root, by walled tasks of the engine; the runtime is handed a plain stdio server, its
program's absolute path in place, and knows of no registry and no version. A server a factory adds from the library is a link where it is
remote, and a copy in the add where it is local (`copyOf`, `src/library/library.verb.ts`): what a step starts changes only by an add. No state read is handed one, since a harness would start it
outside the step's wall. **The state of a
server is an engine read verb**, `mcpState` (`agent-runtime/src/service/mcp-state.ts`): `mcpServerStatus()` is a method on the Agent
SDK's `query()` object, so only the runtime may ask it, and it travels runtime → orchestrator (`src/runtime-client.ts`) → api → board.
The states are the harness's own words — `connected`, `needs-auth`, `failed`, `pending`, `disabled` — carried whole and never worded
again above, and a look that failed says the state is unread, which is not an absence. **A sign-in is four engine verbs**,
`mcpSignIn`, `mcpSignInState`, `mcpSignInCallback` and `mcpSignOut` (`agent-runtime/src/service/mcp-sign-in.ts`), since only the runtime spawns Claude Code
or holds an SDK session. Its road is chosen from what the server's provider advertises (`routeOf`, `agent-runtime/src/harness/mcp-device.ts`, RFCs 9728
and 8414). **By a code** (the device grant, RFC 8628, where `oauth.clientId` is named and the provider offers it): the runtime asks the
provider for a code, answers it with the page to type it at, polls in memory by the server's name, holds the token and its refresh in a
file of its own under the engine's root (`harness/mcp-token.ts`, mode 0600), and refreshes it with no person present, under a lock, before
a session starts and on the engine's tick while sessions use it (`service/mcp-refresh.ts`). A session never refreshes: it is given the path of a file
that holds the access token alone, whose folder is all the wall grants of it, and a `headersHelper` that reads it (`bin/ae-mcp-headers.ts`,
`SpawnRequest.mcpTokenFiles`, a runner wrapper like telemetry, never the task's journalled `config`), which Claude Code runs at each
connection and after a refused call, so a session that outlives its token reads the new one. **By the browser** (every other server): it holds a session asked `mcpAuthenticate` in memory by its
callback port until the server reads `connected` — or until the person pastes the address their browser was sent back to, which
`mcpSignInCallback` checks against the redirect the sign-in asked for (`callbackRefusal`, `agent-runtime/src/harness/mcp-callback.ts`)
and hands to the held session's `mcpSubmitOAuthCallbackUrl` — and signs out through a `claude mcp add` then a `claude mcp remove --scope
local`. Claude Code files that sign-in in its own credentials file, beside the account's login, and no walled session is granted the file: it is given
a copy of the access token of each server its task names, by the same `headersHelper`, and of the login without its refresh token
(`harness/claude/handed.ts`), and Claude Code, run outside the wall, refreshes them. Codex's sign-in is copied the same way, without its refresh token, for a walled Codex session (`harness/codex/handed.ts`). A waiting sign-in of either road is cancelled by `mcpSignOut`, and read again by `mcpSignInState` on every load. The word held for a server's sign-in moves only by `signInMove` (`agent-runtime/src/service/sign-in-machine.ts`, proved by `contracts/mcp-sign-in.contract.ts`). No secret is
shipped or stored: the api and the board carry a code or an address to open and a state word, never a secret or a token.

**A factory's Secrets are the orchestrator's, and what a server is given them by is the runtime's.** The values are files behind one door,
`packages/agent-orchestrator/src/secret/secret.store.ts`, never in the database; the shape of a reference is `objects`' `EnvValue`. The runtime knows
no Secret: a local server of a task's config has a `secretEnv` of names, and a remote one a `secretHeaders`, which it asks the engine's `secrets` for at
each spawn, take-up, state read and sign-out, and gives that server's process, or its connection, alone. A program's `env` reaches its process the same way, a `secretEnv` on its task; whether one with a key that has no value is filed is the orchestrator's (`programsDue`). Whether a harness can is its `serverSecrets` capability, which the orchestrator reads at the write.
The runtime also masks what its `secrets` answered, whoever's it is, in what it records and serves of the session given it
(`agent-runtime/src/harness/secret-mask.ts`); the orchestrator says which of them keep a session's tools' inputs out of its telemetry (`undetailed`).

**An account sign-in is four more engine verbs**, `harnessSignIn`, `harnessSignInState`, `harnessSignInCode` and `harnessSignInCancel` (`agent-runtime/src/service/harness-sign-in.ts`), for a harness whose declaration marks a sign-in fix `account`: Claude Code's own `/login`, driven through the SDK (`agent-runtime/src/harness/claude/login.ts`), whose address the board shows and whose one-time code the person pastes back, read by `claudeLoginCodeOf` (proved by `contracts/claude-login-code.contract.ts`) and kept nowhere. Its word moves by `signInMove` as a server's does, nothing journalled. Claude Code reads the token variable before a stored sign-in, so the orchestrator takes the kept token away when one connects (`dropKeptToken`, `agent-orchestrator/src/sign-in/account.verb.ts`), and refuses a start while the service's own environment sets it (`keptTokenOriginOf`, proved by `contracts/kept-token.contract.ts`). The api serves it under `readiness`, `admin`'s alone, and the MCP port offers none of it.

**Where a run's work lives is the place's**, an interface the orchestrator owns and asks (`PlaceService`, `src/place/place.store.ts`:
`ask(verb, request)` and `askNow`, over the contract of `src/place/place.ts`), required by every program that asks it and with no
default: the daemon, a CLI command, the api's layer and each test give one by name, and a program given none does not compile
(`src/place/place.store.test.ts`). Git is one place, in code outside `src` (`packages/agent-orchestrator/place/git`), one object for
every factory and repository of its process, a question a call that runs git and no process between
(`test/git-ask.boundary.test.ts`); it is given as `gitPlaceLayer` by `src/place/builtin.verb.ts`, the one file of `src` that imports it (`placeBreaks` in `test/boundary.test.ts`),
so no `src` names git (`test/git-calls.test.ts`). A place declares its own name and what it is for (`PlaceDeclared`), and is served read only as the kind `Place`
(`src/place/object/place.verb.ts`), with the factories that use it (`contracts/place-users.contract.ts`). What commits hold at paths is its verb `read`: for each commit and path asked at once,
whether a file is there, an id its content alone gives, so two versions are compared with no bytes read, its size, and its bytes up to
the size asked, in as many processes for fifty paths as for one. The test place is a second one, beside it (`packages/agent-orchestrator/place/memory`,
`testPlace()`): it answers the same verbs from memory, in real directories and with no process, new for each test, and no file of `src`
or `bin` imports it: the door gives git alone (`placeBreaks`). A test of another package takes it through the package's
`agent-orchestrator/testing` entry, as the api's do (`apps/api/test/placed.ts`). One table of walks holds it to git (`test/place-walks.ts`): each walk
has the one answer both places must give,
`test/git-place.boundary.test.ts` asks them of git and `test/place-contract.test.ts` of the test place, where a lie about any verb
fails a walk and a verb with no walk is named. A test is given the stand-in, and one that reaches the real thing says so by its name,
`<what>.boundary.test.ts`: `test/stand-ins.test.ts` reads the runtime's, the orchestrator's and the api's test files and refuses git,
a process, the real place, the real engine and a hand-made engine in any other, against a baseline that only shrinks
(`test/stand-ins.baseline.ts`), and refuses a stand-in whose contract no boundary test walks whole. The engine's stand-in is the
runtime's, `testEngine()` behind `agent-runtime/testing`: it keeps `file`, `view`, `list`, `unfinished`, `stop`, `logs`, `feed`, `output`, `outputPage`, `say`,
`forget` and `kept` by hand, and one table of walks (`packages/agent-runtime/test/engine-walks.ts`) holds it to the real engine, asked of
`Engine.layer` in `engine-contract.boundary.test.ts` and of the stand-in in `engine-contract.test.ts`; what it cannot say is declared
there (`APART`), and a runtime test builds the real engine, never the stand-in (`takenBreaks`). Two things are given up on purpose. *A team's own place as a folder of scripts*: a
place is no longer a skill's `scripts/<verb>.ts` declared by a `place.json` and run as a process a question, so a team cannot bring
one as files; another place is code that implements `PlaceService`, given as a layer where the program is composed. *A place frozen
per run*: a run copies no place and its record names none (`test/start-place.boundary.test.ts`), so a run in flight is answered by the place
of the process that asks, the release installed, and a change to the place reaches it at the next restart.

**A loop's rounds** are the orchestrator's, counted off the looping step's tries that went `cause: 'round'` (`roundIn`,
`src/status/status.ts`): a reviewer's `again: true`, and a person's `nemia retry --round`. A merge of the base (`nemia refresh --base`, `src/merge/`) is
no round: the loop's target is filed again to merge the base at the commit a trial merge read, its try `cause: 'merge'`, the run's
`baseRef` moves to that commit, and the reviewer after it reads the merge; a finding of it with `again: true` is a round, counted as any
(`test/merge-round-walk.boundary.test.ts`, *a merge send-back leaves the round count unchanged*). A merge may be asked by any caller its role allows, after the loop's later steps were filed: each that is filed and not at work, a wait node among them,
is moved behind with `cause: 'merge'` and runs again once the loop is verified after the merge, and only one still at work holds the merge off until it ends
(`followerHold`, proved by `contracts/merge-follower.contract.ts`). A merge of work that merges cleanly is refused where nothing is
said with it, pointed to `nemia decide`, which says how the branch merges by hand. With words (`--message`), the work is sent back even then: the target is
handed them under `## Sent back`, and the reviewer the commits since the head it read (`mergeTaken`, `contracts/merge-taken.contract.ts`). While a merge is asked, `nemia retry --round` and
`nemia approve` of its loop out of rounds are refused, since either would drop it; `nemia decide` offers the merge wherever the verb would take it.
A no at a gate that asks for files (`gate: { files }`) sends the work back by the same ask, which then carries the gate and the files accepted (`src/gate-files/answers.verb.ts`); so does a no to a file the gate only showed, until the run's work is on its base. The files are
the place's to read: its `changed` answers each one the branch changed since the commit it shares with its base, with its content.
A check that waits on a condition is judged again by the tick once that condition is written again (`conditionRejudged`,
`contracts/condition-rejudged.contract.ts`): the program that writes it never asks a try, which is a person's.

**In the runtime since platform slice 3**: session admission and pools. The runtime admits a queued task under the engine's ceiling
and its harness's pool, the highest priority first (`agent-runtime/src/core/admission.ts`); the orchestrator hands it the ceiling
(`WF_MAX_CONCURRENT`) and files each step's momentum as its task's priority, and keeps its run slots (`src/cap/cap.ts`, `WF_MAX_RUNS`). A
turn carries a priority of its own where its answer gives one (`Engine.answer`'s `priority`), and the engine keeps room for the turns
at a priority or above (`keptRoom`: places beyond the ceiling, memory within the machine's room), kept by admission alone, and may
lend that memory, never the places, to the pools the orchestrator names (`memoryLentTo`: its checks); while it is
`unschedulable` for a pool, the wait of every queued task there says so: a pause is so for every pool but `machine`, the server's own jobs. Which turn is a person's, and the room's size (`ASKED_PRIORITY`, `WF_KEPT_TURNS`),
is the orchestrator's (`storeAdmission`, `src/runtime-client.ts`).

**A call's admission** is split: running a command before a session's call and rendering it per harness is the runtime's
(`config.callAdmission`, `agent-runtime/src/harness/admission.ts`; Claude Code's hook, `ae admission`), as a probe's `exec` is the
kubelet's; what a call of the table means at a run's state is the orchestrator's, pure (`admissionOf`, `src/admission/admission.ts`),
served by `nemia admit`. It asks a call whose run it cannot read (`Scope`), naming no agent. The static rules of an agent that runs `nemia` are derived from each
command's class (`nemiaFence`).

**The policies** are the person's and the orchestrator's (`src/auto/`, a folder named as the store's `auto/`): an agent's proposal (`auto/<agent>.proposed.json`, written
by `nemia policy propose` alone) and the person's confirmed list (`auto/<agent>.json`, written by `nemia policy confirm` and `nemia policy
drop` alone, classed `ask` and asked every time, `asksAlways`; a confirm carries the words the person read, refused once the rule
reads otherwise), the builtin rule in force while none is confirmed
(`DEFAULT_POLICY`). Whether a rule allows an answer is pure (`allowedBy` over `Facts`, `src/auto/auto.ts` and `facts.ts`); the facts are
read off the run by a verb (`seenOf`, `src/admission/seen.verb.ts`), and admission gives unasked what the list allows in a run at
`auto` (`nemia admit --auto <agent>`), naming no agent of its own.

**The store's files are one layer's** (`src/store-files/`): what makes, opens, moves or removes a path the store keeps
is a function of it, and `test/store-paths.test.ts` refuses a call elsewhere that hands `fs` such a path, itself or through a function of the
same file, a function an object of the file holds and is called on it, a loop's variable, the callback of a list's method or a destructured
variable, no file excepted. The test does not follow a path through the callback of any other call (`Effect.map`, `then`), a parameter of a
function an object holds, such a function named and called later, a function of another file that is not one of the layer's, one its object
holds among them, or a path read back from a record, and code outside the layer still reaches one so. What writes there: a run's place
and its installs, inside its worktrees. The rest only looks or reads, as the disk sweep's walk, the sizes teardown and
`nemia prune` measure, `nemia exec`, the pictures a session is shown and the workflow read from `frozen/` do.
What the store keeps is of six classes by who writes it, each
living in one place (`FILE_CLASSES`), and what stays in files is listed with why (`STORE_FILES`); both are drawn in
`packages/agent-orchestrator/docs/database.md`. A file a step leaves is a product, and has a
row under the run: listed level-triggered by `productSweep`, its state moved by one function (`productMove`) and written by one store. A
folder a run leaves behind (a work folder, a worktree, its installs, a transcript) is a byproduct and has one row, none for a file in it:
the same look says which there are (`runFolderOf`, `folderWritten`), and `disk` hands the layer the sizes its one walk read of a run at rest.

**The daemon and its lease** are the orchestrator's (`src/daemon/`, `up` in `src/daemon/up.verb.ts`): one store takes one daemon, which
holds `daemon.json` (its pid, `by` and the `url` an api serves at) and ticks. The api's process is that daemon unless started with
`--no-tick` (`apps/api/src/main.ts`), and `wf up` is it on a machine that serves no board; each refuses the other while it ticks. A board
served by the daemon keeps its store ticking; a board served with `--no-tick` ticks nothing, and a run filed on it moves on the daemon's
next pass. Beside its passes it tears ended runs down (`teardown` in `src/teardown/teardown.verb.ts`, forked by `up`), reading the rows
that are due and no others and asking `nemia prune`'s own judgement of each, a few runs a sweep; and it measures what the store takes on the disk, part by part and by factory
(`disk` in `src/disk/disk.verb.ts`, forked by `up`: a sweep of its own after the first pass and every ten minutes, whose reading each
pass keeps in the series and no pass walks; what that walk met makes the files and their rows agree, `straysSettled`; it asks the runtime what it keeps by task, `kept`, and says the engine's folder and the
sessions' records by the factory of the run that filed each task). `storageNow` (`src/disk/storage.verb.ts`) answers the last reading
kept, each part with what becomes of it as the code that removes it says, and walks nothing: the api's server read carries it.
What Nemia's work fills outside the store is sized by a scan a person starts (`src/scan/`), in a worker thread that alone reads the folders,
names and sizes only: the factories' volumes, the runtime's store apart and the command line's cache, never a harness's own folder nobody
mounted. Its file, `storage-scan.json`, is its whole state, so any process that serves the store reads, follows and stops it. A person may run it as a login service (`nemia service install`, `src/service/`), which runs the same daemon and hands the
lease over only when told: from the checkout, or, run from an install, from `releases/current`. `nemia service restart`
(`src/service/restart.verb.ts`) restarts the service's daemon as a take-over does (`takeOver`, `src/service/takeover.verb.ts`, shared with
`nemia service install --take-over` and `nemia upgrade`): the store paused unless a person's pause stands — a pause with no timeout,
so nothing new is filed and the jobs and the checks run on, untouched, a check among them, and are not waited for — the daemon's own sessions (`restartPolicy:
'Always'`) held by the holder's drain and their calls in flight waited for up to the timeout (`--timeout <d>`, else the store's, `nemia
pause-timeout`), SIGTERM, the holder's let-go parking each session for the next, the unit started, and the store resumed once the new daemon
has completed its first pass, which resumes each parked session as the same try on the release it runs — refused, naming its log,
when it does not. The take-over's pause and its drain each name the process that put them, and end with it: the daemon's next pass
lifts a pause whose process is gone, and the runtime holds no call by a drain whose putter is gone; a daemon started by hand is named with the take-over that hands it to the service. A person's pause (`nemia pause`)
parks every session, a job or one living in the daemon, at its tool call's end through the runtime's sessions' drain
(`drainSessions`), the timeout bounding the calls in flight; `nemia get runs` and the board say such a step `paused` (reason `Paused`). A release is a tag built and
checked under the store (`src/release/`): `nemia upgrade <tag>` exports it clean, builds it into `$WF_ROOT/releases/<tag>` on a trial store, switches the pointer `releases/current` by a rename
and restarts the service onto it; `nemia version` says what runs and what the pointer names, and the lease keeps its daemon's `release`.
An install may instead come as an archive, built once per platform by the repository's release workflow (`tools/release/archive.ts`)
with its own Node, production dependencies, the board's built pages and a `release.json` saying `from: 'archive'`, its platform and its
download base: `install.sh` unpacks it into the same `releases/<tag>`, and `nemia upgrade [<tag>]` downloads the next (the newest where
none is named), checks its sum and switches the pointer as a build does (`src/release/archive.store.ts`). Moving forward the store is
read in place; going back is refused past the oldest release that reads it, which `$WF_ROOT/store.json` records and each daemon raises
to its own release's floor as it takes the store, never lowering it (`src/release/floor.ts`). An archive install's daemon asks for the
newest release every six hours unless `NEMIA_RELEASE_CHECK=off` (`src/release/check.verb.ts`), which `nemia version` and the board say.
The daemon, however started, loads the person's own sign-in token from its 0600 file (`nemia claude-token set`, `loadClaudeToken`,
`src/sign-in/`) into its environment, which that harness's sessions inherit it from, where none is set; it never sends, logs or serves it, and warns once of one
near or past its year, read off the file's write time alone. A factory's
repository named by its git URL is cloned under the store's `clones/<host>/<path>` by the place's `clone`, at `nemia factory add` and `apply`, typed on the
daemon's machine or sent to its api (`factories.create`), and made again by a daemon sweep when its folder is gone (`src/factory/clones/`), with the machine's own git credentials: Nemia holds none.
A Codex step is refused at its spawn while `codex login status` says Codex is signed out (`prepare`, the runtime's
`harness/codex/codex.ts`). `nemia service install
--size auto` sizes the sessions at once and each one's memory limit to the machine (`sizedFor`, `src/service/sizing.ts`).
A release that is not current, not among the two newest, and that no running Nemia process nor session in flight runs on is removed
after `nemia upgrade` and on a sweep of the daemon's every five minutes (`retain`, `src/retention/retention.verb.ts`).
The same sweep removes what a crashed upgrade left — a build's folder or a pointer link whose process is gone — and build logs older
than 30 days (`sweptLeftovers`).
A checkout is refused a store whose pointer names an install, but for `version` and a help, unless `NEMIA_ON_INSTALLED=1`
(`trialRefusal`, in the CLI's `main` and the api's). Where nothing ticks the store, a command whose work waits on the next pass (`ticks`
in the command table) starts the daemon before it runs (`ensureDaemon`, `src/demand/demand.verb.ts`): the store's login service where
one is installed, else the daemon that service would run, detached, into `$WF_ROOT/daemon.log`; the CLI's `main` alone does, since the
api is the daemon, and Nemia's session turns it off (`NEMIA_DAEMON_START=off`). However it was started, the daemon reads its own log off
where its own output goes (`daemonLog`, `src/daemon/log.verb.ts`): a file by the runtime's bounded `filePage`, or systemd's journal by
`journalctl`; `GET /api/daemon/log` serves it a page at a time.

**A journal's bodies** are the runtime's storage: each long text of a line kept once, under the sha256 of its text, resolved on every
read and removed only by `sweep` (`agent-runtime/src/core/engine/bodies.ts`, `ae sweep`). Where a brief is cut is the orchestrator's
(`briefParts`, `src/brief/parts.ts`), filed beside the whole brief as a hint the runtime refuses unless the parts join into it.
A task's journal, its session files and its feed lines are removed only by `forget` (`agent-runtime/src/service/forget.ts`,
`ae forget`), and only of a settled task; a body still only by `sweep`. Which tasks a run removed had is the orchestrator's: `nemia delete runs`
asks `forget` of every task its record names, and the tick asks again for one that had not settled (`src/forget/forgetting/forgetting.verb.ts`).
What all of it takes on the disk is the runtime's to say, by task (`kept`, `agent-runtime/src/service/kept.ts`): the harness it was
filed on, a task's journal, the bodies it is first to name, its sessions' output kept whole, its harness's other files, and the harness's own record of each session its journal names by id, never one
found by its folder, where a person's own sessions live too. Which factory a task is of, and which output is a check's, are the orchestrator's (`withKept`,
`src/disk/disk.ts`; `keptOf`, `src/disk/disk.verb.ts`). `forget` leaves a harness's record unless asked for it: once its task is forgotten no journal names it, and it is counted for no task.
What a harness recorded of a session is removed by the runtime alone (`removeRecords`, `forget` with `records`, `strayRecords`,
`agent-runtime/src/service/records.ts`), only from the harness folders a caller handed and the runtime's own, never from the machine user's;
which finished tasks' records go, and when, is the caller's.

**Logs and traces**: each layer logs and spans in its own words — the runtime its task, kind and attempt (`appendFields` in
`agent-runtime/src/core/engine/journal.ts`), the orchestrator its run and step (`advancePass`, `forStep`); each spans the work it does, never an item it looks at and skips, which it
counts as attributes on the span that skipped them (`kept` on the runtime's `tick`) — and the process chooses the
exporter: the daemon's provides `telemetryLayer` (`src/telemetry/telemetry.store.ts`), its lines always, OTLP only when
`OTEL_EXPORTER_OTLP_ENDPOINT` is set — its traces, its logs and every metric in its registry, the pass's and the steps' (`STEP_METRICS`,
recorded by the tick off what it already read, by factory, workflow, step, agent and outcome alone). A session exports to the same
collector: the orchestrator hands the runtime the endpoint (`engine(env)`), with `toolDetails` when the daemon's `NEMIA_TOOL_DETAILS` is
`1`, which the runtime says to a harness that can export its tools' inputs, and files a step's task with its run and step as labels
(`stepLabels`); the runtime, which alone knows how a harness is told, hands each session it starts the collector, those labels and its
`task`, and the filing's trace context, and a command none (`agent-runtime/src/harness/telemetry.ts`, `test/telemetry.test.ts`). A test's seat drops the address
(`agent-orchestrator/test/ambient.ts`, the api's `test/harness.ts`, the e2e's `apiEnvOf`), and a step's own probe is pointed at a
throwaway collector by name (`tools/observe/README.md`, *Point the daemon at it*).

**What a run gets of the daemon's environment** is an allow list, and the runtime owns it: a process started for a task gets the basics any
program needs, what its harness signs in by (`HarnessDeclaration.inherits`) and the names the engine was told to let through
(`EngineOptions.inherits`), never the rest (`inheritedEnv`, `agent-runtime/src/harness/inherited-env.ts`, proved by
`contracts/inherited-env.contract.ts`). The orchestrator names more: Nemia's own few and those the machine's owner lists in
`NEMIA_PASS_ENV` (`namesPassed`, `src/pass-env/pass-env.ts`, proved by `contracts/pass-env.contract.ts`). It gives a need's check the same
environment, and the doctor's `environment` piece says, by name, what stays behind. A factory names none: a value of its own is written in a
step's, a check's or a program's `env:`, and a token in a Secret.

**The feed** is the orchestrator's, each line written once, by the daemon but for a proposal's: `emitFeed` (`src/feed/feed.verb.ts`) appends a run's line to
the `feed` table of the keyspace — and the store's, its pause put or lifted (`{at, store: 'store', word: 'store paused' | 'store resumed', note}`, a put with `by` and `why` where the pause's file says them, offered
by the pass off the pause it reads) — and `up`, once it holds the store, a daemon's (`emitDaemonStarted`: `{at, daemon, word: 'daemon
started', note}`, the note saying how the one before it ended); each line is about a `Run`, `Step`, `Store`, `Factory` (its upgrade's conflicts pending or settled, `{at, factory, word, note}`, read
off the status its controller wrote), `Proposal` (filed, answered, applied or not, `{at, proposal, word, note}`, written by the Proposal door in
the transaction that writes the proposal, whichever process that is, and published to no hub) or `Daemon`, and each is the record,
logs it at Info with its labels, its reason, its type and its word, and publishes it to the process's hub (`FeedHub`, a sliding `PubSub` its layer builds,
`feedHubLayer`). A live reader in that process, `followFeed`, takes the hub's items and reads from the table what none brought — a line
the hub dropped, or one another process wrote — on a beat that reads the table's end: the api's `GET /api/feed/stream`, on the hub its daemon
publishes to, which takes a repeated `?selector=` in the same grammar as `nemia watch`'s `-l` and selects at the source, and says where
it has read to as a `bookmark` event carrying that cursor as its id. A cursor is opaque text over the id of a row (`f<id>`, `feedCursorText`, `src/feed/cursor.ts`, proved by `contracts/feed-cursor.contract.ts`): one of the byte-offset feed of before the table, one before the feed's floor (its lines dropped), or one past the end is answered `expired` — the stream says so once and follows from the feed's end — and a reader starts again from the end it is given. A reader in another process, `nemia watch`, follows that stream over the api, and reads the lease at a pace beside it,
printing `daemon down` and `daemon up` as the store's liveness changes (`livenessLines`, `src/cli/main.ts`): its own output, never a
line of the feed. `--json` prints each line whole with its cursor; `-l` keeps the lines a selector takes — `-l waits=person` the lines that wait on a
person.

**The lifecycle events** are ten lines of the feed a program follows, under a versioned promise (`LIFECYCLE_EVENTS`,
`packages/objects/src/words-lifecycle.ts`), and heard only by a selector that names `lifecycle` or the event's own reason. They are
written by the pass, never by the fold that words the feed for a person: `tellRun` (`src/run-events/run-events.verb.ts`) writes those due
through the Run door (`events.tell`), the lines and the run's row of `run_events` in one transaction, before the pass files anything.

**Subscriptions** are the feed said to a long-lived task: `nemia apply -f subscription.yaml` (`src/subscription/subscription.verb.ts`,
also `POST /api/subscriptions/:name`) puts a row in the keyspace's `subscriptions` table, the person's, and the daemon's deliverer (`subscriptionController`
in `src/controller/subscription.verb.ts`, forked by `up`; its read is `subscriptionsOnce` in `src/subscription/deliver.verb.ts`) follows the feed for each, writing where it is beside it
(a row of `deliveries`, its one writer, stamped with the subscription it is for). A subscription's filter is a list of selectors in the same grammar `nemia
watch -l` reads (`-l`, its `selectors`; the default `waits=person`), and the lines one of them takes in one read of the feed are said
to the task at once, in one message through the runtime's `say`, the routine lines riding them as a digest; with no wake, the digest is
said after `digestEvery` minutes. A record written before the selectors, which held a list of wake words, is converted to selectors on
every read and never rewritten (`selectorsOfWake`, `src/subscription/former-wake.ts`). A read is what the feed's reader handed on since
the deliverer last took, a pass's lines together, and no window waits for more. The cursor moves only once that `say` resolved, so a
message is told at least once, to the harness's inbox, and said again whole by a deliverer stopped before its cursor was written:
whether the session reads it is the runtime's (`agent-runtime/docs/open-issues.md`, #12, #14–#16). A subscription given an agent
(`--agent`, its `scope`) is told only of the runs and proposals whose factory a binding names that agent in, read as each line comes.

**Nemia**, the store's own agent, is the orchestrator's: a long-lived task the daemon's keeper (`nemiaController` in `src/controller/nemia.verb.ts`,
forked by `up`; its beat is `keepOnce` in `src/nemia/keep.verb.ts`) files while a RoleBinding or ClusterRoleBinding names her and stops once none does, level-triggered off the bindings (`nemia status`) and
her task's view, and subscribes to the feed under the name `nemia`, which no person gives or takes away; her subscription and her
scope carry her name, so a factory with no binding naming her is left alone. What she is
— her instruction, her fence and her skills — is built into the package's `nemia/` folder, outside `src`, and holds no word of this
repository's team (`test/nemia-shipped.test.ts`); how her session runs is the runtime's (`restartPolicy: 'Always'`, Remote Control,
and the attached runner that rule brings).
Her chat is the orchestrator's too, written over a long-lived task and rows of the store's database (`src/chat/`): projected on every
read from her transcripts across her attempts and the runtime's `said`, never a copy; what nobody else holds of it is rows of `chat_lines` and
`chat_reads` (`src/chat/chat.store.ts`): what the person writes and their read mark are theirs, written by the api's programs alone, and
said to her by the keeper's `sayOutbox` act, the one writer of the delivered marks, which reconciles with `said` before it says (`test/chat-writers.test.ts`).

**The library's writers** are the orchestrator's: an agent, a skill or a workflow of yours written, or removed, against the version it
was read at, and an agent of yours tried on a short brief, each one entry of the command table served on both sides
(`src/agents/library.verb.ts`, `src/skills/skills.verb.ts`, `src/workflows/workflows.verb.ts`), its handler refusing a place but yours. The
client (`apps/cli/src/commands/`) reads a person's file or draft folder, the api reads it into the kind's spec (`workflows.read`,
`agents.read`, `skills.read`) and the client writes it through the same `create` or `replace` the board sends; the api guards the write
and words the board's answer (`test/writers-cli.test.ts`, `apps/api/src/agents/writers.test.ts`, `apps/cli/test/writers.test.ts`).

**A proposal is how a factory's definitions change by an agent's hand**, and each layer owns one part of it. The kinds are
`objects`'s (`Proposal`, `packages/objects/src/proposal.ts`, its words closed in `words.ts`:
`PROPOSAL_PHASES`, `APPLY_AT`, `CHANGE_VERBS`, `PROPOSABLE_KINDS`, `PROPOSAL_REFUSALS`, `TOKEN_REFUSALS`, `STATUS_REASONS`, `CAUSE_CODES`, `ROLE_REF_KINDS`, `ROLE_ORIGINS`), and so is how one reads against its definition, line by line (`src/proposal-diff.ts`: the board draws it, and the list serves each change's `lines` counted by it, `proposalsCounted` in the orchestrator, memoized by revision), and so are the routes that
serve them (`ProposalsGroup`, `packages/objects/src/proposal-api.ts`) and the two refusals by who calls, `Forbidden`
(403, with its `reason`) and `Unauthorized` (401). The judgement is the orchestrator's, pure and proved, each typed by its contract under
`packages/agent-orchestrator/contracts/`: who may propose (`mayPropose`: any agent, in its own factory) and who may approve
(`proposalApproval`: the person, or at `auto` alone an agent whose roles grant it the approval (`create` on `proposals/approve`) and every change, as Kubernetes holds that no one grants what they do not hold, and under a rule for auto the
person confirmed, never its own agent's proposal), in `src/approval/approval.ts`; whether an approved proposal applies now, waits, is
stale, lapses or is dropped (`proposalApply`, `src/apply/apply.ts`); whether a change widens an agent's access (`accessChange`,
`src/propose/access.ts`); and what a rule for auto reaches past its agent's roles (`proposalRuleReach`, `src/approval/rule.ts`),
which `nemia policy confirm` refuses. Its programs (`proposeProgram`, `undoProgram`, `approveProgram`, `declineProgram`) each take their caller explicitly, and are named by the root
entry, `src/runner.ts`, each by name; the tick's proposals pass (`proposalsPass`, `src/apply/pass.verb.ts`, yielded by the tick
after it judged the runs) acts on every approved proposal each pass, level-triggered, its run's state as that pass judged it: a run that
succeeded applies a run-end proposal, one called off drops it, and one that failed, which can be retried, leaves it approved. An apply
claims the proposal (`applying`) before it writes an object, so a decline never leaves a proposal declined with its objects written, and
the pass fails a claim whose process ended. The phase is moved by one function, `proposalMove` (`src/proposal/machine.ts`), which the
Proposal door asks before each write. A write
goes through the doors of the kinds it changes (the Workflow, Agent, Skill and Factory doors), the Factory's wiring judged by
`wiringRefusal` as a person's is; what is the person's of a factory — its repositories, volumes, harness settings, revisions,
template, and an agent's custom instructions — no proposal carries, while the settings its workflows and template declare one does, and the removal of a file of its home nobody owns (`homeFiles`). An agent's fence no longer reaches the commands that write a
factory's definitions (`PROPOSED_INSTEAD` and `agentClassOf`, `src/admission/class.ts`): it proposes instead. The api's handlers serve
the two groups over those programs, reading the caller off the request, the undo among them (`proposals.undo` over `undoProgram`); the client's verbs are `nemia propose` (`-f <file>`, `--objects
'<json>'`, `--undo <proposal>`, which calls the undo, `--title <line>`, `--body <text>`, `--at run-end`) and `nemia proposals approve|decline` (a decline with `--message <words>`, why, kept in `status.declinedBy`; `apps/cli/src/commands/rest/proposals.ts`), whose words are also the MCP port's
`proposals_approve` and `proposals_decline`. On the board a person answers on the proposal's page or its card in Nemia's chat.

**The caller is the session token's to say** (`src/token/`). The orchestrator mints a token for each try it files, and one for
Nemia's keeper session, derived from the store's session key and the task's id, which the engine gives the session as `WF_SESSION_TOKEN`
at each spawn (the task names the secret, and no journal or feed line holds the token), and keeps only its sha-256 as the name of its record
(the row of `session_tokens` its digest names: the agent, factory, run, step and attempt, and the engine's task). The client sends it as
`Authorization: Bearer <token>` whenever the variable is set. Who calls is pure (`callerOf`, `src/token/token.ts`,
`contracts/session-caller.contract.ts`), judged afresh on every request by `sessionCaller` (`src/token/caller.verb.ts`): **no request
to the api is the person for presenting no token** — every route it answers, loopback included, needs one, and one presenting none is
refused `TokenRequired`; a token is its agent while its try is live — its run there, not called off, the step's current task the one
it was minted for, and that task filed and not settled (Nemia's, while her keeper session is the live one) — and refused otherwise,
`UnknownToken` or `SessionEnded`, which the api answers 401 (a session token's record is deleted by the token sweep, `src/token/sweep.verb.ts`, once `tokenLife` says it has ended: its task settled, its run forgotten or called off); a standing token may carry an expiry (`expiresAt`, an ISO time, kept beside `createdAt`; none, as in every record minted before, never expires) which `callerOf` judges on each request against the clock `sessionCaller` reads (`tokenExpired`, the one judge of the 401 `TokenExpired` and of the list's `expired`). A standing token is a user's: `nemia token add <name> --user <user>` mints one that signs in that user (a name the token proves, no stored object: Kubernetes' User), kept as
the row of `standing_tokens` its digest names, under the name of the device it is for. The owner is the user `owner`, bound to `admin` by the built-in ClusterRoleBinding `system:owner`, and a request with no token (an in-process program) is the owner too. The owner's tokens are the board's, paired or linked into its HttpOnly cookie; an MCP host's; and the store's own, `local`, which the daemon keeps the board's, paired or linked into its HttpOnly
cookie; an MCP host's; and the store's own, `local`, which the daemon keeps in `<WF_ROOT>/credential` (0600) at its start
(`credentialKept`) and the owner's `nemia` on that machine presents. A token of any other user (`--user`, with `--expires`) holds what the
bindings that name the user give (`nemia get rolebindings`, `clusterrolebindings`), and nothing the owner holds. `nemia auth whoami` (`GET /api/selfsubjectreview`) says
which user a token signs in, and `nemia auth can-i` (`POST /api/selfsubjectaccessreviews`) whether that caller may do a call, and which roles would allow it: every caller holds both, and the view catalog (`GET /api/view-catalog`, `src/view-catalog/`), which takes nothing and says nothing of the store, by `system:discovery`. A view's preview (`POST /api/view-previews`, `src/view-preview/`) says nothing of the store either, but works for its caller, so it is granted as a write of definitions is, to `edit` and `admin`: it fills the view by the code that fills a step's (`src/view-fill/`), and checks the sample against the schema sent, which can hold whoever checks with it, in a worker thread stopped at its time and its memory, two at once. The board's Tokens page creates one too (`POST /api/tokens`, the new-token sheet its Create token opens), shown once. Every other caller's call (a session's, a command node's, a program's, a user's) is judged after the same two
deciders, before any handler runs: the roles bound to it first (`callJudged`, over `callVerdictOf`; the access review asks the same, through `callReviewed`, and records nothing), where a call the owner keeps (classed `ask` or
`none`, `heldBy`) is refused unless a role grants it, at every access mode; a user other than the owner is held to its bindings alone
(`grantAnswered`), whatever its factory's access mode, the built-in bindings judged first with no read of the store; and a session's write into a factory other than its own, which needs a role even where the factory's access mode only records
(`by: 'outside'`). An answer to what waits on the person is granted by `admin` alone, but at a gate that names a role (below). The roles alone decide at the api; the gate rules
(`nemia policy`) stay beside them, in admission. A caller the
deciders refuse is a 403 with its reason. A session that drops its token is
refused, never the person; and every write the api takes records its caller as an actor (`actorOf`, objects' `Actor`), served beside
it and on the feed. A program run in-process, which reaches no api, is the owner (`OWNER`). Nemia's fence and the stats
reviewer's still deny any assignment before `nemia`, `Bash(*=* nemia *)` (`ASSIGNED`, `src/admission/fence.ts`; the planted lines of
`packages/agent-orchestrator/test/agent-fences.test.ts`). sdlc's agents and the instructions reviewer deny no such spelling: the wall
their sessions run behind hides the store's credential (`storeWall`, `packages/agent-orchestrator/test/check-wall.boundary.test.ts`),
so one that drops its token has none to present.

**A local install signs in with no token typed, and nothing is weakened for it** (a security change, reviewed as one, 2026-11-18). On a
person's own machine the token machinery stays whole and is never shown: the installer keeps the store's credential for the person's
`nemia`, and `nemia open` (`OPEN_WORDS`, `apps/cli/src/commands/rest/pairing.ts`) mints a first-visit link through `POST /api/links`
with that credential, or a remote context's token, and opens this machine's browser on it (`openerOf`, `apps/cli/src/browser.ts`,
`apps/cli/contracts/opener.contract.ts`: `open` on macOS, `xdg-open` on Linux with a display), printing the link only where none
opens. The link is single-use, lasts ten minutes and is claimed into the board's HttpOnly, `SameSite=Strict` cookie; on a laptop it is
under `localhost`, never `127.0.0.1` (`boardBase`). The api's 401 to a browser with no token, or an unknown one, says whether the store
is marked exposed (`exposed`, from `StoreConfig`), and the board's token page reads it: served on this machine alone, it names `nemia
open` and folds the paste field away; exposed, it keeps its words. The cookie renews itself: each `GET` the person's cookie alone
signed in sets it again for thirty days (`cookieRenewed`, `apps/api/src/server/renewal.ts`, `apps/api/contracts/cookie-renewal.contract.ts`),
level-triggered, so a board in use never meets the page; it ends with Settings' Forget (`DELETE /api/session`, which clears the
cookie and leaves its `board-<day>` token to `nemia token rm`) or with the token retired, refused `UnknownToken`, which clears it.
What is not weakened: every route the api answers still needs a credential on every store, loopback included (`needOf` and
`token-need.contract.ts` unchanged), since a web page open in the person's browser can send requests to a local port, and its
`SameSite=Strict` cookie and the unchanged write guard are what keep such a page from starting a run or approving a gate. Only a
user mints a link (the roles judge it, and a session, which has no user, is refused `NoUser`; `nemia open` is class `none`), a link's claim
mints a token that signs in the user who minted it, and renewal sets again only a person's token the browser already sent, by the cookie, on a read: no
agent's token is minted or renewed by any of it, and a session's or an agent's token kept in a browser lapses with its cookie. One risk
is left as the installer leaves it: the link is on the opener's command line for a moment, where another user of a shared Linux
machine could read it with `ps` and claim it first. Who acted stays readable (`actorWords`, objects): a write from the person's browser
is `the person, on board-<day>`; from their terminal, `the person, on local`; from an agent's standing token, `<agent>, by its token
<name>` (`the token <name>` where the agent is named after it); from an agent's session, `<agent>, of <run>/<step>`.

**A gate that names a role is judged where it is answered.** `gate: { role: <name> }` asks one more permission of an approval, of its take-back and of a send-back: `create` on `gates/answer` with the role's name in `resourceNames`, as Kubernetes asks an approver of a certificate for `approve` on the named signer. No endpoint serves that resource, so the orchestrator's verbs judge it (`answerJudged`, `gate/answer.verb.ts`), every door alike, against the bindings as they stand then, a user's hold that has ended (`expiresAt` on the subject) counting for nothing: it is dropped where a binding becomes a grant (`role/grant.verb.ts`), so every judgement of access agrees, with no pass and no timer; the run freezes the role's name alone. `admin` does not grant it: the owner holds it by the built-in `system:gates`, anyone else by a binding to a role that names it. The rule against escalation then keeps a non-holder from binding itself or minting a holder's token, and beside it a write that replaces or removes a holder's binding, or the role it names, asks for the same hold (`gatesJudged`); so handing the role on is one whole write of the RoleBinding named as the role, or of the ClusterRoleBinding for every factory, decided by `roleBindOf` (`objects`) for `nemia bind` and the board alike, with no endpoint of its own. A proposal is judged so as it is approved and again as it is written, and a factory's tree, which nobody's hold stands behind, hands no gate at all (`treeAccessOf`, `AccessHandsAGate`). No route, a person's or a condition's own, starts or skips anything past such a gate, and a run that has started keeps the role of each of its gates through a refresh.

**Roles judge access, and no caller grants more than it holds.** There is no route the person alone reaches: `admin` opens every route the
old owner-only guard closed, and the built-in `edit` and `view` grant none of them (the access resources, `ACCESS_RESOURCES`, the daemon's log `daemon/log` among them, and
the writes of the machine, `MACHINE_RESOURCES`, in `objects`' `request-attributes.ts`); the api refuses such a call at every access mode
unless a role grants it (`adminAlone`). One write no agent makes whatever its roles: letting sessions run with no wall, and taking that
back (`PUT` and `DELETE /api/wall/bare`, `bareChange`, refused `PersonOnly`). Kubernetes' rule against escalation holds beside it, in the orchestrator's pure
`escalationOf` (`contracts/escalation.contract.ts`): a Role, ClusterRole or binding is written only by a caller that holds every rule
it would grant, at its scope, until each end the write gives (`endsGivenOf`, `contracts/ends-given.contract.ts`; a role has no end), so
nobody hands on what they hold past their own end; a token is minted for a user only by a caller that holds every permission that user holds; a proposal is
approved only by a caller whose roles grant the approval and every change and who holds every rule of each Role and RoleBinding it
writes (`Escalates`, 403). No caller but `owner` mints or retires a credential that signs in `owner` (`OwnerCredential`). Nemia has no
`bind` or `escalate` verb. A user approves outright what its roles grant, but for the approvals kept below; an agent only under a rule a user
confirmed, in its own factory, and never its own agent's proposal. The MCP port lists to each caller only the tools its roles grant somewhere
(`grantedSomewhere`), since the MCP specification has no field to mark a tool unavailable; a call is still judged by the roles.

**Four acts are the owner's until it hands them on, and `admin` gives none of them.** Each asks one more permission, the one a gate that names a
role asks: `create` on `gates/answer` by the name of a built-in ClusterRole (`KEPT_ROLE_NAMES`, `role/builtin.ts`). `own-proposals`: a user
approves a proposal it filed. `wider-access`: a user approves one that widens access. `unvouched-code`: a user makes, upgrades or takes over a
factory where only a person files it (`personOnly`), or labels a catalog `official` or `trusted`, which is asked store-wide since the label
speaks to every factory, as is making a factory, which no RoleBinding can name yet. `factory-instruction`: any caller changes a factory's
instruction itself, by a write of its words or its place, of a setting the template writes it from, of the volume it is read in, of a first
writable volume that changes such a setting, or by an upgrade that changes its file (a takeover keeps the factory's own); and a user
approves a proposal of the Factory that changes it. An agent's approval asks none of the four: its confirmed rule judges it, so who
confirms such a rule is asked for the roles it hands on, in the rule's factory
(`ruleAsks`, `contracts/rule-asks.contract.ts`). The owner holds all four by
`system:gates`; anyone else by a binding in the factory, or store-wide, with an end or without one, and no factory's tree hands one. The
approvals are laws of `contracts/proposal-approval.contract.ts`, judged again as an approved proposal is written, so a role taken back before
then sends it back to waiting; the filings are laws of `contracts/person-files.contract.ts`; the rest is judged by `keptJudged`
(`role/kept.verb.ts`) at the write. A refusal is `Forbidden`, with a cause `Ungranted` for each role that lacks, and its remedies carry the
`nemia bind` line that hands it on. What the four do not hold: a direct write that widens access (`nemia apply` of an agent or a workflow by
a holder of `admin`); a second user who approves what the first proposed, where one person signs in both; a shell as the system user the
daemon runs as, which reads the owner's credential; the rules file, which `admin` writes; the words of an instruction a factory reads in
its repository, changed there by a commit; a factory deleted and made or imported again under its name, with another instruction or
other code, an import asking none of the four; and a rule for auto confirmed before, which stays in force until it is dropped.

**The person's folder listing names folders, under the store's roots alone** (a security change, reviewed as one, 2026-11-19). The
board's "Where is the work?" helps a path field by `GET /api/folders?path=<typed>` (`foldersNamed`,
`packages/agent-orchestrator/src/factory/folders/folders.verb.ts`), which lets the person read folder names on the machine the daemon
runs on. It is bounded four ways. Who: `admin` alone (`folders` is among the access resources, and the api refuses a call no role grants at every
access mode): a caller whose roles do not grant it is refused 403 `ungranted`. Where: only under the roots the store names, `WF_FOLDER_ROOTS` (absolute paths, split by the path delimiter), else the
home of the user the daemon runs as, judged after `fs.realpath`, so a link out of a root is judged where it leads, and never inside a
store, `WF_ROOT` or the runtime's `AE_ROOT` (`folderReach`, proved by `packages/agent-orchestrator/contracts/folder-reach.contract.ts`).
What: names of folders, and whether the typed folder is a git repository; never a file, a size, a time or a byte of contents, a hidden
folder only when the typed name opens with a dot, at most 50 names with a word that more were left out (`folderNamesShown`,
`packages/agent-orchestrator/contracts/folder-names.contract.ts`). How much: one folder a request. The two writes it serves are `admin`'s alone too (`MACHINE_RESOURCES`): `POST /api/folders/repository` makes a folder under the roots a git repository with one empty first commit, adding
none of its files, and `POST /api/repositories` makes an empty repository under `<WF_ROOT>/repositories/`, both through the place's
`init` verb. A path outside the roots can still be given as a volume by its whole path: it only gets no help. The residual risk: a page
open in the person's browser cannot read the listing (the board's cookie is `SameSite=Strict`, and the api answers no CORS), but
anyone holding the person's token can list folder names under the roots.

**In the orchestrator today, a candidate for the runtime**:

- rendering agents and skills for Claude Code (`src/agents/agents.ts`, `src/agents/agents.store.ts`, `toldOf` in
  `src/tick/file.verb.ts`);
- the rules about a harness's knobs the runtime cannot refuse (`tools:` on codex, `skills:` and `harnessPrompt:` on codex or a remote
  agent, `sandbox:` on Claude Code: `src/keys/`). The words each harness takes are the runtime's, asked at `wf start` (`configRefused`
  in `src/start/start.verb.ts`), and what they reach — how two fence words compare, the mode a session is held to its directory in,
  the modes a session nobody attends runs in unasked, the models that drop `auto` — is the runtime's answer, read at load through its
  pure door (`fenceReach` from `agent-runtime/vocabulary`, in `src/workflow/fence.ts`, `src/workflow/validate.ts` and
  `src/workflow/step-file.ts`); the refusals' words stay the orchestrator's. The board's form offers the runtime's own words per key
  and harness, `HARNESS_CHOICES` from the same door, which the root entry re-exports for the api;

**In the orchestrator, moved down from the api**: the judgement of a run's steps (`packages/agent-orchestrator/src/resource/`: a
step's tries, closeouts, checks, told layers, files and usage, and `runsInOf` reading the mode the runtime recorded on an attempt
(`ranIn`)), and the run as one object (`RunObject.Run`, an Effect Schema of `objects`, `packages/objects/src/run.ts`, re-exported by `src/object/run.model.ts`, built by
`runObject` in `src/object/run.verb.ts` off one read of
the run, from the list's judged fields, `judgedFields`, and the one raise, `stepRaise`). The object carries all the board shows but
each step's tries whole and what it was told, which are its sub-resources, each answered by a Schema of its own (`StepTries`,
`StepTry`, `StepTold`), and the lines a person types, which are the command table's (`runLines`, `src/object/lines.verb.ts`).
`GET /api/runs/:runId` answers the object across namespaces and `GET /api/namespaces/<factory>/runs/<name>` in the run's own (its
factory, `default` for none; another namespace's is a 404), the route of the run's `record` read's own object (`nemia record` takes its record, its lines and what it concluded as `?include=` parts), and refuses any `?view=` with a 422 naming what to read instead. The runs are a `RunList` at
`GET /api/runs` and `GET /api/namespaces/<factory>/runs`, paged by `?limit=` and `?continue=` and selected by `?labelSelector=`, for
a client and for the board: its floor, strips and pickers read the RunList whole, and its frame the RunList asked by state
(`?fieldSelector=status.state=<state>`, `==` or `!=`), by a duty it owes (`status.owes=<duty>`, `==` or `!=`, by which a factory's program
follows the runs that wait on it), or by a finished run's outcome (`status.outcome=<outcome>`, `==` or `!=`, by
which the floor reads the runs nobody decided beside those not finished), which counts them by a query of the `runs` table (`metadata.counts`) and lays the frame's parts on each run's status, measured to `metadata.asOf`, the finished
newest first by their own `continue` token. **Known limit:** a finished run's status record is rewritten only when something names
that run (its record, a marker or an ask moves, or it is reconciled again), never because the world around it moved. What a person
sees because of it: a finished run shows its old `to decide` in a list until something names it, for example after its branch is merged
by hand or deleted outside Nemia, and a run's own page, which is judged when read, may say otherwise for that time. The board
reads the object, each step's tries, their files with them, and told at `…/steps/:step?include=tries,artifacts` and `…/steps/:step?include=told`, and every file a step left at `…/steps/:step?include=files`, a page at a time, keyed by the step's stamp so a step
reads again only when it moved, and the lines once at `GET /api/runs/:runId/record?include=lines`; the api's tests
read the same. A run's and a step's read narrow by `?keys=`, dotted keys of the answer (`tries.checks`), answered as a
`PartialAnswer` with those alone; a step's read counts the files its closeouts handed on (`artifactsLeftOut`) and lists them only where
they are asked. The run's named actions — its start (`POST /api/namespaces/<factory>/runs`), removal, refresh, prune, labels, hold and
cancel, and a step's retry, approval and words — are endpoints of the same `Api` on the namespaced path alone, each handler calling the
orchestrator's entry by its exported name with its typed `input` (`apps/api/src/objects/runs.ts`). The api serves the object, its list, its
sub-resources and its actions through the `Api` of `objects` (`apps/api/src/objects/`, off the command table's entries and the app's one
informer), and its OpenAPI 3.1 document is `OpenApi.fromApi(Api)` (`apps/api/src/openapi/`, printed by its `print.ts`), and `GET /openapi` serves a page to browse it (Scalar's
reference, its script served by the api from the installed package, reading the document at its route). The board reads the Run and
the Card through a client made from the same `Api` (`apps/web/src/lib/api/objects.ts`), with no schema of its own for either.

**A file of a run's repository is read as it was at the run's base** at `GET /api/runs/:runId/base/files/:file`
(`apps/api/src/runs/base-file.ts`), the path encoded whole as one segment and refused as a step's file route refuses one. It takes no
commit: the base is the one the run's record names as the read is asked, which moves when a later base is merged into the run, so its
answer is `private, no-cache`: the browser keeps it and asks again each time. The orchestrator's `BASE_FILE` (`src/base-file/base-file.verb.ts`) asks the run's place
(`read`) and `baseFileVerdict` says what that comes to (`contracts/base-file.contract.ts`): the bytes as they were committed, up to
`FILE_LIMIT` (64 MiB, a 422 past it); a 404 whose cause tells a run in folders, a base that can no longer be read, and a path with no
file there, a directory or a link; or a 502 where the place was not heard.

**A factory's repository is read at one commit** under `/api/namespaces/:namespace/volumes/:name/`: `files`, `files/:file`,
`files/:file/content`, `search` and `commits` (`apps/api/src/factory/parts/repository.ts`), each a resource of its own a role grants. The
Schemas and the words of `nemia repo` are `objects`'; which commit a read takes and which branch is a run's are the orchestrator's, proved by
`contracts/repository-asked.contract.ts` and `contracts/run-branch-read.contract.ts`; git's own words stay in the git place (`locate`,
`fetch`, `list`, `search`, `log`). The app keeps when each base branch was last fetched (`ReadMemo.fetches`), so reads that come together
fetch once a minute, and a remote that does not answer is said in the answer, never a refusal. A resource read of a file on the MCP port
opens with a note of its commit, since a host reads no header (`commitNote`, `apps/api/src/mcp/links.ts`).

**A file a gate asks a yes for is read before and after** at `GET /api/runs/:runId/steps/:step/gate/files/:file?at=<commit>`
(`apps/api/src/steps/gate-file.ts`), the addresses the gate's own list gives as `before` and `after`. It reads only a file the gate
lists or an answer it was given names, and only at the two commits that list was read at (`gateFileAsked`,
`contracts/gate-file-asked.contract.ts`), the base the branch left and the branch, neither of them the run's recorded base nor a
closeout's word: so an address is of one content, one no answer was given at is a 404 once the branch moves rather than another picture,
and one that was answered is read after the landing too, until git drops the commit. What the commit holds there is `GATE_FILE`'s
(`src/gate-files/gate-file.verb.ts`), by the same `baseFileVerdict`. What a commit holds never changes, so the browser keeps the answer
for a day (`private, max-age=86400, immutable`), even once the file is accepted and leaves the list. A step's own file is
`private, no-cache`, since a step that runs again writes its files again.

**A picture a run changed is read before and after** at `GET /api/runs/:name/changed/files/:file?at=<commit>`
(`apps/api/src/runs/changed-file.ts`), the addresses the record's `changed` part gives for each branch's `pictures`, merged or not. It reads
only a picture a branch of the run changed, and only at the two commits that branch's counts lie between, by the same `gateFileAsked` over a
list for each branch, and what the commit holds there is said as for a gate's file (`fileAtCommit`, `src/base-file/commit-file.verb.ts`); so
its answer is kept for a day too. Which pictures a changed file gives is `changedPicturesOf`'s (`contracts/changed-pictures.contract.ts`): a
rename is its old path removed and its new one added. The list behind a read is the place's `report`, several git commands, and a page asks
for each picture on its own, so the app keeps the lists of the runs read last (`ReadMemo.changed`, 32 of them): one kept may only say yes,
since what lies between two commits never changes, and anything else asks the place again before it is refused.

Each of these four reads of a run's file carries the tag of its bytes (Hono's `etag`, mounted on them and an add-on's picture alone in
`app.ts`), so one asked again while it is the same is a 304 with no body.

**Each of the four is answered small where `?as=` asks it** (`apps/api/src/objects/served-as.ts`), so a picture holds up no other read of
the page on a slow road. A `thumbnail` is a WebP of at most 320 by 200 pixels cut from the picture's top, for a strip or a row that draws
many. A `preview` is the whole picture, fitted in 2560 by 1440 and tried smaller until its WebP is within 48 KiB
(`contracts/picture-preview.contract.ts`), in an SVG of the original's width and height, by which an `<img>` still reports the file's own
size. That SVG alone may draw `data:` under its content policy; a file a run wrote may not. A preview shown beside another picture names it
(`?beside=`, the address the api gave), and the two are made at one scale and quality, the first at which both fit: a before and an after
differ only where their originals do. Each is made by sharp on each request, two at a time for the app, and kept by no store of ours: a
thumbnail takes about 11 ms and 2 KB. sharp is loaded at the first one asked. What no small picture is made of (a text, an SVG, a picture
that does not read, and for a preview one that moves or is within 48 KiB already) is answered whole, so a caller needs no other address.
A file a card names is answered as a `preview` too (`files.content`, `apps/api/src/files/files.ts`), made by the same code and kept by the
browser for a day as the file is, since an id's bytes never change: the card's page draws it, a link to the file beside it.

**Which picture is the before of another is the orchestrator's to say**, once for every reader: `beforeBy` and `beforesTaken`
(`src/file-before/file-before.ts`, `contracts/file-before.contract.ts`) decide it, and `filesPaired` lays it on the files a closeout named.
Three reads ask the run's place for it: a step's read where its files are asked, a run's decision for the steps that wait on a person, and
the tick, once a try, as it hands `closeout.json` on. The run object, the lists and the watches never do. The board and the CLI draw what
they are served and pair nothing.

**A coding agent operates a store through the api's MCP port** (`POST /mcp`, `apps/api/src/mcp/`), the one route the api serves that is
no endpoint of the `Api`: MCP's Streamable HTTP, hosted by Hono beside the OpenAPI routes. Its tools are generated, never listed: each
entry of the command table names the endpoints that serve it (`served`, an `EndpointLink` typed by `objects`' `ApiEndpointName`, held by
`commandBreaks`), and each link is a tool, its input the
endpoint's Schema and its call that endpoint, made in-process with the caller's own `Authorization`. The table says what each seat has of
the other: a verb with no tool says why (`port.off`), each flag and positional is the tool's key of its own name, the key its `port` names,
or none for a reason, and a tool or key no word gives has its reason in the verb's `port.own`. A verb a general tool already serves has no
tool of its own and names that one (`port.through`), which holds only while that tool reaches the verb's endpoint. `objects`' `portBreaks` refuses a gap either
way, on the whole table (`packages/agent-orchestrator/test/port-words.test.ts`), with no exception. The general tools (`get`, `apply`,
`delete`, `label`, `copy`, `propose`) link none: each finds, at the call, the endpoint of the kind it is given among the routes discovery
reads off the `Api` (`objects`' `kindRouteOf`, proved by its contract), and calls it as that endpoint's own tool, so the floor and every
bound judge it as they do the endpoint's. `apply` takes an object whole, as `get` answers it: it reads the one served first, then follows the
one rule of each kind that `nemia apply` follows too (`objects`' `applyPlanOf`, `packages/objects/src/apply.ts`), so both seats make, write or
leave alone the same objects, each sending the write its own way. What it answers fits what a host
reads: a list that prints a `Table` is answered as its lines (`objects`' `tableLines`, the client's printer), every list pages (a link's
`query` gives a key's default, `limit` the port's page), and no answer passes the port's bound (`answerFit`): a longer one is sent in parts (`answerPartOf`). It serves Nemia's skills
too, by MCP's Skills extension through the SDK's own catalog: her skills folder (`NEMIA_SKILLS`, read once by the entry, `app.ts`),
`operate` among them, generated from her definition. Who a request is from is judged
before any router (`callerGate`) by the route's need of a token (`TokenNeed`): the port needs a standing token (`nemia token add`); every
route the api answers (`/api`, `/openapi`) needs one, on every store, loopback included; a page of the board and a pairing none. The api
listens on this machine's loopback unless `NEMIA_BIND` names another address, which it takes on a store marked exposed alone (`bindOf`,
`apps/api/src/port.ts`); TLS stays outside it. It serves the board's built pages beside `/api` on one origin (`apps/api/src/board/`),
which need no token: the board's page asks for one where a read is refused for it, and the api keeps the pasted token as this browser's
HttpOnly cookie (`POST /api/session`, `TOKEN_COOKIE`), read after a bearer and let past the write guard's host but not its site. A
form of files by that cookie (a file the board uploads for a start) passes the guard only with the header a script sets
(`SCRIPTED_HEADER`, `X-Requested-With`), which no form sends and a page of another origin cannot set without a CORS preflight: the api
answers none, and `apps/api/test/no-cors.test.ts` holds that it never does, since the rule rests on it. Two routes take a credential
that is no token, a one-use link's secret (`?link=`) sent with no bearer: a file's upload (`POST /api/namespaces/<namespace>/files`) and
a factory's export (`GET /api/factories/<name>/export`), each by a link of its own kind. The
gate claims the link before anything else of the request is read, and the request is then whoever asked for the link, so the roles, the
limit and the record apply as to any such request; the guard lets an upload's form pass from any host and site, since no page of another site knows the
secret. A client asks for one by the MCP port's `upload_link`, for a file no call can carry, and by `factory_export`, for an export no
answer can. A factory moves between two ports so: neither store is asked to reach the other, and neither is given a credential of it.

**What a harness can do is the runtime's**: each harness declares it once (`HarnessDeclaration`, agent-runtime's
`src/harness/declaration.ts`), and every check above that used to name a harness reads the declaration — the orchestrator through
`agent-runtime/vocabulary`, the api through the orchestrator. Claude Code's permission matching and the tool sets measured on it have
moved there too (`src/harness/claude/rules.ts`, `CLAUDE_DECLARATION.rules`).

**In the api today, below its layer**: what remains of it is counted. Its readers that touch the machine
are counted against a baseline that only shrinks (`MOVES` in `apps/api/test/kinds.test.ts`), each entry naming the card that moves it,
else the move and where it goes.

**Words of another layer, in every layer today**: a harness's words outside the runtime, a workflow's inside it, and this repository's
team in the packages, each file counted against a baseline that only shrinks (`HARNESS_WORDS`, `WORKFLOW_WORDS` and `TEAM_NAMES` in
`packages/agent-orchestrator/test/words.test.ts`), each entry naming its card, else the move and where it goes. Beside them, the files
kept saying a harness's word for good (`HARNESS_KEPT`, rule 4) are no debt and do not shrink: each is held to its count, with why.

Nothing here moves until its own card; a change elsewhere does not move it on the side.

**The record of writes.** The api records every write it takes, a preview left out, once, at its door past the caller gate (`apps/api/src/audit`), and hands it
to the orchestrator's audit door (`packages/agent-orchestrator/src/audit`), the one writer of the rows of the `audit_events` table, kept in a keyspace file of their own (`db/audit.db`) so that no write moves the revision the store's objects are served at: a day-keyed,
append-only record, plain rows with no revision and no change log (nothing compacts that file and nothing watches it) in the shape of Kubernetes' audit Event, swept after 30 days by the tick. `GET /api/auditevents` filters it by user and
time; `nemia audit` and the board's Audit log read it. Each entry carries the command that takes the write back where one exists
(`writeTakeBack`); no new take-back is built for it. Of a request's body it keeps only the words given with the write (`words`), for the endpoints
`apps/api/src/audit` names.

**An edit made outside Nemia** is in the same list, as an entry of its own shape (`OutsideEdit`) that names nobody. It is told from Nemia's own write by the factory ledger
(`packages/agent-orchestrator/src/audit/ledger.store.ts`), kept beside the entries in `db/audit.db`: what each file a factory's definitions are read from in its own folder held (its `tree/`, `RULES.md` and
`NEMIA.md`) when Nemia last wrote them or last looked. Every write Nemia makes to those files runs in `nemiaWrites`, which opens a write in the ledger before it and takes the files as they stand after; the daemon looks every five
seconds (`outsideEditSweep`), and a difference with no write open, still for ten seconds, is recorded and taken (`ledgerTurn`, proved by `packages/agent-orchestrator/contracts/outside-edit.contract.ts`). A look
reads the ledger and the files as they stand, so an edit made while the daemon was stopped is found when it starts. A file the daemon cannot read is logged, and the ledger keeps what it holds of it until it can. Nothing is refused or undone. **A new writer of a factory's files runs in `nemiaWrites`**, or its write
is reported as made outside, and is a row of the table in `packages/agent-orchestrator/test/definition-writers.test.ts`.

## The controllers

A **controller** is a control loop in Kubernetes' sense: it owns a kind the api serves, reads its objects as declared, acts until the world matches, and writes the object's status (or the record that status is read from). Each lives in `packages/agent-orchestrator/src/controller/<kind>.verb.ts`, holding the loop and its pace alone; its pass stays in its kind's folder. `up` (`src/daemon/up.verb.ts`) starts them, and `test/boundary.test.ts` holds the folder (every file a verb, and `up` alone imports one).

Every loop keeps one rule, Kubernetes' (an informer's event puts a key on a work queue; the controller reads the object and acts on that alone; a periodic resync is the backstop), as `followFeed` (`src/feed/feed.verb.ts`) keeps it in the code, waking on the feed's hub with a beat of its own. In three parts:

1. **An event wakes a loop.** It decides *when* a pass runs, never *what* it does. The event is a name: a key the store wrote (`StoreWrites`, which the keyspace publishes to once a write has committed) or a word the chat took. No loop reads more of it than its prefix.
2. **The loop reads the current state and acts on that alone** (level-triggered): a pass carries nothing from the one before, and a burst of events is one pass. The run controller reconciles one run at a time, from a work queue of run keys (`src/workqueue/workqueue.store.ts`, whose moves `contracts/work-queue.contract.ts` proves: no key twice, never two reconciles of one run at once, a key added while it is processed runs again, a failing key backs off): a write names a run (`runOfKey`) and puts its key on the queue, and nothing else is read. The step ticks the runtime again before it ends while it moved something (`passMoved`, proved by `packages/agent-orchestrator/contracts/pass-moved.contract.ts`), so a filed task is admitted and started in the step that filed it.
3. **A timer is the backstop.** Each loop passes at its pace whatever came. A write from another process (`--local`, a `nemia tick` by hand, a file edited by hand), the pause file reach a loop by its backstop alone; the run controller's is every thirty seconds, naming each run not finished. A session's end reaches it on the runtime's stream of ended task ids (`Engine.ended`), and the runtime's look at the live sessions every five seconds (`Engine.look`) finds an end whose message was lost; each names the run the task belongs to. And each key's next due instant arms one timer for that key (`armAt`, `nextWake`, proved by `packages/agent-orchestrator/contracts/next-wake.contract.ts`): a condition's overdue time, an assignee's return, a pause's timeout, a schedule's fire, and the runtime's own next move by its clock (`TickReport.dueInMs`, from `dueIn`, proved by `packages/agent-runtime/contracts/due.contract.ts`). No loop polls for what is due.

`paced` (`src/pace/paced.verb.ts`, beside the signal `StoreWrites` of `src/pace/pace.store.ts`) is that rule as one helper, with a floor of a second between two passes. A loop left on a timer alone says why in its doc, by its pace: a sweep reads what no key of the store says (the disk, the machine, a folder), or what only time moves.

Any other loop is a **sweep**: it keeps the machine or the store in order and owns no kind's status. A sweep runs on `paced` (`src/pace/paced.verb.ts`) in its feature's folder and is no controller. A future loop is judged by that test: a kind it owns and a status it writes make a controller in `src/controller/`.

| Controller | Reconciles | Writes | Wakes on | Backstop | File | Its pass |
| --- | --- | --- | --- | --- | --- | --- |
| run | Runs and approved Proposals | each run's row (its record and its observed status), a proposal's phase | each write that names a run (its record, an ask, a marker), one run's key; any other write, the step across runs; the runtime's feed, the runs of the tasks that moved; and again after a second when a step moved something | every run not finished, every 30 s (`RUN_BACKSTOP`); the runs a hold, an assignee or a wait keeps from rest, at the daemon's interval (`nemia up [ms]`) | `src/controller/run.verb.ts` | `tickStep` (`src/tick/tick.verb.ts`: `reconciled` for the runs, `storeStep` for what crosses them), `withProposalsPass` (`src/apply/pass.verb.ts`) |
| factory | Factories made from a template | base, tree and status: `observedGeneration`, conditions `Applied` and `ConflictsPending` | `/registry/factories/`, `/registry/applied/` | 5 s | `src/controller/factory.verb.ts` | `reconcileOnce` (`src/factory/applied/applied.verb.ts`) |
| program | Programs a factory's template declares | the task filed for each, or for the factories that share it, whom that task serves (`factories.json`), and its record, the rows of `program_tasks`, which a Program's phase (`Pending`, `Waiting`, `Running`, `Down`) is read off | `/registry/factories/`, `/registry/applied/`, `/secrets/` | 5 s | `src/controller/program.verb.ts` | `programsOnce` (`src/program/program.verb.ts`) |
| nemia | Nemia's session against the bindings that name her and her chat | her task, her subscription and her record `session.json` | the person's chat words, the `role_bindings` and `cluster_role_bindings` tables, the `subscriptions` table | 5 s | `src/controller/nemia.verb.ts` | `keepOnce` (`src/nemia/keep.verb.ts`) |
| subscription | Subscriptions | each one's delivery cursor and the words said to its task | the `subscriptions` table | 5 s | `src/controller/subscription.verb.ts` | `subscriptionsOnce` (`src/subscription/deliver.verb.ts`) |

Beside them, in other layers: the runtime's own loop over tasks (`reconcile` and `settleTask`, `packages/agent-runtime/src/core/engine/engine.ts`), and the Programs of sdlc's landing add-ons (`packages/templates/programs/github/github.ts` and `packages/templates/programs/local-landing/land.ts`, built with `@nemia/sdk`), which the program controller runs and which write the conditions `pushed`, `ci`, `base-ci`, `turn` and `landed`.

The sweeps `up` forks, none of them a controller:

| Sweep | What it keeps | Wakes on | Pace | File |
| --- | --- | --- | --- | --- |
| `teardown` | gives back the worktrees, the work folders and the transcripts of ended runs once they are due (the transcripts through the runtime's `removeRecords`), and is the one writer of where each run's teardown stands (`runs.looked`) | a run that ends: it reads the rows due for a look | 5 s | `src/teardown/teardown.verb.ts` |
| `clones` | clones a factory's volume again where its folder is gone; it writes no status | the timer alone: a clone is a folder a person or another process removes | 30 s | `src/factory/clones/clones.verb.ts` |
| `disk` | measures what the store takes on disk, and has the size of each folder of a run at rest written on its row | the timer alone: the disk changes under files whatever process writes them | `DISK_EVERY`, 10 min | `src/disk/disk.verb.ts` |
| `retain` | removes the installed releases no one needs | the timer alone: releases are folders, and the processes that run them are the machine's | `RETAIN_EVERY`, 5 min | `src/retention/retention.verb.ts` |
| `tokenSweep` | deletes the records of session tokens whose sessions have ended | each run's end (the `finished` hub), and the timer for a try, a keeper session or a program that ended mid-run, or a run deleted | `TOKEN_SWEEP_EVERY`, 1 min | `src/token/sweep.verb.ts` |
| `factoryDeletionSweep` | carries out the deletes of factories asked for: runs cancelled where asked, then removed, 8 a pass, then the factory's row, its secrets and its folder | an ask (`/registry/factory_deletions/`), a write of a run or of what is published of its status, and the timer for one made in another process or a run that could not go | 1 min, and at once while runs are left to remove | `src/factory/deletion/deletion.verb.ts` |
| `frozenSweep` | removes frozen content no run names, once past its grace | `nemia delete runs` (a `run_forgetting` row, announced at `/registry/run_forgetting/`), and the timer for a delete made in another process | `FROZEN_SWEEP_EVERY`, 10 min | `src/frozen/sweep.verb.ts` |
| `productSweep` | keeps a row for each folder a run leaves, and lists the files steps left, a row for each, 8 runs a pass, those at work first | a write of a run or of what is published of its status (`/registry/runs/`, `/registry/runstatus/`), and the timer for one made in another process | 1 min | `src/store-files/products.verb.ts` |
| `outputSweep` | keeps once the output of ended runs still kept twice, by the engine's `compact` in a process of its own | the timer alone: a worker keeps its own at its end, and what a killed one left writes no key | 10 min after the first pass, then 1 day | `src/engine-output/sweep.verb.ts` |
| `journalPacking` | packs the journals of tasks settled more than three days ago | the timer alone: a journal is due by its age | `PACK_EVERY`, 1 hour | `src/task-events/pack.verb.ts` |
| `ownTasksSweep` | forgets the tasks Nemia files for itself, of no run: an upgrade, a fix, a check turn and a server's install a week after it started, but for the three newest of each kind and one a page reads, and a program's once nothing names it | the timer alone: only time makes a job old, and a program's end writes no key it could wait for | `OWN_TASKS_EVERY`, 10 min | `src/forget/own/sweep.verb.ts` |
| `releaseCheck` | asks for the newest release | the timer alone: it asks a server | 6 h | `src/release/check.verb.ts` |
| `needs`, `readied` | reads the machine's needs and the store's readiness | the timer alone: a need is met on the machine, which no key says | `NEEDS_EVERY`, 1 min | `src/needs/sweep.verb.ts` |
| `definitionSweep` | reads the definitions' files again for the index | the timer alone: it reads files a person edits by hand | 2 s | `src/keyspace/compact.verb.ts` |
| `compaction` | compacts the keyspace | the timer alone: only time moves what it compacts, and its own writes would wake it for nothing | 5 min | `src/keyspace/compact.verb.ts` |
| quota and models | ask each harness for its quota and its models | the timer alone: it asks the harnesses, which write no key | 10 min and 1 h | `src/daemon/up.verb.ts` |
| the beat | keeps the daemon's lease alive | the timer alone: the lease is a file, and the beat is how others know the daemon lives | the daemon's interval | `src/daemon/daemon.store.ts` |

## Pure core, effectful shell

Each package keeps its judgement in a pure function and applies it in a shell that does the I/O. In the runtime, the
core is `decide` (`packages/agent-runtime/src/core/domain.ts`) and the shell is `src/core/engine/engine.ts`. Since thin runtime stage 5,
`decide` reads a state off the journal and an event off the pass's observation, and asks a statechart
(`src/core/lifecycle.ts`, XState used as a pure transition function, never run) for the edge: an event with no edge is
refused and reported on the pass, never guessed at. In the orchestrator, the
core is `assess` (`packages/agent-orchestrator/src/tick/assess.ts`), which judges one value (`AssessRead`) cut from the pass's one read of
a run (`RunRead`, built by `readRun` in `src/tick/told.verb.ts`), and the shell is the verbs `src/runner.ts` re-exports. The core is
tested as data. The shell reads the world, asks the core, and applies one decision; an `if` that judges belongs in the core.

Two facts a program needs are services with no default, given where the program is composed and by nothing else, so a program that
asks for one and is given none does not compile: the place a run's work lives in (`PlaceService`, `src/place/place.store.ts`) and the
store's root (`StoreRoot`, `src/config/root.store.ts`, read from `WF_ROOT` by `storeConfigLayer` at `src/cli/main.ts` and at
`apps/api/src/app.ts`, which gives the store's settings beside it, `StoreConfig`, `src/config/config.store.ts`). A store function takes the root as a required `home: string` with no default. No store module reads
a root as it loads: `test/root-given.test.ts` refuses a binding, a defaulted parameter and a body that reads one by name, with no
baseline, and a test hands its programs the store it means rather than setting `WF_ROOT` before an import
(`tools/guards/test/env-given.test.ts`): a module that pins a root as it loads gives the live store to a caller that named none, which is how a run of the src tests in one shared process
came to empty the person's own `~/.agent-workflows/runs`. The runtime's half is done: `root` is required on
`EngineOptions`, `ClaudeOptions` and the journal's makers, and `packages/agent-runtime/src/cli/main.ts` is the one module that reads
`AE_ROOT` (`test/engine-root.test.ts`).

**The Run door.** A run — its record, its card's claim and its asks, and the holds, refresh asks and forgetting markers a person keeps
beside it — is read and written through one Effect service, `RunDoor` (`packages/agent-orchestrator/src/runs/runs.store.ts`), whose
methods take a `RunId` and answer Effects failing with a refusal. It has two layers built the one way: the store's keyspace
(`runDoorKeyspace`, over `runRecords` in `src/runs/records.store.ts`) and a memory stand-in (`runDoorMemory`, `src/runs/memory.store.ts`,
which no file of `src` imports: `STAND_INS` in `test/boundary.test.ts`). On the keyspace a run is one row of the `runs` table (`src/runs/rows.store.ts`): its record, its person's markers (`cancelled`, `pruned`, `hold`, `unheld`, `lifted`, `labels`, `refresh`, `released`) and its observed status are columns, its stamp the revisions its record, asks and markers hold, and its labels are also rows of the `labels` table the status write fills; each ask a person writes is a row of `run_asks` (spent, with its `done` mark), each word said a row of `run_said`, each claim on a run it started a row of `run_children`, a card's claim on its run a row of `card_claims`, and `nemia delete runs`'s marker a row of `run_forgetting`, which outlives the run's row. Every read composes the markers onto the run, and the memory stand-in is the same code over `:memory:`. Writes that belong together are one transaction
(`within`, `src/keyspace/keyspace.store.ts`): a run created with its card's claim, a pass's record written with the asks it spent
(`runs.settle`), a guarded marker write asking the marks' machine first (`runMarkMove`), a run forgotten with its claim, its asks and its
markers. Each write is checked first, on both layers: a new run decodes through
the model's `Run` (`src/record/record.model.ts`) with its id as `RunId.OnCreate` checks it, a run written back through `Run`, and a
break of an invariant is `Invalid`; a new run at an id with a record is `Conflict`. One table of walks holds the layers to each other
(`test/run-walks.ts`, run on the keyspace by `test/run-store.test.ts` and on memory by `src/runs/memory.store.test.ts`), as the place's
do; the pattern — `doorOf`, `checked`, `fromThrow` and `rootedDoor` in `src/door/door.store.ts`, and the walk runner
`test/door-walks.ts` — names no aggregate, for the doors after it. Unlike `PlaceService` and `StoreRoot`, the door has a default: it is a
`Context.Reference` whose default value is rooted (`rootedDoor`) — the keyspace door at the `StoreRoot` the program is given, refused
`Invalid` where it was given none — so a program given no door reads the records of its own store, and one given the memory layer reads
that with no root at all. A default here departs from the rule above on purpose: `RunDoor` is no fact of where a program runs, as the
place and the root are, and requiring it would have changed the type of every verb and of each of their callers at once. Every
caller of `src` yields the door: there is no synchronous face, and `test/run-store.test.ts` refuses a read of runs past it with no
baseline. A keyspace file that the release before the tables never opened is refused `older` at open, naming the release to open it with first. A run from a card is created once: the claim is written with the record or neither is, and a second run from the card is refused
`Conflict` (`cardStartedTwice`). Forgetting a run (`runs.forget`, `nemia delete runs`) removes the claim that names it, and its product rows but those of files the delete keeps, whose folders it marks gone. The memory stand-in refuses
the same off its map. It is the Run door's to hold, not the Card door's: only this door can tell whether a claim's run still has a record.

**The repository layer.** A door asks the tables it owns through one shared layer, `repositoryOf` (`packages/agent-orchestrator/src/door/repository.store.ts`),
which names no aggregate: the door declares its table and the filters it answers by, and is answered a page (`page`) or a count (`count`).
There is no read of a table whole. A page asked with no limit holds the list's default (`LIST_PAGE`, 20) and never more than its most, so a caller
that forgets a limit costs a page and not the store. Work that must go through every object walks the pages (`walked`), one page in memory at a
time, and keeps only what it makes of each. The Run door is the first on it (`src/runs/run-pages.store.ts`): `runs.page` answers runs whole,
`runs.refs` their columns alone (the card, the run that started each, its phase), `runs.count` how many, and `walkRuns`, `runsKept` and
`runRefs` (`runs.store.ts`) walk them; `runs.list`, which answered every run at once, is gone, since each of its callers held the store's
records in the daemon's memory. A run read for a page is not kept in the door's memo. `test/repository.test.ts` refuses a query of a run's,
a card's or a proposal's table outside its door's folder, but for the files it counts in `NOT_YET`, which only shrinks, and a list of tasks
that names none. A door after it takes the same three steps: declare the table, answer `page` and `count`, and add its tables to that test's `OWNERS`.

**The wait point.** A step's gate, a person's hold on a run and a person's release of a run's waiters are read and completed through one seam,
the wait point (`packages/agent-orchestrator/src/wait-point/`), shaped as Effect's `DurableDeferred`: a named wait, a token that names one wait
of one run (`WaitToken`), and a result that code outside the run completes. Its read is pure, `waitState` (done or waiting, proved by
`contracts/wait-point.contract.ts`) with the readers built on it (`approvalOf`, `holdOf`, `releasedOf`), so the reconcile's judgement (`assess`,
`stepStatus`) stays pure and the board's reads and `nemia decide` share it. Its completions are an Effect service, `WaitPoint`, whose default
reads `RunDoor` as the Run door does: `nemia approve`, its take-back, `nemia hold --off`, the pass lifting a hold and `nemia release` each
write the record they wrote before, under the same key. An approval and the hold it puts on its step's open waits are one write, in one
transaction, and so are its take-back and that hold's lift. It departs from `DurableDeferred` in two places: a token is a typed object, not a
string, since no client outside the process holds one; and a gate can be taken back and a hold put again, where a deferred is completed once.
`test/wait-point.test.ts` refuses any other read of a run's `approvals`, `hold` or `released`, and any other call of the Run door's
`holds.lift`, `holds.stands`, `released.put` or a gate's ask, outside the record and this folder. A hold a person puts stays on the
Run door. Moving onto Effect's own `workflow` and `cluster`, tagged unstable in 4.1.5, is weighed again at the gate redesign.

**The Factory door.** A factory — its file, and the rules and servers the store keeps beside it — is read and written through
`FactoryDoor` (`packages/agent-orchestrator/src/factory/door/factories.store.ts`), on the Run door's pattern: two layers built the one way
(`factoryDoorOver`), the files (`factoryFiles(home)`, over `factory.store.ts`, `rules.store.ts` and
`servers.store.ts`, so a file keeps its bytes and a key the model does not name) and a memory stand-in (`factoryDoorMemory`,
`src/factory/door/memory.store.ts`, in `STAND_INS`), held to one table of walks (`test/factory-walks.ts`). A new factory's name is checked
as `FactoryName.OnCreate` checks it, the default factory is a record the door serves (`DefaultFactory`, `src/factory/factory.model.ts`)
whose writes are `Conflict`, and a factory written decodes through the model's `Factory`,
whose checks are its invariants (one repository at least, hires and schedules only into a workflow it offers), or is `Invalid`. A
person's change of a factory's wiring — attach, detach, hire, fire, schedule, unschedule — is read, judged by a pure function
(`wiringRefusal` and `rewired`, `src/factory/wiring/wiring.ts`, whose contract proves a change that would break that invariant refused) and
written back through the door, whose decode refuses a factory that breaks it; only the disk's facts (a step's own agent, a cron that fires, a repository that is a directory) stay the
verb's. Its default departs from the Run door's on one point, which the pattern now carries for every door after it: it is *rooted*
(`rootedDoor`, `src/door/door.store.ts`), the door over the files at the `StoreRoot` the program is given, read when a method runs,
and `Invalid`, naming the fix, where none was given — a new door may read no root of its own module's (rule 4's `root-given`), and a
required service would change every verb's type at once. The Run door keeps its module-root default until its files store takes
a root. No file of `src` but the door's imports the stores it is over or calls one, with no baseline (`src/factory/door/factories.store.test.ts`);
a caller that has no door given opens one at its root (`doorAt`) and runs the Effect it asks (`factoryOrNone`, `listedAt`, `startFactory`).

The factories' own records are rows of the keyspace's tables: a factory (`factories`, key `/registry/factories/<name>`), its access mode
(`access`), its servers (`servers`) and what the controller last observed of it (`applied`, key `/registry/applied/<name>`), each a `doc` text
written by the Factory door's layer in one transaction where several move together, a generation it counts. A factory's folder, its rules and its instruction stay files.

**The Card door.** A card of the inbox, and the tick's tries of a queued one, are read and written through `CardDoor`
(`packages/agent-orchestrator/src/cards/cards.store.ts`), rooted as the Factory door is: two layers built the one way (`cardDoorOver`),
rows of the keyspace's tables (`cardRecords`: `cards`, the card's text whole, so a card keeps a person's bytes, with a `card_files` row for each File it names,
which the File prune and the File's delete read, and `card_tries`) and a memory
stand-in (`cardDoorMemory`, `src/cards/memory.store.ts`, in `STAND_INS`), held to one table of walks (`test/card-walks.ts`). A card's
name is checked as `CardName.OnCreate` checks it, its text read as a card by `parseInboxCard` — the reader the model's `Card` says holds
its invariants — a name taken is `Conflict` (a create refused `exists`, so `nemia inbox add` draws another), a card written back that is not there
`NotFound`, and a try is decoded through the model's `MissedStart`. The inbox's verbs (`src/inbox/inbox.store.ts`, `inbox.verb.ts`) are
programs that yield it, and its handlers yield the `StoreRoot` their program is given. A card is listed from its row alone: a Markdown file put in `inbox/` is not read and not
removed, and `nemia doctor` counts such files. A step that reads
the inbox (`reads: [inbox]`) is handed a view of the cards rendered into `runs/<id>/inbox` when it is filed (`cardsViewed`). The run
store holds no inbox.

**The Workflow door.** A workflow — its folder of markdown, its steps and its WORKFLOW.md page — is read and written through `WorkflowDoor`
(`packages/agent-orchestrator/src/workflows/workflows.store.ts`), on the Factory door's pattern and rooted as it is. It is addressed
by the folder, a branded `WorkflowDir` (`src/folder/folder.model.ts`) minted where a folder is resolved (`workflowFolder`, and the
writers' `yoursWorkflowDir`) and read nominally from a run's record. Its two layers are built the one way (`workflowDoorOver`): the files
(`workflowFiles(home)`, over `folder.store.ts`, `version.store.ts` and `write.store.ts`, so a folder is the very bytes today's writer
writes) and a memory stand-in (`workflowDoorMemory`, `src/workflows/memory.store.ts`, in `STAND_INS`), held to one table of walks
(`test/workflow-walks.ts`). A write checks each step's name, then the draft through the model's `Workflow`, whose checks are its
invariants (one step at least, no name twice, every `after:` naming a step of it, no steps waiting on each other), and then the version
it was read at, judged by a pure function (`workflowVersionRefusal`, `src/folder/folder.ts`, which `contracts/workflow-version.contract.ts`
proves). What once called the folder's stores around the door is paid, and its store test refuses any use; `write.store.ts`'s
functions each take the store's root first (`writeWorkflowAt`, `removeWorkflowAt`, `isWorkflowsHolderAt`, `knownReposAt`,
`placesAroundAt`). A read and a
write parse the steps against the agents and skills the door finds through the Agent and Skill doors (`agents.found`, `skills.found`),
at the places its layer says (`around`), and hand them to the layer: those of `workflowDoorOver`'s `defs` where given, else those the
program is given, so a program given `agentDoorMemory()` and a store's root reads a workflow on the files whose step names an agent the
memory holds. The version (`workflowVersion`) still reads the files' agents and skills, and moves with the revisions' pin.

**The Template door.** A factory template — a folder that holds its `nemia.yaml`, or an archive `nemia template pack` wrote — is read,
written as a new folder and packed as a new archive through `TemplateDoor` (`packages/agent-orchestrator/src/template/door/templates.store.ts`),
on the Factory door's pattern: two layers built the one way (`templateDoorOver`), the files (`templateFiles`, today's folders and
archives, each file with its bytes and mode, a write staged beside its place and renamed into it) and a memory stand-in
(`templateDoorMemory`, `src/template/door/memory.store.ts`, in `STAND_INS`), held to one table of walks (`test/template-walks.ts`). Its id
is where the template is read from, `TemplateSource`, checked whole on a write and read by name alone; a tree written decodes through
`TemplateTreeWrite` — a template's name, the folder's own, each path one in its folder and short enough for an archive — or is
`Invalid`, and a place taken is `Conflict`. Its default is rooted, as the Factory door's, though its files are outside the store: one
pattern for every definition door. The template's lint is the verbs', never the door's: `nemia template export` and `pack` check the
tree (`checkedTree`, pure, in `src/template/template.store.ts`) before they write it, and `unpack` writes what an archive holds. The
factory controller reads a template through the door on every pass (`renderedAt`). What was made of the files read is kept beside the door,
never in it (`TemplateReadings`, `src/template/readings.verb.ts`): each tree checked, each template assembled with its add-ons and each
render, by all it was made from — each tree's digest first, so a changed byte or mode is another reading — the 32 of each read last, in
memory alone and empty after a restart. The api gives one for an app, which the controller's passes and the requests share; a program given
none makes each reading anew. And a factory's `template` is the model's
`AppliedTemplate`, whose source names the `Template` it was applied from. A builtin template is named by its folder's name alone
(`--template sdlc`, and a factory's file records the name): `templatePlace` resolves it to a folder of the templates workspace
(`BuiltinTemplates`, found by path) before the door, which reads whole paths alone, and the orchestrator imports nothing of that
workspace (`test/contract.test.ts`). A setting is one kind of thing, declared where it is read: a workflow's page (`settings:` in its `WORKFLOW.md`) declares what its files read, and a template's manifest
(`spec.settings`) declares what the template's own files outside the workflows read. The factory holds one value for each name (`spec.settings`),
the same for every run, whether it was made from a template or not, and a run keeps the values it started with. A
factory made from a template may hold a setting any workflow it offers declares, a builtin's among them: a render keeps the value and an
upgrade carries it, and where the template declares the same name, its declaration is the one read (`settingRendered`, proved by
`contracts/setting-render.contract.ts`). A workflow's files are written with the values when the workflow loads (`stepFilled`, `src/folder/folder.ts`), never by a render: a render copies a workflow byte for byte, and
writes each `${{ settings.<name> }}` of the template's own text (a document's strings, an agent's instructions, `NEMIA.md`, `RULES.md`) with its value
(`src/factory/applied/settings.ts`), copying a carried file (a script, a skill's files, a schema) byte for byte. `${{ case(settings.<boolean>, '<a>', '<b>') }}`
is written as `<a>` or `<b>` by the boolean, and a line holding `${{ if settings.<boolean> }}`, `${{ else }}` or `${{ end }}` alone chooses the
passage between them (`src/setting/setting.ts`, whose `settingValue` and `expressionWritten` are proved by `contracts/`). A name no page or manifest declares is refused at load, and
the lint refuses it before (`src/template/check.ts`).

**The Agent and Skill doors.** An agent and a skill, one context read through the same lookup roots, are each read and written through
a door of its own, on the Workflow door's pattern and rooted as it is: `AgentDoor` (`packages/agent-orchestrator/src/agents/agent-door.store.ts`),
whose `agents` group finds, lists, reads, writes and removes an agent and whose `custom` group reads, writes and clears a person's custom
instructions for one, and `SkillDoor` (`src/skills/skill-door.store.ts`), which finds, lists, reads, writes and copies a skill. Each
method takes a branded `AgentName` or `SkillName` (`src/agents/agents.model.ts`), but `found`, given a workflow's folder and its places,
and `list`, given a holder's path. Their files layers (`agentFiles(home)`, `skillFiles(home)`) are over today's stores, so a definition
is the very bytes today's writers write and no database is its source; their memory stand-ins (`agentDoorMemory`, `skillDoorMemory`, in
`STAND_INS`) are held to the files by one table of walks each (`test/agent-walks.ts`, `test/skill-walks.ts`). Which root a name is read
from is one pure, proved decider for both layers and both doors (`lookedUp`, `src/skills/skills.ts`, `contracts/lookup.contract.ts`),
Nemia's builtin skills, found last. The two workflows Nemia ships, `stats-review` and `instructions-review` (`BUILTIN_WORKFLOWS`, with their agents and skills in the shipped folder's own root), are found last the same way (`workflowFolder`) and are on the list of every new factory. A write checks the name on create, then what the draft renders to through the model's `Agent` or
`Skill`, then the version it was read at, judged by `definitionVersionRefusal` (`src/agents/agents.ts`,
`contracts/definition-version.contract.ts`) before either layer acts; the place, a link, a sidecar and a step still naming an agent stay
the files' own refusals. What still calls the agent and skill stores — the folder's load for its synchronous readers and the version,
the roster, a start, the tick, the revisions pinned, a template, the sources — once went around the door; that debt is paid, and its
store test refuses any use. The api reads agents and skills through the two doors alone, each handler running its program over the request's
own services (`inRequest`, `apps/api/src/layer.ts`), so the door is the app's rooted one or the stand-in a test merged into the app's
layer; `src/agents/agent-door.store.test.ts` counts the api's calls of the stores, none allowed. The stand-ins reach the api's tests on
the testing entry (`agent-orchestrator/testing`, `packages/agent-orchestrator/testing.ts`) beside the test place, never a program.

**The Subscription door.** A subscription, and its deliverer's file beside it, are read and written through `SubscriptionDoor`
(`packages/agent-orchestrator/src/subscription/subscription.store.ts`), by `SubscriptionName`, rooted as the Factory door is: two layers
built the one way (`subscriptionDoorOver`), rows of the keyspace's tables (`subscriptionRecords`: `subscriptions` and
`deliveries`, the former `wake` key still read) and a memory stand-in (`subscriptionDoorMemory`,
`src/subscription/memory.store.ts`, in `STAND_INS`), held to one table of walks (`test/subscription-walks.ts`). A subscription is put
once, checked by `SubscriptionName.OnCreate` and the model's `Subscription` — a name taken is `Conflict` (a create refused `exists`), one dropped
that is not there `NotFound` — and a delivery written is decoded through the model's `Delivery`. Its list answers the unreadable ones
apart (`left`), and the deliverer says each once: the store writes no stderr. A delivery's cursor is the text of a feed cursor; one of the feed of before the table, a number, is read as text and answered expired once, and the deliverer starts again from the feed's end. What once called its module spellings is paid, and its store test refuses any use.

**The Feed door.** The feed is read and appended to through `FeedDoor` (`packages/agent-orchestrator/src/feed/feed.store.ts`), one
group of lines, none ever rewritten, rooted as the Factory door is: the `feed` table of the keyspace (`feedRowsAt(root)`, `<root>/db/state.db`, a row's id the position, its end `sqlite_sequence`) and a memory stand-in over a keyspace in `:memory:`, so a row id is the cursor on both
(`feedDoorMemory`, `src/feed/memory.store.ts`, in `STAND_INS`), held to one table of walks (`test/feed-walks.ts`). A read is refused `Invalid` from a cursor that is no row id, and an append whose line the model's `FeedLine`
refuses writes none of it. A feed file of before the table (`<root>/feed.jsonl`) is imported once, level-triggered (`feedImported`): its complete lines that read are inserted, in file order, and its sha256 digest recorded in `feed_imports`, in one transaction, and the file is deleted after the commit, so a restart between the two finishes it; a line that does not read is counted skipped. The layer carries nothing between passes: the fold's memo is the caller's (`emitFeed`, `feedPass`).
The feed is bounded: past its room, its newest 30,000 lines and 3,000 more (`FEED_ROOM`, `src/feed/floor.ts`), the tick (`feedSwept`, beside
`auditSwept`) drops the oldest, up to the floor `feedFloor` answers (`contracts/feed-floor.contract.ts`). A pass compares with the fold of every
line ever written, so the lines dropped are first folded onto the one row of `feed_folded` (the floor and the fold,
`src/feed/folded.model.ts`), in the transaction that deletes them, and a memo with no line read, before the floor or past the end starts from
that row: a restarted daemon says no old word again. The row is the only record of what those lines said, so a change of the fold's shape
is a migration of it. A reader's cursor before the floor is answered `expired` with the feed's end, as one of the feed of before is
(`feedCursorRead`, `contracts/feed-cursor.contract.ts`): the stream and `nemia wait` say so and go on from the end, a watch of the Events is
refused 410, a subscription starts again from the end, and the Event of a dropped line is `NotFound`. `src/feed/feed.verb.ts` reaches the store through the
door alone and the runtime not at all, so it is the one verb that needs no client (`DOORED_ONLY`, `test/boundary.test.ts`); no module spelling of the feed is left.

**The keyspace, and the Proposal door on it.** The orchestrator's store of records is one SQLite file, `<root>/db/state.db`, opened
through Effect's SQL client (`@effect/sql-sqlite-node`, over `node:sqlite`, no native addon), with a table for each kind of record
(`packages/agent-orchestrator/src/keyspace/keyspace.store.ts`; `docs/database.md` lists them). Each write is decided by `keyspaceWrite`
(`src/keyspace/keyspace.ts`, proved by `contracts/keyspace.contract.ts`) inside the `BEGIN IMMEDIATE` transaction that read its row and
the head, so the check and the write are one step; the file is in write-ahead-log mode with `synchronous=FULL`. SQLite never shrinks that
log by itself: it stays as large as the largest transaction since the last connection closed, and a rebuild of the file (`VACUUM`) is one that
writes the whole file to it. So each connection, `audit.db`'s too, sets `journal_size_limit` to 8 MiB, to which the log is cut at the next
write that starts it over (`LOG_LIMIT`), and a page cache of 32 MiB in place of SQLite's 2 MB (`CACHE_KIB`; both measured in
`tools/store-measure/baselines/log1.txt`). Its tables change by
Effect's Migrator (`KEYSPACE_MIGRATIONS`, `src/keyspace/schema.store.ts`): a baseline, `0013_tables`, holds every table as the last
release that kept Kine's table (the keyspace's first layout, one table of versioned rows) wrote it, and `0014_kine_dropped` drops that
table with its pointers and the record of each kind's move, after it carries a run's pointers to its frozen records into `run_frozen`
and refuses the file, naming the release to open it with first, where a record of a kind that had not yet moved is still in it;
`0015_run_facts_recounted` opens again each run that succeeded but whose `run_facts` row says it never finished, its row removed, so
the daemon's pass counts it again; `0020_run_clock_recounted` gives each run's clock its wait on other runs (`runsMs`), keeps a finished
run's clock in the `doc` of its `run_facts` row in place of `wall_ms`, and has the pass judge every run again; `0021_run_holds_lifted`
adds from when to when each hold stood on a run to its row (`lifted`) and a wait on a card to its clock (`cardsMs`); `0024_feed_folded`
adds the row the feed carries of the lines it dropped, none until it drops some; `0026_task_packs` adds the packs of settled tasks'
journals (`task_packs`, `packed_tasks`), empty until the daemon's sweep moves some there. A file
of a migration below the baseline is refused `older` and one a newer release wrote `newer`, each by the Migrator's loader inside the
Migrator's transaction, naming the command to type; a new migration is appended there, never an edit of one. A file that dropped its
first table is rebuilt once (`VACUUM`), by the sweep's rule on free space: a quarter of it or more, and at least 10 MiB (`shrinkDue`).
The Proposal door (`src/proposal/proposal.store.ts`) holds each proposal as a row of `proposals` (`namespace`,
`name`), its `resourceVersion` the row's revision, a write back refused `Conflict` from a revision it is no longer at; the objects it
applies and the objects it replaced are Files of its factory, named by columns that are foreign keys to `files`, and its objects'
rows (`proposal_objects`) carry the lines an applied proposal added and removed, so a list reads rows alone. The file holds one
revision counter (`store_revision`: the head and the revision compacted up to), the change log (`changes`, a row for each write of a
table, in the write's own transaction, by the shared `tableWrite` in `src/keyspace/tables.store.ts`, which decides by `keyspaceWrite`,
judges Files by `pointersHold` and leaves SQL's foreign keys behind them, and which keeps in `was` what a watch resumed from a revision asks
of the row as it stood: a card's `doc`, a run's namespace and labels, nothing for any other kind). Unlike the doors above, it has no synchronous layer: its
shape's Effects are the keyspace's, its stand-in (`proposalDoorMemory`) the same code over a keyspace in memory, and no `doorOf`
reaches it.

A record stays under 1.5 MiB (`RECORD_CEILING`, etcd's) and names what is larger by a pointer: a row names the rows it points to by its
foreign keys (`files`, and `run_frozen` for the frozen records a run points to), which a compaction leaves and a
watch never reads. Each write's pointers are judged by `pointersHold` (`src/keyspace/keyspace.ts`, proved by the same contract) in its
own transaction, so a record that points to a key not live is refused `dangling` and the delete of a key a live record points to is
refused `referenced`. Files are the kind a pointer names: `Uploads` (`src/store-files/uploads.store.ts`, its stand-in `uploadsMemory`) holds
each as a row of `files` (`namespace`, id), its `digest` sha256 of its bytes, which stay a file under `<root>/files/<namespace>/`,
written before the record and removed after it, and named by objects' `FilePointer` (OCI's descriptor with the File's id). Its prune lets
go of a File through the keyspace, so one a live record points to is kept; bytes no row names, which a cut-off upload leaves, are strays:
the disk sweep lets them be for a day after they were last written, says them on the feed, and removes them 7 days after that.

**Frozen content** is what a run froze — its workflow folder, its carried folder, its dependencies' plugin and each step's rendered agent folder — kept
once under the digest of what it holds: the bytes at `<root>/frozen/<hex>/` (written beside it and renamed into place, every file read-only) and a row
of the `frozen` table, key `/registry/frozen/<hex>` (`FrozenDoor`, `src/frozen/frozen.store.ts`, which decides what goes; the bytes are the layer's, `src/store-files/frozen-files.store.ts`). A run's record names each by its digest and every write of it points to those
keys (`frozenKeysOf`, rows of `run_frozen`), so two runs of one workflow share one folder per content and the keyspace refuses to delete what a run names. A start and a
refresh write nothing under `runs/<id>/` but its artifacts, inputs and work. Deleting a run leaves its frozen content for the daemon's sweep (`frozenSweep`, `src/frozen/sweep.verb.ts`): it tries to delete the record of each content kept a
day or more ago, which the keyspace refuses while a run names it (`referenced`), and only a record it deleted has its folder moved aside in the same
transaction and then removed, so a `keep` of the same content (which checks the folder in its own transaction and stamps `keptAt`) is never left with a record and
no folder; folders no record names go once a day old. A run written before it is converted by no release after v1.125.0: a store that holds one is refused as it is opened
(`0037_runs_converted`, below).

A watch from a revision is served from the keyspace (`Keyspace.sinceKind`): each kind the api lists is made of records (`WATCHED_KINDS`,
`src/list-watch/kind-watch.ts`), an object's `resourceVersion` the highest revision among them and a list's the head it was read at, a
watch asked after revision R sent the objects whose records moved after R (`objectChange`, proved by `contracts/kind-watch.contract.ts`),
refused 410 below the compacted revision and 400 above the head. A kind is watched from the change log, in one transaction. A definition stays a file and has a row in the definition index
(the `definitions` table, named `<scope>/<kind>/<name>`, `src/definition-index/`), which the daemon's sweep writes only where the file's digest
moved (`recordDue`, `contracts/observed.contract.ts`). Compaction keeps the last 5 minutes at least: each sweep's head and time are rows
of `sweeps` (a table of the baseline), and a compaction reaches the head of the latest sweep at least 5 minutes old (`compactTo`); it deletes the change log up to that revision and records it in `store_revision`.

The other kinds of record followed it into the keyspace: subscriptions and their deliveries,
session and standing tokens (`session_tokens`, `standing_tokens`, plain rows; a standing token's name checked and
taken in the transaction that writes it) and the inbox's cards and the tick's tries. Each kind's door is one real engine over the
keyspace (`<kind>Records`), its memory stand-in the same code over a keyspace in memory (`STAND_INS`). No release after
v1.124.0 imports the files earlier ones kept these in. The migration `0035_files_imported` asks the store once, before it changes
anything, whether it still holds one (`formerRecordsLeft`, `src/keyspace/former-records.store.ts`, whose judgement of a path is proved by
`contracts/former-record.contract.ts`), and refuses the open `NotImported`, naming the release to run first. The migration `0036_journals_imported` asks once
more, for the runtime's journal files alone, which releases up to it still imported; it drops the table of those imports and moves the copy
they kept, `engine/imported/`, to `imported/engine/` (`src/keyspace/journals-imported.store.ts`). The migration `0037_runs_converted`
asks once whether a run is still as a release before the frozen store wrote it (`unconvertedRuns`, `src/keyspace/unconverted-runs.store.ts`, whose
judgement of a run is proved by `contracts/unconverted-run.contract.ts`), and refuses the open the same way, naming the release that
converts. The migration `0038_daemon_state` makes the tables of what the daemon keeps for itself, where the branches stood, the recent
passes, each schedule's last try and the programs' tasks, and makes rows once of the files earlier releases kept them in
(`src/keyspace/daemon-state.store.ts`): it refuses nothing. A file that reads whole is moved to `imported/state/`, and one that does not
stays, which the disk sweep says on the feed once. The migration `0039_chat` does the same for Nemia's chat
(`src/keyspace/chat-tables.store.ts`): a file of marks that does not read whole owes nothing again, what no mark names being taken as
carried (`contracts/marks-assumed.contract.ts`). The migration `0040_last_pass` does it for what the last pass cost and the ceilings it ran
with (`src/keyspace/last-pass.store.ts`). What is read before the database opens stays a file: who holds the store (`daemon.json`) and the
oldest release that can read it (`store.json`). An open after it reads no folder for a
record. What the import had moved aside, `<root>/imported/`, is said on the feed once by the disk sweep, with its size and
its date, and removed seven days later unless a person keeps it (`importedFate`, `src/store-files/imported.ts`, proved by
`contracts/imported-folder.contract.ts`). The keyspace is its owner's alone: `db/` is 0700 and `state.db` 0600. A
run's markers are rows of its own tables.

**The Task door.** A task's journal is read and written through the runtime's `Journal` (`packages/agent-runtime/src/core/engine/journal.ts`),
which is the Task door: every store reaches the engine through `Journal.layer`, so the door holds a hand-written store as it holds the
files and the memory layers. Its methods take and give a branded `TaskId`, nominal on read, so a journal written under any id still
reads, while a store implements plain strings. Before any store is written, an append is asked of `appendRefusal`
(`src/core/engine/append-refusal.ts`, proved by `contracts/journal.contract.ts`): a filing under an id no file can be named by, a second
filing of a task, an entry to a task never filed or forgotten, and a start that is not `attempts.length + 1` are refused `JournalError`
with a closed `reason`, which `file` turns into `FileRefused` for the two a caller made. The files layer holds `FiledTwice` and
`NotFiled` again under the feed's lock, as an exclusive create, so two processes cannot both pass. One table of walks holds the files
and both memory layers to each other (`packages/agent-runtime/test/journal-walks.ts`). The runtime takes the doors' pattern and none
of their code: the shape — a door per aggregate, its invariants refused at it, one table of walks over every layer — belongs below both
layers, and each keeps a runner of its own today (`test/door-walks.ts` above, `test/journal-walks.ts` and `test/engine-walks.ts` in the
runtime). Hoisting one generic runner into `agent-runtime/testing`, which the orchestrator's doors would then take, is the candidate move.

The orchestrator's store packs the journals of settled tasks (`src/task-events/pack.verb.ts`, a sweep of the daemon's, every hour): a task
that settled more than three days ago, with nothing appended since, has its entries moved from `task_events` into a pack, a compressed
row of several tasks' (`packs.store.ts`), in one transaction. When is `packDue`'s, proved by `contracts/pack-due.contract.ts`. Nothing is
lost: `read` gives the packed entries and any row appended since as one journal, at the stamp it had, so a run judged again answers as it
did. A packed entry has left the engine's feed, and a cursor from before the last one packed is answered `expired`. A forget writes each
pack its tasks were in again without them, in its own transaction, so no text of a forgotten task is left. What the runtime's disk
measure reads of a journal (`journalSummaryOf`) is kept beside each packed task and given back by `JournalOps.summaries`, so a new
process opens no pack unless a reader asks for one of its tasks.

Both shells are level-triggered, and wake on an event with a timer as backstop (*The controllers*, which states the rule once): a pass reads the world, decides and acts, and carries nothing between passes that the
next could not read again. The one thing the orchestrator's tick keeps in memory is a cache under that rule, not beside
it: the working set (`src/tick/working-set.verb.ts`), the runs not finished with what the daemon last read of each (its record, its stamp, what its pass advanced) — a run is read when a write names it, never listed with the rest. A run
that is over leaves it once nothing more is owed (`leavesWorkingSet`, `src/tick/working-set.verb.ts`, proved by `contracts/working-set.contract.ts`: it has ended, its status is written as finished, its worktrees are settled and its feed has said its last words), and it returns by a write that names it. A start reads the rows of the runs not finished and no other. The set is rebuilt from those rows on a restart, so it never decides what a full read would not; `WF_VERIFY_REST` judges every answer from it in full as well. Beside it, the pass's `standing` keeps what it last read of each result branch against
its run's `baseRef`, keyed by two commit ids — the commit judged and the `baseRef` — so a fact that never goes stale; the place believes it
only while the branch's commit is still the one judged, and a restart asks every `baseRef` once (`StandingMemo` in
`src/standing/standing.verb.ts`). The stats keep theirs in the keyspace, not in a process: each try a run files has a row in `tries` (and each check one in `checks`), made by the write of the run's record and filled in with its figures by the first pass that reads its task settled (`src/stats/try-rows.verb.ts`, the only time its journals are read for the stats), and each run that is over has a row in `run_facts`; each attempt of a long-lived session, which is of no run, has one in `session_attempts`, written off the views of the step's last tick (`src/stats/session-attempts.verb.ts`); and each stretch a factory was at work or idle, and why, has one in `activity_spans`, written by the step after that tick (`src/stats/idle.verb.ts`); the stats read only these rows, and a new figure is a migration of the tables, since a settled task takes no event, and the api holds one memo more: the informer (*Who owns what*, `Informer` in `src/rest/informer.verb.ts`), each run's judgement while
its record, its files in the store, its tasks on the feed, its branches' tips and the programs it waits on stand — a run at rest across passes, a moving run
within the pass that judged it — read by the run object, its sub-resources and the list's `runs` entry through `runsSummarized` in
`src/summary/summary.verb.ts`, every memo brought up to the feed by `src/rest/rest.verb.ts`. The `runs open`
and `runs finished` entries (`src/runlist/runlist.verb.ts`) answer through the same memo and keep nothing of their own. The api holds
both for an app; `wf stats` and `wf get runs` keep none, and the api's tests read every answer from them afresh as well (`WF_VERIFY_REST`).
The informer is a cache of a pure function, in memory only, which a restart rebuilds, and so is the api's memory of template readings (`TemplateReadings`, *The Template door*); the rows of a run's tries are derived rows of the keyspace, written by the pass as each try settles.

What a reading request takes from the disk goes through one seat (`fileReads`, `packages/agent-orchestrator/src/file-reads/file-reads.store.ts`),
in three layers. A **look** is a GET's or a HEAD's: it asks a path once by each call, its absence and its refusal included, and every later
question of that request takes that answer (`lookedOnce`, `apps/api/src/layer.ts`). The **process** keeps a file's bytes and a folder's entries
only while one `stat` of the path still marks what was read, and never on a mark younger than two seconds, so an edit by hand shows on the
next request, one of the same size within the same tick included (`contracts/kept-file.contract.ts`). What is **builtin**, coming with the running
code (its skills, workflows, servers and templates), is read once for the life of the process, since an upgrade starts another. A write, a
daemon's pass and the CLI open no look and read the disk itself, but for what is builtin. `WF_VERIFY_REST` reads each kept answer afresh too, and refuses one that differs.

## The rules

**1. Between packages, only the public contract.** Code outside packages/agent-runtime reaches it through
`agent-runtime`, and its vocabulary through `agent-runtime/vocabulary`, alone; a test file, and no file of a `src` or a `bin`, may also
import `agent-runtime/testing`, the engine's stand-in (`testingBreaches` in the runtime's `contract.test.ts`). That rules out its src/ by
any route: a subpath not in its `exports`, a relative path, `import.meta.resolve`, or a path built with path.join. `decide` is exported
by no entry, and the stand-in by the testing entry alone. The apps
reach packages/agent-orchestrator through `agent-orchestrator`, `agent-orchestrator/run`,
and `agent-orchestrator/workflow` alone; `apps/cli/src/local.ts`, and no other file, resolves `agent-orchestrator/bin` and
`agent-orchestrator/bin/wf` to the file it spawns, and no file imports either (`binBreaches` in the orchestrator's `contract.test.ts`);
a test file, and no file of a `src` or a `bin`, may also import `agent-orchestrator/testing`,
the test place (`testingBreaches` in the orchestrator's `contract.test.ts`). Code outside packages/objects reaches it through `objects`
alone (`OBJECTS` in the orchestrator's `contract.test.ts`), and no file of the runtime's `src` or `bin` reaches it at all
(`objectsBreaches` in the runtime's `contract.test.ts`). Code outside packages/ui imports it through the entries its `package.json`
exports alone (`UI` in the orchestrator's `contract.test.ts`). `./workflow` is the pure format, and what reads a folder from disk, and the
refusals by kind, are exported from `agent-orchestrator`. XState is a dependency
of the runtime alone: `src/core/lifecycle.ts` is the one file of any workspace that imports it, and neither entry exports it,
the machine, or the readings `decide` moves by. `agent-runtime` exports the lifecycle's graph as plain data (`lifecycleGraph`: its states, edges and a person's verbs),
which the board draws. The packages' entries are Effect, and the api is the system's public interface: a verb is a program its
caller runs over the engine with `runWith`, and `ae` runs each verb of `Engine.layer(…)` as an Effect. No entry of the runtime exports
a function that answers a Promise (`packages/agent-runtime/test/plain-faces.test.ts`).

Lint holds the layers' imports as they are typed: `.oxlintrc.json` sets `no-restricted-imports` in one block per layer, over its
source. The web's imports no workspace package but `objects` and `ui`, the second by its entries (`ui/ds`, `ui/ds/components/<Part>`,
`ui/ds/utils`, `ui/ds/icons`), no harness SDK and no path into `packages/`; the cli's (`apps/cli/src` and
`apps/cli/bin`) imports none of them either but `objects`, and nothing of the api, not even a type; the api's imports the orchestrator through its three entries alone, and no runtime or harness SDK; the orchestrator's imports no
harness SDK; the runtime's imports no layer above it, and not `objects`; the objects' (`packages/objects/src`) imports `effect` and
its own files alone; and the ui's (`packages/ui/src`) imports `objects` and no other package of ours. Each block above the runtime
refuses a path into the objects (`objects/**`): they are reached by their entry. The cli's, the api's, the orchestrator's and the
runtime's refuse `ui` whole: only a surface draws. A harness SDK (`@anthropic-ai/claude-agent-sdk`, `@a2a-js/sdk`) is the runtime's alone.

Tests: `packages/agent-runtime/test/contract.test.ts`, `packages/agent-orchestrator/test/contract.test.ts`,
`packages/agent-runtime/test/xstate-boundary.test.ts`, and `packages/agent-orchestrator/test/imports.boundary.test.ts`, which runs oxlint
with the layers' blocks on planted files.

**2. Inside the orchestrator, every file is of one of five kinds**, held by
`packages/agent-orchestrator/test/boundary.test.ts`. A file in a feature folder (`src/<feature>/`) says its kind by its
name: `x.store.ts` is a store, `x.verb.ts` a verb, `x.model.ts` a model, any other name pure, and every file of `src/cli/`
is the CLI's.
A file at the top of `src/` is named in `PURE`, `STORE`, `VERB` or `CLIENT`.

- **pure** imports no agent-runtime, no node:fs (nor fs/promises), no node:child_process, no node:http, node:https,
  node:net or node:os, reads neither `process.env` nor `fetch`, and imports no file of the other kinds: radius, rendering,
  retry, run and workflow at the top, and the folders' own — agents, artifacts, branches, cap,
  check, closeout, daemon, disk, ending, feed, file-before, folder, former, gate, harness, inbox, keys, keyspace, merge, meter, plan, prune, record, refusal,
  rest, say, series, skills, status, step, subscription, timeline, views, wait, workflow, workspace.
- **store** is the I/O beneath the verbs. It imports no agent-runtime, never a verb and not the client:
  branches and artifacts at the top, and record.store, folder.store, write.store, worktree.store, agents.store,
  custom.store, read.store (in agents and in skills), skills.store, plan.store, daemon.store, feed.store, inbox.store, tally.store,
  places.store, config.store, whole-file.store, alive.store, series.store, subscription.store, disk.store, a2a.store,
  keyspace.store and frozen.store in the folders. They load as a tree. At the bottom are keyspace/keyspace.store.ts (the keyspace, one
  SQLite file), record/places.store.ts, skills/read.store.ts (where agents and skills are looked for, and the skills read there),
  skills/listed.store.ts (the skills a harness lists of a folder), frontmatter/markdown.store.ts (the markdown files under a folder),
  real-path/real-path.store.ts (a path as git names it),
  meter/tally.store.ts (the pass's meter), whole-file/whole-file.store.ts (`writeWhole`, a file's text written to a hidden file beside
  it and renamed over it), process/alive.store.ts (`alive`, whether a pid is there, a refusal for want of permission counting as there)
  and config/config.store.ts, store-files/paths.store.ts (the paths the store keeps and what is done on them, which the layer's step-files, run-files, frozen-files and upload-files are over), and pace/pace.store.ts (the signal of the keys the store wrote), which import no store file; the keyspace imports the signal alone; config/root.store.ts, the store's
  root as the service a program is given, imports config.store.ts and nothing else. agents/read.store.ts (the
  agents read, and a person's custom instructions) imports only skills/read.store.ts; folder/folder.store.ts imports only
  agents/read.store.ts and skills/read.store.ts; record/record.store.ts imports only the bottom stores and folder.store.ts;
  workspace/worktree.store.ts imports only record.store.ts, places.store.ts, tally.store.ts and place/place.store.ts; folder/write.store.ts
  imports only record.store.ts, the two reads and factory/factory.store.ts. Any other store file imports only these, and none imports it.
  Outside the store, only the client and the verbs beneath the CLI import a store file, and one of them imports
  each.
- **verb** uses the runtime through the client: runner.ts, the package's root, which re-exports by name; the tick
  (tick.verb, advance.verb) and the verbs beneath it, one feature each (views.verb, file.verb, cap.verb,
  meter.verb, start.verb, plan.verb, inbox.verb, cancel.verb, retry.verb, gate.verb, say.verb, wait.verb, round.verb,
  merge.verb, list.verb, decide.verb, forget.verb, prune.verb, teardown.verb, disk.verb); and src/cli/ and the bins,
  bin/nemia.ts and its alias bin/wf.ts, above it. A verb reaches the client itself or through a verb it imports.
  src/cli/ reaches the package only through runner.ts, workflow.ts and its own files, and each bin only through cli/main.ts
  and cli/exit.ts. The client and
  the verbs import one another with no cycle.
- **client** is `src/runtime-client.ts`, the subject of the third rule.
- **model** is a layer's declaration of its entities as Effect Schemas — its branded ids, its aggregates and their invariants —
  beside each context's glossary (`record/record.model.ts` for run-core), with the printer and the whole diagram in `src/model/`,
  which holds model files alone. It imports Effect, other model files and pure files, nothing else, and no pure file imports it but for
  its types alone (`import type`, erased as the file loads: `record.ts`'s `Run` is the model's encoded type), so
  `agent-orchestrator/run` and `/workflow` load none (`TYPES_OF` in `test/boundary.test.ts`). A model reshapes nothing: its doors adopt it slice by slice, each read
  decoding through it once its slice comes (`packages/agent-orchestrator/docs/model.md`).

A place's code (`place/<name>/`, the git place's `place.ts`, `git.ts` and `verbs/`) is none of the five, and stands beside `src`: it
imports node's built-ins, `effect`, its own files, and what a place is (`src/place/place.ts`, `src/place/place.store.ts`), and one file
of `src` alone imports it, `src/place/builtin.verb.ts`, which gives it as a layer (`gitPlaceLayer`); every other file asks the place it
is given (`PlaceService`). `placeBreaks` in the same test holds both. What the machine does for a place, the wall a git that writes runs
behind, is the runtime's (`writesOnly`), which that same file hands to it: which git takes it, and over which paths, is the place's. A
git that needs the person's sign-in runs bare, in a repository aside that no session reaches (`place/git/aside.ts`). A program's git is
held the same way by a second copy, since a program may import neither the place nor the runtime:
`packages/templates/programs/landing/wall.ts` and `aside.ts`. A change to one copy is a change to both. The CLI's `main` is handed its place as it is handed its engine,
the git place where it is handed none, and each command gives its program that one: `test/cli-place.test.ts` refuses a file of
`src/cli` that names the git place.

A file in src or bin that no kind names fails the suite. `packages/agent-orchestrator/test/layout.test.ts` holds the
folders by the rule every package keeps, *Folders, in every package* below: here a part's faced code is its pure code, imported
from outside its concept through the part's face; a store, a verb or a model is imported by its own path, and `src/cli/` has no face.

**3. The runtime is reached through one client.** Of the orchestrator's files, `src/runtime-client.ts` alone imports
agent-runtime, a type included (`CLIENT` in test/boundary.test.ts). It creates the runtime (`engine(env)`, `HARNESSES`): the
runtime's `Engine` service from `agent-runtime`, built once, each verb an Effect a verb's program reads with `asked`
(`engineOf`, which a test hands a layer of its own); a caller runs a program over it with `runWith`. It passes the runtime's surface through rather than wrapping it. Every verb beneath the CLI reaches it, itself or
through a verb it imports, but the feed's verb, which reaches no runtime (`DOORED_ONLY`), and it imports no verb. The runtime's behaviour comes through the client; its vocabulary through
its pure door, `agent-runtime/vocabulary` (`src/vocabulary.ts`: the words each harness takes, per key (`HARNESS_CHOICES`), `fenceReach`, `unruledIn`, and the folders a
harness reads as its own configuration in a mounted folder (`configFolderIn`), with no Effect and no I/O, held by `packages/agent-runtime/test/vocabulary-door.test.ts`), which any file of the orchestrator imports, a pure one included
(`VOCABULARY` in test/boundary.test.ts).

**Inside the runtime, folders by feature**, held by path in `packages/agent-runtime/test/layout.test.ts`. The entries,
`src/index.ts`, the vocabulary door `src/vocabulary.ts` and the testing entry `src/testing.ts`, are the only files flat in `src/`; each
re-exports by name. The testing entry gives `testEngine()` (`src/service/test-engine.ts`, beside `Engine`), which no file of `src` or
`bin` takes, and whose own files import Effect and the engine service alone (`test/testing-door.test.ts`). `core/` is the judgement
(`domain.ts`, `session.ts`, `lifecycle.ts`) and `core/engine/` its shell (the engine, filing, the journal, the memo, the tally);
`harness/` is the seam (`seam.ts`, `args.ts`) and each harness's driver beneath it (`claude/`, `codex/`, `detached/`); `a2a/` is
the one place the A2A SDK is imported; `service/` is the engine as an Effect service, and `cli/` the `ae`
command. The core imports of the harnesses only `seam.ts`, `args.ts` and the harness face;
neither the core nor a harness imports `a2a/`, `service/` or `cli/`; `cli/` reaches the runtime through `src/index.ts` alone; and no two files import each other's values,
directly or around a loop. A folder another folder reads has a face, `index.ts`.

**The api's kinds and folders.** The api is routes over readers, and has two kinds of file, held by `apps/api/test/kinds.test.ts`:
the entry files, `main.ts`, `app.ts` and `layer.ts`, which may read the environment and serve HTTP; and the readers, every other file,
which import no node:fs (nor fs/promises), node:child_process, node:http, node:https, node:net or node:os, nor `@hono/node-server`,
and read neither `process.env` nor `fetch`. A reader that does today is listed with what it reaches (`MOVES`), and the list only
shrinks. Its `src/` is a folder per page or verb a
person uses — `runs/`, `objects/` (the handlers of the run object and the cards, and the mount that serves every endpoint of `objects`' `Api`, the one route table, under Hono as host), `openapi/`, `steps/`, `decide/`, `server/`, `nemia/`, `asks/`, `inbox/`, `factory/`, `skills/`, `workflows/`,
`agents/`. The root holds `main.ts`, `app.ts`, `port.ts`, `guard.ts`, `store.ts`, `layer.ts` (the services a handler reads, and
`served`, which runs it on the app's `ManagedRuntime`) and nothing else; the mount decodes a body by its endpoint's Schema (`decodeRefused`, `objects/serve.ts`).
Its folders keep the rule every package keeps, *Folders, in every package* below; a folder of two files or more has a face,
`index.ts`, which holds only re-exports by name, and one of one file has none. `app.ts` mounts `objects`' `Api` once, and each folder's handlers are built from it through its face. An
import between two folders names the file it needs wherever the face would close a cycle — `steps/` reads a run's try — since a cycle
of values passes the typecheck and fails only as the modules load. Test: `apps/api/test/layout.test.ts`.

**4. Each layer says its own words**, held by `packages/agent-orchestrator/test/words.test.ts`. A harness's words — Claude Code's,
Codex's and Anthropic's names, and the runtime's own permission modes and sandboxes but the plain English ones — stay in
packages/agent-runtime: not in the orchestrator's `src` and `bin`, `apps/api/src` or `apps/web/src`, but in the few files
`HARNESS_KEPT` names, each held to its count with why: a file that points a client at what only one harness offers (the MCP port's
instructions, at the channel Claude Code starts over stdio, which a remote port cannot be). A workflow's words — a workflow,
a step, a gate, a factory, a closeout, the orchestrator, `wf` and Nemia — stay out of the runtime's `src` and `bin`. The nemia factory's
team — the agents of `packages/templates/sdlc/agents/`, Ada who left it, and the owner's factory, `pipao` — stays out of every package's `src`, `test`, `bin` and
`place` and every app's `src` and `test`, tests included, so that no product test passes only with the team present; nor does any of
them name a path into the team's workflows (`workflows/<one of sdlc's>`, or a checkout's `workflows/` reached from its root). Those
two are counted in `packages/agent-orchestrator/test/team-names.baseline.ts`, each entry naming the move that clears it. A word is matched whole and in any case, comments
included. Each file that says one today is counted, and the count only shrinks. Each context lists its own words in a
`glossary.json` at its door, a word and the spellings it retired, and `tools/guards/test/glossary.test.ts` counts each retired spelling
under its table's paths the same way.

Each rule's test first refuses planted source that breaks it, so none can pass by reading nothing. The contract tests
read every file git lists outside their package; `turbo.json` makes the apps' `src` and `test`, for the runtime the apps' root
`.ts` files and the orchestrator's source and tests, and for the orchestrator `packages/templates/sdlc/`, inputs of their package's test (`tools/guards/test/turbo-inputs.test.ts`),
so a breach there cannot replay a pass from turbo's cache. A change to any other file outside a package is not in its
cache key: run `npx turbo run test --force` after one.

**5. A thing with a lifecycle has one machine, and one writer.** A thing whose state several verbs or passes move — a run, a hold, the
store's pause, a card, a session at its harness — is written in one shape, so that its moves are in one place and nothing else makes
one:

- **Its state is one closed type, read afresh.** A pure function reads the state from the facts as they stand — a file, a journal's
  fold — on every pass and by every verb, and nothing carries it between two reads. Every file present reads as some state: a
  combination nobody should have written has a state of its own, never a branch that is missing.
- **Its moves are one pure function**, `(state, event) → a move, no move, or a refusal by kind`, written so that the verifier reads it
  (a library's table is only trusted by a contract, `assume`), with a contract whose laws say every answer it gives. Its diagram is
  printed from that function, between `diagram:<name>` markers.
- **One store file writes its facts, and asks that function before each write.** A write keeps its own guard against another hand (an
  exclusive create, a text compared before an unlink): two callers can read one state. A test walks every state and event against
  the store and the function together, and another refuses a file of `src` besides the store that names those facts.
- **What a state means elsewhere is a table over the states** — the words said of it, what a pass does under it — typed
  `Record<State, …>`, so a state added with no line fails the typecheck. A reader never re-derives the state from the facts.

A duty a factory's program holds in a run's setup or teardown is written so: `dutyMove` (`src/duty/duty.ts`) is its machine,
`src/runs/duties.store.ts` its one writer, asked by the pass, by the teardown's sweep and by an answer (`nemia condition <run> <duty>`), and
its contract, `contracts/run-duty.contract.ts`, names no run, so a step or a session may hold one later by the same machine.

**Where a state is worked out and never written, there is no move to ask for.** A run's status is `assess`'s reading of its steps on
every pass: nothing writes it, so it has no event and no writer, and the second and third parts above do not apply to it. What applies
is the first and the last: one closed type every reader takes (objects' `RunStatusWord`), and what a status means as a table over it
that each reader asks in place of a list of its own (`RUN_ENDING`, `packages/agent-orchestrator/src/run-ending/run-ending.ts`: the
readers that asked "is this run over" had parted on a failed run, which has ended and may be tried again). The moves of such a thing
are its parts' — a run's steps — and a person's marks on it (called off, held, pruned), which are written, and take the whole shape
(`packages/agent-orchestrator/src/run-marks/run-marks.ts`): one word for each set of the three, so no set of files is unreadable, one
move function the writers of those files ask, and what a set means to a pass as a table over the words.

The store's pause is the first written so (`packages/agent-orchestrator/src/pause-machine/pause-machine.ts`, `pause.store.ts`), and the proposal's phase follows (`packages/agent-orchestrator/src/proposal/machine.ts`, `proposal.store.ts`). The runtime's task
lifecycle has the first two parts on a table the contract trusts. The lifecycles not yet one machine are the rows marked `implicit`
(the step, Nemia's session, the inbox card, and the others in the table).

**Each closed state type says what it is, in the `lifecycle` column of its glossary row.** A type of a `phase`, `status` or `state` field that a door reaches
is one of four things: a `machine` (its move function, its store, the store's raw writers and its tables), `worked-out` (its reader and its tables),
`implicit` (a lifecycle that is not yet one machine), or `not-a-lifecycle` (a reading, with why). The Glossary page draws the column.
`tools/guards/test/machines.test.ts` holds three rules over it, each refused first on planted source: (a) a closed state field at a door whose
type no row registers is refused; (b) comparing a registered lifecycle with a word (`===`, `!==`, `==`, `!=`, a `case`) in a file that is not one of
the type's own is refused, today's counts held per type and file in `machines.baseline.ts`, which only shrinks; (c) a machine's writers are
called from its store alone, and the store names its move function. A type is known by its words, so a field built from a schema with no
alias is held to the same row.

**6. The run engine never imports packaging.** Packaging is the code that brings a package (a template, an add-on, a skill catalog or
plugin, an agent source) into a factory and keeps it up to date: `src/template`, `adopt`, `archive`, `sources`, `factory/applied`,
`factory/upgrade` and the `skills/catalog`, `install` and `plugin` files. The engine is every other file of `src` and `bin`: a new folder
is held by the rule the day it is written. What is no engine and may import packaging is listed with why:
`src/command`, `apply`, `controller`, `definition-index`, `factory` (the whole folder but its two packaging parts), `library`, `propose`,
`model` and the package's entry, `src/runner.ts`. The rule counts value imports; a type
import is erased. Packaging may import the engine. `packages/agent-orchestrator/test/packaging.test.ts` holds it over
`test/groups.ts`, with no baseline, and its refusal names the import and both fixes.

## Folders, in every package

Pieces that change together live together. The rule is written here once, judged once by `tools/test-kit/layout.ts` (`test-kit/layout`),
and held in each package by its own layout test over its source: `packages/agent-orchestrator/test/layout.test.ts`,
`packages/agent-runtime/test/layout.test.ts`, `apps/api/test/layout.test.ts`, `apps/cli/test/layout.test.ts`,
`packages/objects/test/layout.test.ts`, `packages/sdk/test/layout.test.ts` and `packages/ui/test/layout.test.ts`, which leaves out the vendored kit. Each passes its root and keeps what is its own besides: the orchestrator's kinds, the runtime's
reach by path, the api's root and its faces.

- **A folder is a concept**: a context of a glossary, or a part of one. A file sits at most at `src/<concept>/<part>/<file>`; a file at
  `src/a/b/c/d.ts` is refused (`depthBreaks`). There is no count of a folder's files: a concept holds what changes with it.
- **No folder or file is named for no concept**: `utils`, `helpers`, `common`, `shared` and `misc` are refused, as a whole name or before
  the name's first dot (`namelessBreaks`). What two concepts share lives in a file named for what it does, beside the code that uses it.
- **A face per folder**, where the package has the face rule: a part's faced code is read from outside through the part's `index.ts`,
  or its one faced file when it has no `index.ts` (`faceBreaks`). Outside means outside the **concept**: a file anywhere in
  `src/factory/**` imports any file of `src/factory/**` by path, and a file outside imports a part's faced code through that part's face.
  The face is per folder rather than per concept because one face over a whole concept closes value cycles its parts do not have.
- **No two files need each other's values** (`cycles` over `valueGraph`), directly or around a loop: a type-only import is erased, so it
  may cycle. No source file imports a test (`testImports`), and a face re-exports by name (`starExports`); `objects`' entry alone re-exports whole, only its door files, each of which re-exports by name (`packages/objects/test/layout.test.ts`).
- **A file stops at 800 code lines**: `max-lines` is an error at 800, blank lines and comments left out, with no ceiling for any file
  (`tools/guards/test/limits.test.ts`). A file that reaches it is cut along its concepts; no file under it is split for its size. Test
  files are unlimited, and the function limits (80 lines, cyclomatic 20, cognitive 15) are unchanged.

A folder the rule does not fit today reshapes when it is next touched.
