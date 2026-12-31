# Backends: where a session runs

A **backend** is where a session's process runs, and what the runtime does at its start with each thing the session asks of that place.
The runtime alone chooses it, and a task, a step, an agent or a workflow never names one. The code is `src/harness/backend.ts` (the
seam), `src/harness/host.ts` (the host backend), `src/harness/wall-backend.ts` (the wall backend) and `src/harness/chosen-backend.ts` (the
choice); what a backend does with a request is proved in `contracts/backend.contract.ts`, and the choice in `contracts/wall-start.contract.ts`.
A harness the engine is configured with may be marked to run on the host whatever is chosen (*A privileged harness*).

## The choice, at each start

The engine hands its sessions one backend, `chosenBackend`, which asks at every start (`startsOn`): where the machine can wall, the
session starts inside the wall, always; where it cannot, it starts on the host only if the layer above lets it run bare, and is refused otherwise, with
what the wall needs and the layer's own words. Leave to run bare is `EngineOptions.wall.bare`: `allowed()`, asked at each start, and
`words`, what a refusal says to do beside installing the wall. An engine given none lets every session run bare, as
`ae` does. The orchestrator gives one, which reads a person's word (`storeWall`).

**What the machine can do is read by one probe** (`wallNow`), which starts the wall's program in a child of its own, never in the
engine's loop, and gives it five seconds: one that hangs reads missing and holds nothing else up. An answer that the machine walls is kept
for the process. A missing one is asked again once it is ten seconds old, so a wall installed while the engine runs is used at the next
start, with no restart. The first pass waits for the first answer. `Engine.wall()` is the same read for the layer above (`WallRead`):
`walls`, or `missing` with the words and each command that mends it.

## What a backend is given

At the start of every local session — the detached worker's (`startable`: Codex, a command, a Claude Code job) and the attached
holder's (`startSession`: Claude Code through the SDK) — before any run file is written, the backend is asked `place(request)`. The
request's words (`askedOf`):

| Word | Read off the request |
| --- | --- |
| `memoryLimit` | `resources.limits.memory` |
| `readOnlyMount`, `writableMount` | `config.mounts` by `readOnly`; the session's `cwd` is not a mount |
| `secretEnv` | `secretEnv`, the secrets laid in the process's environment |
| `credentials` | `mcpTokenFiles`, `credentialsFolder`, or a `config.harnessFolder` of the harness's |
| `networkOpen`, `networkNone` | `network`, which is `open` where absent |

