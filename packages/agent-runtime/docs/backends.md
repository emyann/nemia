# Backends: where a session runs

A **backend** is where a session's process runs, and what the runtime does at its start with each thing the session asks of that place.
The runtime alone chooses it: the engine builds one (`runnersOf`, `attachedSessions`), and a task, a step, an agent or a workflow never
names one. The code is `src/harness/backend.ts` (the seam) and `src/harness/host.ts` (the one backend that ships); the decision is
proved in `contracts/backend.contract.ts`.

## What a backend is given

At the start of every local session — the detached worker's (`startable`: Codex, a command, a Claude Code job) and the attached
holder's (`startSession`: Claude Code through the SDK) — before any run file is written, the backend is asked `place(request)`. The
request's words (`askedOf`):

| Word | Read off the request |
| --- | --- |
| `memoryLimit` | `resources.limits.memory` |
| `readOnlyMount`, `writableMount` | `config.mounts` by `readOnly`; the session's `cwd` is not a mount |
| `secretEnv` | `secretEnv`, the secrets laid in the process's environment |
| `credentials` | `mcpTokenFiles`, or a `config.harnessFolder` holding the harness's credentials |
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

The machine need is declared as `walls` alone for now; the orchestrator reads none of it. The part that holds runs on a machine that
walls its sessions adds the check and the fixes, as `HarnessDeclaration.needs` has them.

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
is walled and the rest refused, which is the machine need the host's `false` makes visible.