The argv and the `cwd` are the other two things it is given: the argv is what it puts the process behind (the scope's prefix), and the
`cwd` is checked to be a directory by the spawn.

## What a backend must do with each

Of each word the backend says how it holds it (`Holds`):

- **walled**: the system enforces it for every process the session starts;
- **unwalled**: the session gets it, and nothing below the harness holds it;
- **refused**: the backend cannot give it. The session is not started (**fail closed**), and the backend's own words say what to install
  or change (`BackendDeclaration.refusals`). The attempt ends `unstartable`, or the attached start throws `Refusal`.

`placementOf` decides: a request is refused on the first word it asks, in the order the words are listed, that the backend refuses, and is
placed otherwise (proved). `wallsOf` says whether the backend **walls its sessions**, the machine need "this machine walls its
sessions": it holds exactly when no word is left unwalled (proved).

## The host backend

Today's bare spawn under the cgroup scope (`cgroup.ts`). It walls a memory limit where the host makes a scope, and leaves every other
word it gives to the harness's own rules (a read-only mount is a deny rule of the harness, the network is open). So it **does not wall**
(`declared.walls` is false) and refuses `network: 'none'`, which it cannot hold: a task filed with it ends `unstartable` naming the fix.
Nothing else changed for a task filed before this.

It declares `processes: 'shared'`, the host's processes being every session's to see. Its `need` is met: whether a session may start
on it is the choice's to say. No variable turns the wall off, and Seatbelt's program is run by its one path, `/usr/bin/sandbox-exec`, never looked up
on PATH. The test suite runs with stand-ins first on PATH that make the probe find no wall (`tools/test-kit/unwalled.ts`: a `bwrap` that
fails, and the `true` the probe runs inside Seatbelt), since a test's stand-in harness writes its files in the test's scratch, which a walled
session cannot reach.

## The wall backend

The same scope and memory words as the host, and every other word but `networkNone` held by the operating system: the **whole harness
process** (Claude Code, Codex or the command, so its MCP servers, hooks and every child) runs inside the wall. It is put in front of the
harness's command, not the worker's (`Placed.wrap`): the worker writes the run file and the log under the runtime's store, so it stays
outside, behind the cgroup scope, which stays the memory wall on Linux (macOS still refuses a memory limit). The detached runner wraps the
command it writes into the run file's plan (`detached.ts`), and the attached holder wraps the SDK's own command (`spawnerOf`, the
`spawnClaudeCodeProcess` door of `sdk.d.ts`; the SDK's `sandbox` option walls Claude Code's commands, not Claude Code, its servers or the other
harnesses). The mechanisms are those of Anthropic's sandbox runtime: `sandbox-exec` with a generated profile on macOS, bubblewrap on Linux and WSL2.

**What it grants** (`wallOf`, `contracts/wall.contract.ts`: three of its laws are proved, the rest held by rows of `src/harness/wall.test.ts`): the session's folder, written; each mount at its mode; the
run's own folder, `<run>.own` beside its run file (`src/harness/detached/own-folder.ts`), which holds the home its harness runs under (a
held session's config folder is granted by itself), where it writes its closeout, its hold, its
bridge and what it heard of the plan: nothing else of `runs/`, which holds every session's run and request file; a temp folder of its own (below); and, to read, what the task has the harness read outside its folder (`HarnessSpec.reads`: for
Claude Code its prompt's file, its plugins' folders and a settings file), the system's folders and the file that names its name servers, the folders of `PATH`, the program's, the runtime's install, the
folder of each of its own remote servers' tokens, the folder of its login's copy and the engine's `EngineOptions.wall.reads`. That folder holds `token.json` alone, the access
token and its expiry; the refresh token stays in the runtime's store, outside the wall, and only the host spends it (`mcp-token.ts`). It is the folder
and not the file, since a bound file stays the one that was there at the start and a file the host renames into a bound folder is seen. For the same
reason a Claude Code job is given to read the folder of the store's sessions' drain, `sessions-drain/`, which holds the drain alone
(`src/core/engine/drain.ts`): a pause put or lifted while the job runs is seen, and the job cannot write it. It keeps the rest of the home, the runtime's store and the engine's
`wall.denied` (the orchestrator hands its store root and Nemia's client config), the folder Claude Code keeps every sign-in in, and
Codex's own home. What a session needs outside its folder is a mount the layer above hands it. A folder the session is handed that holds one of those is
**refused** with words naming both, never started with a weaker wall. A file or folder the runner names, to read or to write, is one it has made: one that is
not there refuses the start, never left out and never widened to the folder around it. A read-only mount may name the session's own folder, which it then
reads and does not write: the orchestrator mounts so the frozen home a step starts in. `readOnly` is the system's for every process the session starts.

**Claude Code's own sign-ins are copied, not granted.** Claude Code keeps the account's login and every server's browser sign-in, refresh
tokens included, in one `.credentials.json`, which no path of a wall can split. So its folder is kept from every walled session, and the host
writes what one session may read under the runtime's store (`src/harness/claude/handed.ts`): the login without its refresh token
(`claude-login`, `SpawnRequest.credentialsFolder`), and the access token of each server the task names (`claude-tokens`,
`SpawnRequest.mcpTokenFiles`). Each is granted to read. What is due is refreshed by Claude Code itself, run outside the wall on its own
file and under a config folder no session is granted, before a session starts and on the engine's tick while it runs; with no engine running, a session's login and tokens lapse. A task
whose `env` or `secretEnv` sets `CLAUDE_CONFIG_DIR` keeps the folder it names, and is handed no login. Where a copy
cannot be written the spawn is refused, naming the folder. On macOS the sign-ins are in the Keychain, and where there is no file nothing is copied.

**Each walled Claude Code session runs under a config folder of its own** (`SpawnRequest.sessionFolder`, `<run>.own/claude`), on Linux and
macOS alike, so a setting, a server, a plugin or a folder's trust a session leaves there is obeyed by no other session and no `claude` the
engine runs. The host's folder is the one the task names (`config.harnessFolder`), or `claude-folder` in the store, which trusts what the
engine's own `.claude.json` trusts then and no more (`claudeTrustFollowed`); no session is granted it. Before the start the host makes the
session's folder ready (`claudeFolderReady`, `src/harness/claude/taken.ts`): the accepted trust of the host's folder, and the conversation
the session resumes. Once nothing of the session runs, the engine's `release` takes that one conversation back into the host's folder and
removes the session's (`recordsTaken`), again at each pass until it is done. A session that names another conversation's id has its record
left where it is, with a warning, and never replaces the other's (`recordTaken`, proved by `contracts/record-taken.contract.ts`). What a
session left there is its word: no link is followed, no FIFO waited on, and an id that is no plain one names no file.

**Each walled Codex session runs under a home of its own too** (`HarnessSpec.home`, `ownHomeOps` in `src/harness/detached/own-home.ts`):
`<run>.own/codex`, its `CODEX_HOME`. The host's home, `$CODEX_HOME` or `~/.codex`, is kept from every walled session. Before the start the
host makes the session's ready (`codexHomeReady`, `src/harness/codex/home.ts`): the person's settings, instructions, rules, skills, prompts and
plugins as copies, `auth.json` as a link to the copy of the sign-in, and the rollout of the thread it resumes; never a server's credentials, a
database or another thread. The rollout is taken back as Claude Code's transcript is, by the same code (`src/harness/taken.ts`).
OpenAI's installer keeps the program itself in the host's home (`packages/standalone`), with only a link to it on `PATH`: a session is given
that program's release to read, and nothing else of the home (`codexProgramReads`, `src/harness/codex/program.ts`).

**Codex's sign-in is copied without its refresh token** (`src/harness/codex/handed.ts`; what the copy carries is `codexCopyOf`, proved by
`contracts/codex-copied.contract.ts`), alone in `codex-login` in the store, which a session may read. A ChatGPT sign-in is copied as its access
token, in the mode Codex never renews; a key as it is; a mode this runtime does not know not at all. The host's own Codex renews
it on the host's home, through its app-server and outside the wall, before a session starts and on the engine's tick, and a session under way
reads the new token on its next 401; with no engine running, its token lapses. The sign-in is read from `auth.json` alone: one kept in the
system's keychain leaves a walled session refused, in words naming the command that signs in to the file. Codex writes that file in place, so one that does
not decode is read again for half a second before it stands as no sign-in. A task whose `env` or `secretEnv` sets
`CODEX_HOME` runs under the home it names and is handed nothing, and one that asks for a `worktree` is refused. What this rests on is measured
at Codex's pin (`docs/harness.md`, *Codex's home, per walled session*).

**Each session has a temp folder of its own.** On Linux it is the empty `/tmp` bubblewrap makes. Seatbelt makes none, so on macOS the wall
makes a folder as it wraps the command, `ae-` and 12 characters inside the user's temp folder (`src/harness/session-temp.ts`), names it to
the session as `TMPDIR` and grants it to write; the rest of the user's temp folder is a denied folder, so the session neither reads nor
writes what other sessions and programs keep there. The wall names the folder to the harness too
(`Wrap`'s `temp`), which sets a variable of its own where its program does not follow `TMPDIR` (`HarnessSpec.tempEnv`): Claude Code's is
`CLAUDE_CODE_TMPDIR`. Where the folder cannot be made the start is refused. A task whose `env` or
`secretEnv` names a `TMPDIR` keeps the one it names. `DIRHELPER_USER_DIR_SUFFIX`, the folder's name, is set beside it for a program that asks
macOS for the temp folder and not `TMPDIR`, as `mktemp` with no template does. The folder is not in `<run>.own`, since a Unix socket's path
holds 103 characters on macOS and that one takes about 102 of them: in the user's temp folder it takes about 64, which leaves 38 for a
socket's name. The engine's `release` removes it once nothing of the session runs, and `forget` where no release did; its name is worked out
from the store and the session, so both find it with no record. A daemon restarted under another `TMPDIR` does not find those made before,
which macOS removes itself once unread for 3 days.

- **Linux and WSL2.** `bwrap --die-with-parent --unshare-pid --proc /proc --dev /dev --tmpfs /tmp --tmpfs $HOME`, then a bind per grant,
  parents first, so a read-only mount inside the session's folder is bound after it. Nothing else of the filesystem exists. The session has a
  pid namespace of its own and cannot list or signal a process outside it (`processes: 'own'`). `--new-session` is left out on purpose: a
  detached session has no terminal to inject into, and without it the walled processes keep the worker's process group, so its SIGTERM to
  the group still reaches them.
- **macOS.** `sandbox-exec -p <profile>`: everything allowed, the denied folders unreadable, nothing writable, then each grant read or read
  and written, the later rule winning. A folder between a writable grant and a read-only path inside it can be neither moved nor removed,
  since a rule holds a path by its name; bubblewrap binds each such folder on itself, which a move refuses too. Seatbelt has no pid namespace, so a session still sees the host's processes
  (`processes: 'shared'`). A grant inside a denied folder re-allows what it names, as it does the session's own temp folder.
- **The network is left open**: no `--unshare-net`, no network rule. `network: 'none'` is still refused.
- **Which bubblewrap.** The machine's own, the `bwrap` an absolute `PATH` entry finds, runs first: its distribution mends it, and Ubuntu's
  profile names its path. Where there is none, the copy a Linux release carries runs, `bwrap/bwrap` at the install's root
  (`tools/release/bwrap.ts`); a checkout carries none (`bwrapOf`, proved by `contracts/bwrap.contract.ts`). A machine's own that fails is
  said, never passed over for the release's. The reading that says the machine walls names the program the probe ran, and every session runs
  that one by its absolute path, whatever comes on `PATH` later.
- **The need.** `declared.need` reads missing where the probe finds no wall, with the exact commands: `sudo apt-get install
  bubblewrap` (or `dnf`, `pacman`), and on Ubuntu 24.04 and later, where AppArmor restricts unprivileged user namespaces, first a profile
  for bwrap alone (`/etc/apparmor.d/bwrap`), then, for every program of the machine, `sudo sysctl -w
  kernel.apparmor_restrict_unprivileged_userns=0` and the `/etc/sysctl.d/60-userns.conf` line that keeps it. Where the release's copy is the one
  denied, the machine's package comes before the profile. No profile is offered for the copy: its folder changes with each release and the
  person can write it, so a profile there would open user namespaces to whatever is put in it. Debian allows user namespaces by default since
  Debian 11 (its release notes). WSL2 is expected to work as Linux does, and was not tried by us. socat is not asked for: it only
  bridges a filtering proxy, and this wall filters nothing.

- **A mount found elsewhere.** A mount's `from` is where this machine has what the session finds at its `path`, as a Pod's `hostPath` stands
  beside a `mountPath`: bubblewrap binds the one at the other. It is judged as a path is, so a `from` that holds the home or a store refuses
  the start. A mount with a `from` inside another stands at its path in that one, whatever link this machine has there. Seatbelt judges the
  paths the machine has and can show none elsewhere, so on macOS a mount with a `from` refuses the start.
- **A read-only file inside a folder the session writes.** On Linux its mount holds only until a program outside the wall replaces the file, by
  a rename over it: the kernel then drops the mount, and the session writes the new file. A mount of a folder holds whatever is done to the
  files in it. So a caller whose file another program may replace mounts the folder the file is in, or lays a folder of its own with `from`,
  as the git place does (`packages/agent-orchestrator/place/git/layout.ts`). On macOS the path is judged by its name, whatever file is there.
- **A mount that is not there.** A read-only one is left out: there is nothing to read, and bubblewrap refuses to bind it. Two still
  refuse the start on Linux: a writable one, whose writes would land in the wall's empty home and be lost, and a read-only one inside a
  folder the session writes, which it could otherwise make. `place` refuses them before anything starts, so a session and a command alike
  end `unstartable`, the attempt's `error` naming the path.

The planted proof is `test/wall.boundary.test.ts`, run on Linux by the `test` job's runtime leg, on the bubblewrap a release
carries by `wall-carried`, on x64 and arm64, and on macOS by `wall-macos`; a step's
git behind the wall is proved by the orchestrator's `test/walled-git.boundary.test.ts`, and a check's reach by its
`test/check-wall.boundary.test.ts`, on that job's orchestrator legs and `wall-macos`. Beside them `test/walled-grants.boundary.test.ts`
lists every path a filed session may write, each with why it is safe or which part or card still owes its closing: a grant no row names fails it.

## Why Landlock makes no wall here

The kernel's Landlock restricts a process and all its children with nothing to install and no root, and Nemia does not use it. So a Linux
or WSL2 machine without bubblewrap refuses sessions unless a person allows bare. A wall that cannot keep `.git/hooks` and `.git/config`
read-only is not one, and a weaker state is easy to trust too much.

**It cannot keep a path read-only inside a folder the session writes.** A rule on a folder gives its rights to everything below it, and no
rule takes one back (the kernel's `Documentation/userspace-api/landlock.rst`). A session that commits in a git worktree needs exactly that:
it writes git's folders, and only reads the names git obeys in them (`packages/agent-orchestrator/place/git/access.ts`). Both ways to grant it
were tried in a worktree:

- With only the parts a commit writes granted (`refs`, `objects`, `logs`, and the worktree's own `index`, `HEAD` and `logs`), git cannot
  create `index.lock` in the worktree's folder of `.git`, and there is no commit.
- With the whole `.git` written, and `hooks`, `config` and `commondir` granted to read alone, the commit is made. The session also wrote a
  hook and set `core.fsmonitor`, a command git runs, in `config`: outside the wall, the person's own git would run both.

**It leaves ways to act outside the session's folders.** A session still changes the mode of a file outside, which no version restricts
(`include/uapi/linux/landlock.h` lists `chmod` among what it cannot); signals a process outside, which ABI 6 (Linux 6.12) can restrict; and
reaches a unix socket outside by its path, which ABI 9 (Linux 7.1) can restrict.

Measured 2026-12-30 on Ubuntu 24.04.5, Linux 6.8, Landlock ABI 4 and bubblewrap 0.9.0, by a script that tried each act, itself run inside a
bubblewrap wall and not on a bare host. The grants were the same for both: a folder to write, the folder `hooks` inside it to read, and the
system's folders to read. No whole Claude Code session was started under Landlock, and what later versions restrict was read in the kernel's
sources and documentation, not run.

| What the session tried | Landlock | bubblewrap |
| --- | --- | --- |
| write in its folder | allowed | allowed |
| write in the read-only folder inside it | **allowed** | refused |
| write a file outside | refused | refused |
| read a file outside | refused | refused |
| change the mode of a file outside | **allowed** | refused |
| signal a process outside | **allowed** | refused |
| connect to a unix socket a process outside serves | **allowed**, and it answered | refused |
| write in `/tmp` | refused (not granted) | allowed (its own, empty) |

**What would reopen the question** is a kernel whose Landlock can take back, below a folder, a right that folder was given, and can restrict
`chmod`. A launcher is not the obstacle: `setpriv` of util-linux 2.42 takes Landlock rules (its release notes, read and not run).

## A privileged harness

A `HarnessSpec` in the engine's `harnesses` may say `privileged: true`: its tasks are placed by the host backend, under the same slice,
while the engine's other sessions are walled (`runnersOf`). It is for a layer above's own trusted processes, which hold a sign-in no
session may be given or change the machine itself: the orchestrator marks two, a factory's programs and the machine's own jobs. Any value
but `true` is refused at `Engine.layer`. Where the engine walls nothing, it changes nothing.

**It departs from a Pod.** Kubernetes has the word on the container (`securityContext.privileged`,
kubernetes.io/docs/concepts/security/linux-kernel-security-constraints), and an admission policy says who may set it. Here there is no such
policy between a task and the engine, so on a task the word would let whatever files one ask to leave the wall. The harness map is
composed in one place, in code, so the word is there, and a task can only name a harness it is allowed.

## A mount only the backend is given

A mount with `backendOnly: true` is given to the session by the backend, at its mode, and the harness is told nothing of it: no added
directory, no rule, no refusal of a harness that holds no mounts. It is for what a session's programs need and its model does not: the
orchestrator files a step's own files directory so, and what the step's workspace needs besides itself, as the run's place answers it
(for the git place, the folder a worktree shares with its repository, and the person's git configuration, to read); and every folder of a
check, a script condition and a command node, since the command harness has no rule about a folder. On the host backend it
changes nothing. A mount may be a file, and one whose path is a link is given under the path it was filed by and the path it names, so a
configuration file linked from elsewhere is found where its program looks for it. It alone may say `from`: a harness's own tools and rules name
what the machine has at a path, and not what the session finds there. On macOS each denied folder above a grant gives its
metadata alone, so a program that resolves its paths folder by folder reaches the grant and reads nothing beside it.

## A command that writes only what it is given

`writesOnly` (`src/harness/writes-only.ts`) puts the same program, bubblewrap or Seatbelt, around one command of the host's. It is no
backend, and no session runs behind it: it holds writes and nothing else. The whole disk is read, the home included, the network is open,
and the sockets of the person's agents answer; only the paths given are written, and one given to read inside a written one stays
read-only. A command that follows a link out of them is refused by the system. It takes no pid namespace, so a SIGTERM to the group
reaches the command itself, and what it leaves running lives on. The layer above asks `wallNow` (or `wallHeld`, where it cannot wait)
which program the machine has, and starts the command as it is where there is none. The orchestrator's git is what uses it
(`packages/agent-orchestrator/place/git/README.md`, *What git runs on the host*).

## What a walled session cannot do

- **Name a long socket on macOS.** In its temp folder a Unix socket's name has about 38 characters, 16 fewer than in the user's. The way
  around: a shorter name.
- **Keep a sign-in it makes itself.** The copies it reads are the host's to write, so a `/login` or a server's sign-in made from inside is
  lost as the session ends. The way around: sign in through the engine (`mcpSignIn`, `harnessSignIn`) or in your own Claude Code, which
  every session is then handed.
- **Sign a commit.** Where the person's git configuration sets `commit.gpgsign`, the key and its agent lie in the home, out of reach, and
  `git commit` fails. The way around: the session commits with `git commit --no-gpg-sign`, or leaves its work uncommitted, which the run
  commits outside the wall when the step ends.
- **Reach a private remote.** `~/.ssh` and the folders of credential helpers are not given, on purpose: a session is handed no credential.
  So `git fetch` of a private remote fails, over ssh or https. The way around: fetch in the repository's own checkout, outside the wall,
  whose branches a worktree shares and reads at once; a public remote, or one that is a folder the session is given, is fetched inside.

## The network field, and the Pod

A task may file `network: 'open' | 'none'` (absent is open). It is the runtime's, carried on the task as `resources` is, read by the
backend, never by `decide`. **It departs from a Pod.** A Pod has no network field: its network is open by default, and isolating it is a
separate object (a `NetworkPolicy`, kubernetes.io/docs/concepts/services-networking/network-policies, which says "by default, a pod is
non-isolated for egress"). We name the word on the task because a session here has no cluster to hold a second object, and a refusal at
the start needs the word in the request. The other new words are not task fields: mounts and secrets are `config`, `resources` is a
container's, and `credentials` is read off them.

## How a remote actor platform would plug in as a backend

Not built, and the project is described, not named (the repository's rule for other projects): a platform that runs each agent as a
micro-VM actor from a template, reached through its router. Read from a shallow clone at commit `f9d30e4c`, its `api/ateapi/v1/ateapi.proto`
in whole (4399 lines) and its `README.md`; line numbers are those files'.

- **An actor is reached over HTTP, never by a process we spawn.** The control API is gRPC (`service Control`, proto:25: `CreateActor`,
  `ResumeActor`, `SuspendActor`, `DeleteActor`), and an actor has "no inbound path except through the ingress router
  (`atenet-router`)" (README:41). A session there is a server in the actor. So a remote backend's placed answer is not an argv prefix
  but an address: `Placed` gains a second shape, and the harness that runs there speaks to the actor as the A2A harness (`a2a/`)
  speaks to a remote agent. `place` answers once the actor is resumed and its `WakeupProbe` has answered 200 (proto:2019-2032); a probe
  that does not crashes the actor.
- **The workspace is cloned or a volume, never a host path.** A `Volume` is exactly one of `durable_dir`, `external` (CSI), `image` or
  `system_info` (proto:2053-2084); an image is mounted read-only (2079, 2096), and the others are writable. There is no bind of a host
  folder, so `cwd` and `config.mounts` cannot be given as paths: a repository is cloned into a `durable_dir` by the actor's first
  command, or carried by an external volume. A `readOnlyMount` word is held for an image volume only, and a read-only mount of a
  folder of ours is refused until it can be an image.
- **Resources sit on a template, and are required.** `ActorTemplate.resources` (proto:1726-1734) needs both a CPU and a memory limit,
  "booked against worker capacity", and a micro-VM boots at that size; a container's own `resources` (1926-1930) are enforced inside the
  sandbox, with 0 meaning unlimited. An actor derives from a template (`Actor.actor_template`, 652-700; it carries no resources, env or
  volumes of its own). So `memoryLimit` is held by choosing or creating a template of that size, and a task with no limit is
  refused there, or takes a default template of the backend's.
- **Secrets cannot be an environment of the session.** `EnvVar` is a literal `value` on the template's container (2000-2012, redacted
  in logs), and a template is shared by its actors, so `secretEnv` values of one task would be written into it. The backend refuses
  `secretEnv` and `credentials` until a secret has a path that is not a template, and the platform's own answer is its egress gateway,
  which "injects credentials into approved outbound requests outside the sandbox" (README:40).
- **The network is the platform's, per actor, by rules.** Actors are "default-deny" (README:41), and outbound traffic is allowed by an
  `EgressPolicy`, a singleton of the actor named "default" (proto:702-756; `CreateActorEgressPolicy`, 73) whose rules allow named hosts and ports
  and deny the rest. So `networkNone` is the walled word there (no policy, or one with no rules), and `networkOpen` is the one that must
  be spelt as rules. It can be: an HTTP rule's hostname pattern `*` "alone matches every name", on a rule that may cover all ports
  (proto:809-817, 718-727). It allows every named host and no bare address, since IP literals are invalid there (proto:822-823), so
  `networkOpen` there is open to names only, and the backend would hold it `unwalled` or refuse it for a session that dials an address.
- **Suspend and resume are its verbs.** `SuspendActor` checkpoints a running actor, and `ResumeActor` resumes it from its latest
  snapshot (proto:44, 49). A long-lived session (`restartPolicy: 'Always'`) maps to an actor that suspends when idle, which our
  holder cannot see, so the first plug-in runs jobs, not held sessions.

What would be built, and none of it is: a `Backend` whose `place` makes the template and actor, waits on the probe and answers an address
(`Placed` widened), a harness that talks to it, and the backend's own refusal words. `wallsOf` would be true there if every word it gives
is walled and the rest refused, which is the machine need the host's `false` makes visible, and the wall backend's `need` says.
