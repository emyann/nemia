/**
 * The step's shape: what a step file is once read (`StepSpec`, `StepAgent`), the closed list of its keys (`NODE_KEYS`) with a line
 * of meaning each, the fields every closeout carries, and the pieces every reader of a markdown file shares: the refusal a wrong file is
 * thrown as (`WorkflowError`), its frontmatter split from its body (`splitFrontmatter`), and the names of the folders beside the steps.
 *
 * The bottom of the format: every other part of it imports this, and this imports none of them but a type.
 */
import { Invalid } from '../refusal/refusal.ts';
import type { StatusCause } from 'objects';
import type { HarnessPrompt } from '../agents/agents.ts';
import type { EnvNamed } from '../secret/index.ts';
import type { GateFiles } from '../../contracts/gate-files.contract.ts';
import type { CheckFailurePolicy } from '../../contracts/check-failure-policy.contract.ts';
import type { CausePlaced, CausesAnswered, WordAbout } from '../../contracts/file-causes.contract.ts';
import type {
  ChangeAction,
  FieldShape,
  NodeKind,
  PlaceKind,
  NODE_KEY_FORM,
  NODE_KEYS as SERVED_NODE_KEYS,
  NODE_KIND_KEYS as SERVED_NODE_KIND_KEYS,
  NODE_KINDS as SERVED_NODE_KINDS,
  TriggerRule,
} from 'objects';

/**
 * One of a step's named checks, as the loader resolved it: its name (`[a-z][a-z0-9-]*`), the checks it waits on, each by name, none
 * where it waits on nothing, and what it is: a shell line it runs (`run`), or a condition it waits on (`condition`, a name some program
 * or person writes through the api: a readiness gate, whose writer is never the step's own session). A condition runs nothing. A
 * command may name the memory it asks of the machine (`memoryRequest`, a Kubernetes quantity), in place of its step's `checkMemory:`,
 * and the variables its line is given (`env`), its own and never its step's.
 */
export type CheckSpec = {
  readonly name: string;
  readonly after: readonly string[];
} & (
  | { readonly run: string; readonly memoryRequest?: string; readonly env?: EnvNamed; readonly condition?: undefined }
  | { readonly condition: string; readonly run?: undefined; readonly memoryRequest?: undefined; readonly env?: undefined }
);

/**
 * What a check is as a person reads it: its shell line, or `condition: <name>` for one that waits on a condition.
 * @param check The check.
 */
export const checkLine = (check: CheckSpec) => (check.condition === undefined ? check.run : `condition: ${check.condition}`);

/** The name `check: <line>` is read under: the step's one check, whose task keeps the id it always had (`checkTaskId`). */
export const SHORTHAND_CHECK = 'check';

/**
 * The condition one of whose routes starts a node (load holds there is one at most); undefined on a node no condition starts.
 * @param step The node read.
 * @param steps The workflow's steps, among which the condition is.
 */
export const conditionOf = <S extends Pick<StepSpec, 'routes'>>(step: Pick<StepSpec, 'name'>, steps: readonly S[]) =>
  steps.find((s) => s.routes !== undefined && Object.values(s.routes).some((nodes) => nodes.includes(step.name)));

/**
 * The name of a produced thing a reference reads: a `forEach:` or a table's `from:` is `<thing>.<field>`, and the thing is what
 * comes before the first dot.
 * @param ref The reference, `<thing>` or `<thing>.<field>`.
 */
export const thingOf = (ref: string) => ref.split('.', 1)[0] ?? ref;

/**
 * The node that produces a thing: its single producer, load holding there is one at most; undefined where none does.
 * @param steps The workflow's steps.
 * @param thing The name of the thing.
 */
export const producerOf = <S extends Pick<StepSpec, 'produces'>>(steps: readonly S[], thing: string) =>
  steps.find((s) => s.produces === thing);

/**
 * The routes of a condition that start a node: the answers on which it runs.
 * @param condition The condition, with its routes.
 * @param node The node's name.
 */
export const routesTo = (condition: Pick<StepSpec, 'routes'>, node: string) =>
  Object.entries(condition.routes ?? {})
    .filter(([, nodes]) => nodes.includes(node))
    .map(([route]) => route);

export type StepSpec = {
  /** The step's name — the file's, minus `.md`. What `after` refers to. */
  name: string;
  /** What the node is, as its file says it (`kind:`): never worked out from the keys it holds. */
  kind: NodeKind;
  /** What must have SUCCEEDED before this may run. `[]` means it starts at once. */
  after: string[];
  /** When it is filed, where it waits on several: once all are over and one is done (`TRIGGER_RULES`). Unset, once all are done. */
  triggerRule?: TriggerRule;
  /**
   * Continue that step's session instead of starting cold — the author coming back to answer,
   * with their own memory of why they did it that way.
   *
   * A structural key: like `after` it is a relationship between steps, not
   * control flow: there is still nothing here that branches, loops or evaluates a condition.
   * Implies `after`, since you cannot continue a session that has not run.
   */
  resume?: string;
  /**
   * `place: folder`: the step works in a folder the run makes for it, and the run needs no git repository — a kind of workspace that is not
   * the git kind (`place` on the run record). `place: git`: on branches of a repository. A step file says one (`placeRequired`); only a
   * step frozen on a run record before the key has none, and reads as `git` (`stepPlace`). A team is of one kind: every step says
   * `place: folder`, or none does (`validate`). A step that continues another's session (`resume:`) works in that step's folder, as it
   * would in its worktree; any other step gets a folder of its own, empty, and what the steps before it made reaches it as their output and
   * their files. `workspace: folder` is its former spelling (`placeSpelled`).
   */
  place?: PlaceKind;
  /**
   * `writable: [web]`: the folders of the run's factory this step may write, each by its directory's name. A run in a factory mounts its
   * other repositories read-only for every local step; this step alone is given the ones it names writable, and one that is the run's
   * own repository is its workspace already, and mounts nothing. It widens where the step's writes reach, never what it may do: refused
   * at load over a fence that writes nothing (`refuseUnwritable`) and on a remote agent, and at `nemia start` when a name is no folder
   * of the factory, or two share it (`writableRefusal`), and on a harness that cannot hold a writable mount.
   */
  writable?: string[];
  /**
   * `reads: inbox, costs`: what of the store this step reads and never writes, each by its name from a closed list (`STORE_READS`).
   * `inbox`, the cards waiting to be started, is filed as a read-only mount of the folder on this machine (`readsMounts`), so Read, Grep
   * and Glob reach it in any mode and every write is refused, and the brief names its path (`mountsLine`). `costs`, what the newest
   * finished runs of its workflow in its factory cost (`costsRead`), is said in the brief of each new session, and mounts nothing. A
   * name, never a path: the workflow reads the same on every machine, and no step reads another run's folders. Refused at load for a
   * name off the list, one given twice, and on a remote agent, and at `nemia start` on a harness that cannot hold the mount.
   */
  reads?: string[];
  /**
   * `slot: none`: a run of this workflow takes no run slot (`WF_MAX_RUNS`).
   *
   * The cap on runs in flight is a cap on the work in flight — N runs' steps at once, and a run with nothing filed waits for one of
   * them to finish. A session that WATCHES those runs is not one of them: it files nothing of anybody's work, and holding it behind
   * the cap would hold the thing that answers the runs the cap is holding. So a workflow of one step may say its run is not counted:
   * it is never in flight for the cap, and never waits for a slot. It takes a session slot like every session (`WF_MAX_CONCURRENT`),
   * and costs what it costs.
   *
   * Refused on a step of a workflow that has another (`validate`): a run outside the cap is one session, and the line on one step of a
   * workflow of work would put every step of it outside the cap.
   */
  slot?: 'none';
  /** Everything below the frontmatter: what the agent is told. */
  body: string;
  /**
   * The skills the step adds to its agent's (`skills:`), as its own line names them: never the agent's, which the session is given first
   * (`StepAgent.skills`). Only on a step with an agent.
   */
  skills?: string[];
  /**
   * The MCP servers the step adds to its agent's (`mcp:`), by the names its factory holds them under, as its own line names
   * them: never the agent's, which the session loads first (`StepAgent.mcp`). Only on a step with an agent.
   */
  mcp?: string[];
  harness?: string;
  model?: string;
  /** How hard the harness should think, in its own words, which the runtime judges for the harness the step runs on at `nemia start`. */
  effort?: string;
  /**
   * The context window the step's sessions are given, in tokens — written `context: 200k` or `context: 150000`, read once into the
   * number. Past about it Claude Code compacts the conversation and carries on (`--autocompact`, the engine's `contextTokens`); absent,
   * a session runs on the model's whole window. The runtime refuses at `nemia start` a window outside the range the harness takes, and one
   * on a harness with no such knob: codex. A step that continues another's session (`resume:`) keeps that session's window
   * (`sessionContext`).
   */
  context?: number;
  /**
   * `codeMode: true`: the harness's experimental Code Mode, filed as its own key of that name. The session is given a `REPL` tool, with
   * which the agent writes one JavaScript program that makes many tool calls, each passing the fence a direct call passes. A harness
   * property, so a step may always set it. Refused at `nemia start` on a harness with no Code Mode, and a session that cannot start with it
   * is ended rather than run without it. Experimental: it may change or go in any release of the harness; take the line out to turn it off.
   */
  codeMode?: boolean;
  /**
   * `tracing: false`: the session exports its metrics and events but no spans, so it keeps its cost and token figures and drops the
   * harness's tracing beta, filed as its own key of that name. `tracing: true` is what a step without the line is, where the engine names
   * a collector. A harness property, so a step may always set it. Refused at `nemia start` on a harness with no tracing to turn off.
   */
  tracing?: boolean;
  /**
   * The variables of the harness's environment and the flags of its own that the step passes through (`<harness>: { env, options }`),
   * its agent's, then its own over them one name at a time. No word of them is Nemia's: the runtime refuses what it owns
   * (`passRefusal`), and the rest reaches the session as written.
   */
  passed?: HarnessPassed;
  /**
   * Claude Code's permission mode, `--permission-mode`, which the runtime judges for the harness the step runs on at `nemia start`. On
   * codex, whose fence is its sandbox, the line is the former name of `sandbox:`.
   */
  permissionMode?: string;
  /**
   * Codex's sandbox, `codex exec -s`, which the runtime judges at `nemia start` — `read-only`, `workspace-write`,
   * `danger-full-access`. Absent: Codex's `workspace-write`. Refused on claude, whose fence is its permission mode.
   *
   * On codex the key's former name is still read in a folder or an agent: a sandbox's word is read as `sandbox:`
   * (`codexSandboxNamed`, with `bypassPermissions` as `danger-full-access`), and `nemia start` names the line to rename (`codexModeLine`).
   * The engine's task calls it the permission mode: the tick hands it over under that name (`modeOf`), so a run record that holds a codex
   * step's sandbox under it is filed with it all the same.
   */
  sandbox?: string;
  /**
   * The only tools the session may have, in the harness's names — `tools: Read, Grep, Glob, Bash`. Absent: the
   * harness's own set. Claude Code is given exactly the list (`--tools`), which names its built-in tools; the
   * servers its agent and its own `mcp:` line name (`StepAgent.mcp`) are not on it. Refused on codex,
   * which has no tool list: its fence is the sandbox `sandbox:` names.
   */
  tools?: string[];
  /**
   * What the session may not have, in Claude Code's permission rules — `disallowedTools: Bash(npm run build), SendMessage`.
   * Absent: nothing denied beyond the checkout's settings. Claude Code is given the list as `--disallowedTools`, and a
   * deny beats an allow, so a step is kept from a command `.claude/settings.json` allows for another step's sake by
   * machinery, not by its brief. Refused on codex, which has no tool list: its fence is the sandbox `sandbox:` names.
   */
  disallowedTools?: string[];
  /**
   * What the session may do without being asked, in Claude Code's permission rules — `allowedTools: Edit(**)`.
   * Absent: only what `permissionMode` allows by itself. Claude Code is given the list as `--allowedTools`, and a
   * deny beats it, so `disallowedTools:` still holds.
   *
   * The key a fenced step in a fresh folder needs. `dontAsk` never asks a person who is not there — it denies, and the
   * session reads the refusal and carries on — but it never allows a write either, in the session's own directory or
   * anywhere (Claude Code 2.1.278). `allowedTools: Edit(**)` gives back the writes inside the directory the
   * session was started in and no others: the glob is resolved against its `cwd`, a write outside it is still denied
   * with no prompt, and unscoped (`Edit`) it would write anywhere on the machine.
   *
   * `Edit(…)` is the rule for every file-editing tool, Write and NotebookEdit with it: Claude Code matches a file
   * permission check against `Edit` rules alone, warns on stderr that a `Write(…)` rule is not matched, and denies
   * the write, saying so nowhere the run can read. So a path rule on a file-editing tool that is not `Edit` is refused
   * (`fileRuleRefusal`). Refused on codex too, which has no tool list: its fence is the sandbox.
   */
  allowedTools?: string[];
  /**
   * `denials: fail`: a try whose session the harness denied a call is not passed on. It signs off as ever, and the step reads `denied` —
   * nothing after it is filed, no check is run on work done without the tool, and it waits on a person — rather than going on with the
   * `denied: …` note beside its word. `retries:` never spends a try on it: `allowedTools:` is frozen on the run at `nemia start`, so a try
   * the run filed on its own would be denied the same call again. A person tries it again with `nemia retry` (a new session, told what it
   * was denied, to do without it), or adds the rule the offer names to the folder's `allowedTools:` and starts a new run. Absent: denials
   * are recorded and said, and decide nothing. Every denial counts, one the checkout's settings or the step's own `disallowedTools:` make
   * on purpose included. Refused where no denial is ever read, rather than accepted and never met: on codex, which records none.
   */
  denials?: 'fail';
  /**
   * `remote: true`: every session of the step is bridged to claude.ai — Claude Code's Remote Control, filed as
   * `config.claude.remoteControl` — and listed in the web's agents view, where anyone signed in to the account can drive it from a browser
   * or a phone: type into it, answer its prompts, stop it. A deliberate setting, never a default, for that reason. `remote: false` is what
   * a step without the line is. Refused at `nemia start` on a harness the engine has no such flag for (`configRefused`): a `claude` step
   * runs as a job on the Agent SDK, which the runtime bridges as it starts.
   */
  remote?: boolean;
  deadlineSeconds?: number;
  /**
   * `memory: 4Gi`: the most memory the step's sessions may use, a container's `resources.limits.memory` — a Kubernetes quantity the
   * runtime reads (`8Gi`, `512Mi`, `4G`, `1073741824`), refused at load where it reads none. Filed as each session's
   * `resources.limits.memory`: its harness and every child it starts run in a cgroup of their own under it, and a process that passes it
   * is killed there alone. It is the session's limit, not what admission counts, where the step names a `memoryRequest:`. Its check takes
   * the engine's default limit (`WF_MEMORY_LIMIT`), never this, and asks `checkMemory:`. Absent: the engine's default, else no limit.
   * Refused on a remote agent, whose process is not ours.
   */
  memory?: string;
  /**
   * `memoryRequest: 1Gi`: the memory the step's sessions ask of the machine, a container's `resources.requests.memory` — a Kubernetes
   * quantity the runtime reads, refused at load where it reads none, and refused above the step's own `memory:`. Filed beside the
   * session's limit: the runtime admits the session by it and gives a request alone the engine's default limit beside it. Absent: the
   * engine's default request (`WF_MEMORY_REQUEST`), else the limit. Refused on a remote agent, whose process is not ours.
   */
  memoryRequest?: string;
  /**
   * The variables the step's session, or a command node's line, is given, by name: each a plain text, or a key of a Secret of the run's
   * factory (`{ valueFrom: { secretKeyRef } }`), named here and in the frozen step, its value asked at each spawn alone. The step's own:
   * no agent gives one, and none is given its checks (`CheckSpec.env`). Refused on a remote agent, whose environment is not ours.
   */
  env?: EnvNamed;
  /**
   * The most the step's tries may cost together, in dollars — `budget: 5`, `budget: 2.50`. Absent: no cap. The run reads what each
   * ended try cost off the engine, and once they have together cost it or more, files nothing more for the step on its own — no `retries:`
   * try, no round of a loop it is in — until a person raises it (`nemia retry --budget`, `nemia retry --round --budget`). On `claude`,
   * whose sessions are jobs on the Agent SDK, what is left of it is handed to the engine as `config.budgetUsd` too — a harness argument the
   * runtime judges nothing of — and the harness ends a session once the tries together reach it (`budgetUsdFor`). Refused on codex, which
   * has none.
   */
  budget?: number;
  /**
   * A shell command the run executes in the step's workspace after the step hands off; exit 0 is
   * what makes the step verified. It measures, it does not route. The command is read from the
   * workflow the run froze, never from a checkout the step can edit.
   */
  check?: string;
  /**
   * `checks:`, the step's named checks, resolved by the loader (`checksOf`, `src/workflow/step-file.ts`): each a name, its shell line and
   * the checks it waits on, a check written with no `after:` waiting on the one above it and a check turned off (`enabled: false`) taken
   * out, its waits handed to those that waited on it. Read with `check:` through `stepChecks`, which gives `check: <line>` as one check
   * named `check`. Read from the workflow the run froze, as `check:` is.
   */
  checks?: readonly CheckSpec[];
  /**
   * `run:`, a command node's shell line: the node runs it as a workload of its own on the command harness, with no agent session, and
   * signs off by its exit code and the answer its script writes (`src/command-node/command-node.ts`).
   */
  run?: string;
  /**
   * `checkMemory: 256Mi`: the memory the step's `check:` asks of the machine, a container's `resources.requests.memory` — a Kubernetes
   * quantity the runtime reads, refused at load where it reads none, and refused without a `check:`. Filed as the check's request alone:
   * the runtime admits the check by it and gives it the engine's default limit beside it, as a LimitRange's default limit lands on a
   * container that names a request alone. Of several checks, each asks its own `memoryRequest:` where it names one, else this. Absent:
   * the daemon's default for a check (`WF_CHECK_MEMORY_REQUEST`, 256Mi unset), never what a session asks.
   */
  checkMemory?: string;
  /** How many times the run re-files the step after its check refuses it. Absent means none. */
  retries?: number;
  /**
   * Which exit codes of its `check:` mean a refusal only a person answers (`checkFailureAction`, src/check/check-policy.ts): Kubernetes'
   * Job podFailurePolicy, narrowed — `{ rules: [ { action: FailStep | Count, onExitCodes: { operator: In | NotIn, values: [...] } } ] }`,
   * read in order, the first rule that holds of the exit code deciding, `Count` where none holds. `FailStep` files no `retries:` try:
   * the step waits on a person, `failed (check)`, offered `nemia retry --recheck`. FailJob is `FailStep` here, the step being the Job;
   * no `Ignore`, FailIndex, containerName or onPodConditions. Absent: every refusal is counted. Only on a step with a `check:`.
   */
  checkFailurePolicy?: CheckFailurePolicy;
  /**
   * `gate: true`: the step's closeout waits for a person before anything after it is filed. Verified first, where it has a `check:`, then
   * held — `awaiting approval` — until `nemia approve` is on disk for the try it is on. Not control flow: the run files nothing on a
   * condition, it waits for a person's word, as it does at the run boundary. Absent: no gate, as `nemia start --gate <step>` can still set
   * one for a run. `gate: { role: <name> }` is the same gate, its role in `gateRole`, answered only by who holds it: a caller a
   * binding lets `create` `gates/answer` of that name (`gateAnswerOf`, src/role/gate-role.ts), read at the answer and never frozen. The
   * name alone is frozen.
   */
  gate?: true;
  /**
   * The role whose holders alone answer the step's gate, off `gate: { role: <name> }`: beside `gate`, which is then `true`,
   * and never without it. Absent: a gate whoever may approve a run's step answers, or no gate.
   */
  gateRole?: string;
  /**
   * The files the step's gate asks a yes for, each, off `gate: { files: { paths, changes } }`: beside `gate`, which is then `true`, with or
   * without `gateRole`. The gate then holds the run only while a file its branch changed is not accepted at its present content.
   */
  gateFiles?: GateFiles;
  /**
   * The handoffs this node reads, each by the name of the thing and never the node that made it, handed in its brief under
   * `## From <producer>`, as data. Only what the producer's `output:` declares travels — never its summary, needs or artifacts. The
   * node waits on each producer (`derivedAfter`, `src/workflow/flow.ts`), so `after:` is written only where nothing is handed on.
   */
  consumes?: string[];
  /**
   * The one handoff this node produces: a name, typed by its `output:`, which other nodes consume by that name. A thing has exactly one
   * producer in a workflow.
   */
  produces?: string;
  /**
   * What this step's closeout says beyond the four fields every closeout has, for a step that reads it.
   *
   * A JSON Schema file beside the step, read by `nemia start` and frozen on the run with the rest of the
   * step — a schema is part of what the step is judged by, so it lives inside the fence a `check:`
   * does. Its properties are merged into the closeout schema the step is filed with; a closeout that
   * lacks one of them is `unsigned`.
   */
  output?: StepOutput;
  /** The file the step's own `view:` line names, where it writes one; the view itself, its agent's or its own, is `output.view`. */
  view?: string;
  /** The file the step's own `gateView:` line names, as `view`; the view itself is `output.gateView`. */
  gateView?: string;
  /**
   * What `nemia stats` counts of this step's closeouts, per step and day: each a field its `output:` declares — an array counts its items,
   * an integer or a number is its value — or `field.flag`, the items of an array `field` whose boolean `flag` is true. Each is checked
   * against the `output:` schema when the step is read (`tallyOf`), and a run is counted by the tally it froze.
   */
  tally?: string[];
  /**
   * The step to run again when this one's closeout says `again: true`: one this step waits on through `after`.
   *
   * A round files that step again — its last session continued, handed this step's declared output as data —
   * then every step between them, then this one, a new session. `again: false` lets what waits on this step
   * start. A step with `loop:` declares `again` in its `output:`. Like `after` it is a relationship: the
   * judgement is the agent's, and the run only files the round and counts it.
   */
  loop?: string;
  /** How many rounds a `loop:` may run, the first included — then a person decides. Set to `DEFAULT_ROUNDS` when a loop does not say. */
  rounds?: number;
  /**
   * `routes: { build: to-build, quick: [to-quick, notify], end: end }`: this node is a condition, and each of its routes, a
   * closed list, maps to the nodes it starts, none where the run ends on it (`end`). A condition has no session of its own where
   * its eval is a table or a script; only a judge (`route: judge`) runs an agent. Load closes the map (`routeRefusal`,
   * `src/route/route-load.ts`).
   */
  routes?: Record<string, string[]>;
  /** How a condition answers (`RouteEval`): a closed table over a producer's fact field, a script, or a read-only judge. */
  route?: RouteEval;
  /**
   * `workflow: build`: this node is a route to a workflow, and starts a run of it handed this run as context, then reads `sent`. On a card
   * node with a `forEach:` it is the workflow a card it files is for, where the item names none; nothing is started.
   */
  workflow?: string;
  /**
   * `brief: card`: what a `workflow:` node briefs the run it starts with (`NODE_BRIEFS`): `title`, the title its condition's producer
   * gave (the default); `card`, the run's own card as it was given, its body, labels and files.
   */
  brief?: NodeBrief;
  /**
   * `forEach: spec.parts`: a `workflow:` node that starts one run of its workflow for each part of the list a node signed off with, as
   * `<handoff>.<field>`, the field declared with the parts shape; the node consumes the handoff. Each run is briefed by its part
   * and waits on the runs of the parts it needs.
   * On a card node it names the list of changes the node carries out, a field declared with the changes shape (`cleanup.changes`): each
   * item by its own `action` (`create` files a card, `patch` writes it, `delete` removes it), those a person declined at the gate before
   * it left, said. A card node with no `forEach:` sends the run's own card back to the inbox: it edits the card's labels as `relabel:`
   * lists and releases the card's claim, so the card reads not started; a run started with no card cannot reach it. It runs no agent,
   * check, gate or workspace.
   */
  forEach?: string;
  /**
   * What a run frozen under the retired `card: create | patch | delete` asked of every item of its list (`cardAsNamed`, former.ts): the
   * action an item with no `action` of its own takes. Never written by a step file; only a frozen run holds it.
   */
  formerAction?: ChangeAction;
  /**
   * `relabel: [stage=backlog, ready-]`: the label edits a card node with no `forEach:` makes, kubectl's (`key=value` sets, `key-`
   * removes), each checked at load: on the run's own card they send it back with, so no trigger queues it again.
   */
  relabel?: string[];
  /**
   * `waitsFor: [ready]`: this step is a wait node. It runs no session and no command, and passes once each condition it names is written
   * True for the try it is on, by a program of the factory or by a person (`nemia condition`): the way a Pod waits on the conditions of
   * its `readinessGates`. The loader lays each name as a condition check in `checks`, which every reader of a step's checks then reads.
   */
  waitsFor?: string[];
  /**
   * The agent attached to the step (`agent:`), and what the step said itself: the keys its own file set — never `agent` — and its own note.
   * The step's keys and body above are already resolved: the agent's role keys where the step sets none, and its instructions, then a
   * person's custom instructions for it, before the note. What the rest of the run reads is those; this says where each came from, which is
   * what the step's file is written back from (`renderStep`). Absent on a step that names no agent.
   */
  agent?: StepAgent;
};

/** A flag passed through to a harness as it is: text, `true` for the flag alone, or a list of text, once each. */
export type PassedOption = string | true | string[];

/** What a harness's block passes through (`<harness>: { env, options }`): variables of its environment, and flags of its own. */
export type HarnessPassed = { env?: Record<string, string>; options?: Record<string, PassedOption> };

/**
 * Where an agent-attached step's keys and words came from: the agent's name, the keys the step set itself, and its own note — and, for each
 * key the step did not set, the value it read as, as its line would write it (`given`): the agent's, or what the parser makes of the step's
 * other keys (`after:` from `resume:`, `rounds:` from `loop:`). A key whose value differs from its given one was changed on the step, and
 * is the step's own from then on (`renderStep`).
 */
export type StepAgent = {
  name: string;
  /** What the step's own file passes through, apart from its agent's (`StepSpec.passed`): what `renderStep` writes back. */
  ownPassed?: HarnessPassed;
  keys: NodeKey[];
  body: string;
  given: Partial<Record<Exclude<NodeKey, 'kind'>, string>>;
  /**
   * The agent's own instructions, the session's skills and what becomes of Claude Code's own prompt (`harnessPrompt:`), as the step was
   * resolved: what `nemia start` renders for a Claude Code step, which is then told its instructions in Claude Code's prompt and its note
   * alone in its brief (`rendersAgent`, `briefBody`). The skills are the agent's, then those the step adds (`StepSpec.skills`), each once.
   * Absent on a record without them, whose step is told both in its brief.
   */
  instructions?: string;
  /**
   * The person's custom instructions for the agent (`custom-instructions/<agent>.md` in their store), as the step was resolved and frozen
   * at `nemia start`: told after the agent's instructions and before the step's own note, so a later edit reaches no run already started.
   */
  customInstructions?: string;
  /**
   * The rules of the factory the run was started in (`nemia factory words --rules`), as `nemia start` read them and froze them with the
   * step: told
   * after the custom instructions and before the step's own note, so a later edit reaches no run already started. Absent in a factory
   * that keeps none, and on a step on a remote agent, which is not told them. Written by `parseWorkflow` alone.
   */
  factoryRules?: string;
  skills?: string[];
  /**
   * The skills the step's own `skills:` line gives that its agent does not, in the line's order, frozen at `nemia start` so the run tells
   * the agent's skills from the step's: on every step with its own line, empty when each it names is the agent's already, and absent on a
   * step without one. Read by no session, which is given `skills`.
   */
  addedSkills?: string[];
  /**
   * Its agent's `disallowedTools:` rules, frozen with a step whose own file writes a `disallowedTools:` line, which adds to them: the
   * step's `disallowedTools` is its own rules, then each of these its own do not cover (`deniesWith`), and `renderStep` writes back the
   * step's own alone (`ownDenies`). Absent on a step with no line of its own, which is given its agent's whole, on one whose agent denies
   * nothing, and on a record frozen before the key, whose list is the step's own line whole.
   */
  agentDenies?: string[];
  harnessPrompt?: HarnessPrompt;
  /**
   * The MCP servers the step's sessions load, by the names its factory holds them under, its agent's `mcp:` line first, then those
   * the step's own line adds (`StepSpec.mcp`), each once: frozen at `nemia start` on every step with an agent, empty where neither names
   * any, whose sessions load none. Absent on a record
   * frozen before the key, whose sessions load none.
   */
  mcp?: string[];
};

/** The rounds a `loop:` runs when its step does not say. */
export const DEFAULT_ROUNDS = 3;

/**
 * The field the run adds to a loop's target's closeout, and owes from its second round: its answer to each finding
 * it was handed, which the next round's looping step is given as data. The run's, like the four every closeout
 * has, so a target's `output:` may not declare it. The schema itself is `REPLIES_SCHEMA` in closeout.ts.
 */
export const LOOP_REPLIES = 'replies';

/**
 * The field the run adds to a judge's closeout (`route: judge`): the route it took, one of its condition's `routes:`. The run's, so a
 * judge's `output:` may not declare it (`judgeRefusal`, route/judge.ts); its schema is `judgeRouteSchema` in closeout.ts.
 */
export const JUDGE_ROUTE = 'route';

export type { ChangeAction };

/** What a `workflow:` node briefs the run it starts with (`brief:`): the producer's title, or the run's own card. */
export const NODE_BRIEFS = ['title', 'card'] as const;
/** One of `NODE_BRIEFS`. */
export type NodeBrief = (typeof NODE_BRIEFS)[number];

/**
 * A step's declared output: the file as the step names it (its agent's where the step names none), the schema at `nemia start` — its
 * agent's fields and its own, merged (`mergedOutput`) — and the one owner of each field, where the step hires an agent.
 */
/**
 * A condition's eval (`route:`): `{ from: <producer>.<field>, table: { <value>: <route> } }`, a table the pass looks the producer's signed
 * closeout up in; `{ script: <path> }`, a command the run files whose answer file the runtime keeps at exit; or `judge`, a read-only agent
 * whose closeout says the route.
 */
export type RouteEval =
  | { readonly kind: 'table'; readonly from: string; readonly table: Readonly<Record<string, string>> }
  | { readonly kind: 'script'; readonly script: string }
  | { readonly kind: 'judge' };

/**
 * A step's declared output: the schema file its `output:` line names, the schema as the loader expanded it, who declares each field
 * where an agent's output is merged with the step's (`owners`), and the shape (objects' `FIELD_SHAPES`) of each field its `x-shape`
 * marked (`shapes`; absent where it marked none, and on a run frozen before shapes were kept).
 */
export type StepOutput = {
  file: string;
  schema: OutputSchema;
  owners?: Record<string, OutputOwner>;
  shapes?: Record<string, FieldShape>;
  view?: StepView;
  gateView?: StepView;
};

/**
 * A view of a step's closeout, as its author wrote it: how it reads whole (`view:`), or what its gate shows of it (`gateView:`). The JSON
 * file the line names, relative to the folder of whoever wrote it (the step or its agent), and the json-render spec read from it, frozen
 * with the step. The step's own replaces its agent's of the same key whole.
 */
export type StepView = {
  file: string;
  spec: { root: string; elements: Record<string, unknown> };
};

/**
 * `shapes` as a step's output keeps them (`StepOutput.shapes`): none where no field was marked.
 * @param shapes Each marked field's shape, by the field's name.
 */
export const shapesKept = (shapes: Record<string, FieldShape>) => (Object.keys(shapes).length ? { shapes } : {});

/** Who declares a field of a merged output: the agent or the step, by its name and the schema file its `output:` line names. */
export type OutputOwner = { by: 'agent' | 'step'; name: string; file: string };

/** An output schema, checked strict: an object whose every property is required and nothing else allowed. */
export type OutputSchema = {
  type: 'object';
  properties: Record<string, Record<string, unknown>>;
  required: string[];
  additionalProperties: false;
  [key: string]: unknown;
};

/**
 * Every key a step may set, in the order a person reads them. Anything else is refused by name. Typed by objects' `NODE_KEYS`, the one
 * list, whose copy this is: the entries a pure reader loads (`agent-orchestrator/workflow`, `/run`) must not load `objects`, which loads
 * effect (`test/refusal.test.ts`), so the list is written here again, and its type refuses any key, order or length that differs.
 */
export const NODE_KEYS: typeof SERVED_NODE_KEYS = [
  'kind',
  'after',
  'triggerRule',
  'resume',
  'consumes',
  'place',
  'writable',
  'reads',
  'slot',
  'agent',
  'skills',
  'mcp',
  'harness',
  'model',
  'effort',
  'context',
  'codeMode',
  'tracing',
  'permissionMode',
  'sandbox',
  'tools',
  'disallowedTools',
  'allowedTools',
  'denials',
  'remote',
  'deadlineSeconds',
  'memory',
  'memoryRequest',
  'budget',
  'env',
  'check',
  'checks',
  'run',
  'checkMemory',
  'retries',
  'checkFailurePolicy',
  'gate',
  'produces',
  'output',
  'view',
  'gateView',
  'tally',
  'loop',
  'rounds',
  'routes',
  'route',
  'workflow',
  'brief',
  'forEach',
  'relabel',
  'waitsFor',
];
export type NodeKey = (typeof NODE_KEYS)[number];

/** What a node may be (`kind:`): objects' `NODE_KINDS`, written again here, typed by it. */
export const NODE_KINDS: typeof SERVED_NODE_KINDS = ['step', 'condition', 'workflow', 'card', 'command', 'wait', 'join'];

/** The keys a node that runs a session takes together: whose agent it acts as, and the harness, fence and caps the session runs on. */
const SESSION_KEYS = [
  'agent',
  'skills',
  'mcp',
  'harness',
  'model',
  'effort',
  'context',
  'codeMode',
  'tracing',
  'permissionMode',
  'sandbox',
  'tools',
  'disallowedTools',
  'allowedTools',
  'denials',
  'remote',
  'deadlineSeconds',
  'memory',
  'memoryRequest',
  'budget',
] as const;

/**
 * The keys each kind of node takes besides `kind`, objects' `NODE_KIND_KEYS` written again here, typed by it: `nodeKeysRefusal` judges a
 * file's keys against it before any value is read.
 */
export const NODE_KIND_KEYS: typeof SERVED_NODE_KIND_KEYS = {
  step: [
    'after',
    'triggerRule',
    'resume',
    'consumes',
    'place',
    'writable',
    'reads',
    'slot',
    ...SESSION_KEYS,
    'env',
    'check',
    'checks',
    'checkMemory',
    'retries',
    'checkFailurePolicy',
    'gate',
    'produces',
    'output',
    'view',
    'gateView',
    'tally',
    'loop',
    'rounds',
  ],
  condition: ['after', 'consumes', 'place', 'gate', 'routes', 'route', ...SESSION_KEYS, 'produces', 'output', 'view', 'gateView', 'tally'],
  workflow: ['after', 'consumes', 'place', 'workflow', 'brief', 'forEach'],
  card: ['after', 'place', 'workflow', 'relabel', 'forEach'],
  command: [
    'after',
    'consumes',
    'place',
    'agent',
    'run',
    'produces',
    'output',
    'view',
    'gateView',
    'retries',
    'checkFailurePolicy',
    'deadlineSeconds',
    'memory',
    'memoryRequest',
    'env',
    'gate',
  ],
  wait: ['after', 'place', 'waitsFor'],
  join: ['after'],
};

/**
 * The keys whose value is a list, written as a comma string (`tools: Read, Grep`) or a YAML list (`tools: [Read, Grep]`), each read as
 * the comma string (`flatValue`, `frontmatter.ts`): a step's and an agent's lists, and the cards' `from:`. A list on any other key is
 * refused, and a flow collection there in a former-form block reads the former way. A key's reader judges the items.
 */
export const LIST_KEYS: readonly string[] = [
  'after',
  'consumes',
  'writable',
  'reads',
  'skills',
  'mcp',
  'tools',
  'disallowedTools',
  'allowedTools',
  'tally',
  'relabel',
  'waitsFor',
  'from',
  'overridable',
  'disallow',
  'allow',
];

/** The keys whose form is a count in objects' `NODE_KEY_FORM`, the keys `COUNTS` is typed by. */
type CountKey = { [K in NodeKey]: (typeof NODE_KEY_FORM)[K] extends 'count' ? K : never }[NodeKey];

/**
 * The keys that are counts: what each counts, the least that means anything, and an example. Its keys are exactly the `count`s of
 * objects' `NODE_KEY_FORM`: one left out, or one more, does not typecheck.
 */
export const COUNTS = {
  deadlineSeconds: { least: 1, counts: 'the seconds the engine lets the step run before stopping it', example: 900 },
  retries: {
    least: 0,
    counts: 'how many times the run re-files the step after its check refuses it, or runs its check again where the machine killed it',
    example: 1,
  },
  rounds: { least: 1, counts: 'how many rounds `loop:` may run, the first included', example: 3 },
} as const satisfies { readonly [K in CountKey]: { least: number; counts: string; example: number } };

/**
 * What each key means, in one line, in `NODE_KEYS`' order: what the board shows beside a step's value, in the README's sense of the key.
 * A count's line is `COUNTS`' own, the words its refusal uses. A key without a line does not typecheck, and
 * `test/workflow.test.ts` holds the order and the one line.
 */
export const NODE_KEY_MEANINGS: Readonly<Record<NodeKey, string>> = {
  kind: 'what the node is: `step` runs a session, `condition` routes, `workflow` starts a run, `card` acts on cards, `command` runs a script, `wait` waits on conditions',
  after:
    'the steps that must finish first, verified, or unverified where one has no check — the step `resume:` names included; none, and it starts at once',
  triggerRule:
    '`all_done_min_one_success`: a step that waits on several is filed once every one of them is over and one at least is done, told which were omitted and why; unset, once all of them are done',
  resume: 'the step whose session this one continues instead of starting cold, which implies waiting on it',
  consumes:
    'the handoffs this node reads, each by the name of the thing and never the node that made it: handed in its brief, as data, and the node waits on each producer',
  place:
    '`folder`: the step works in a folder the run makes, and the run needs no git repository — said by every step of the team, or by none. `git`: on branches of a repository. Every step says one; none is the default',
  writable:
    "the folders of the run's factory this step may write, each by its directory's name — every other step of the run only reads them; one that is the run's own repository is the step's workspace already — over a fence that writes",
  reads:
    'what of the store this step reads and never writes, each by name — `inbox`, the cards waiting to be started, mounted read-only and named on its brief; `costs`, what recent finished runs of its workflow cost, said in its brief',
  slot: "`none`: the run takes no run slot (`WF_MAX_RUNS`) — a session that watches the other runs rather than doing a run's work, on a workflow of one step",
  agent:
    "what is attached to this node to do its work: an agent in agents/, whose role keys are this step's defaults and whose instructions come before this step's own note; the step's own keys win",
  skills:
    "skills the step adds to its agent's, each a folder in a `skills/` beside `agents/`: the session is given the agent's, then these, each once, and none is taken away — on a step with an agent, whose fence lets it load them with `Skill`",
  mcp: "MCP servers the step adds to its agent's, each by its name in the factory: the session loads the agent's, then these, each once, and none is taken away — on a step with an agent; loading a server allows none of its tools",
  harness:
    "what runs the session: `claude` (the default) or `codex` — or `a2a:<name>`, a remote A2A agent the store's `a2a-agents.json` declares, which takes none of the keys that tell a harness of ours how to run",
  model: "the model the harness runs the session on: the harness's own default when unset",
  effort: "how hard the harness thinks, in its own words: Claude Code's `--effort`, Codex's `model_reasoning_effort`",
  context:
    "the session's context window, in tokens — `200k`: past about it Claude Code compacts the conversation and carries on; the model's whole window when unset",
  codeMode:
    "`true`: the harness's experimental Code Mode, which gives the session a REPL tool: the agent writes one JavaScript program that makes many tool calls, each passing the same fence as a direct call — where the harness has one, and it may change or go in any release of it",
  tracing:
    "`false`: the session exports no spans, its metrics and events kept, so a step keeps its cost and token figures without the harness's tracing — where the harness has tracing; `true` when unset",
  permissionMode:
    "Claude Code's permission mode — whether it asks, denies or allows what no rule decides — on `claude`; on codex the fence is `sandbox:`",
  sandbox:
    "Codex's sandbox — `read-only`, `workspace-write` or `danger-full-access` — on `codex` only; on Claude Code the fence is `permissionMode:`; `workspace-write` when unset",
  tools: "the only tools the session may have, in the harness's names: the harness's own set when unset",
  disallowedTools: "what the session may not have, in Claude Code's permission rules: a deny beats an allow the checkout's settings give",
  allowedTools:
    "what the session may do without being asked, in Claude Code's permission rules — `Edit(**)`, a glob against the step's own directory, which covers every file-editing tool: what a step in `dontAsk` needs to write its own work, since that mode asks nobody and so allows nothing",
  denials:
    '`fail`: a try the harness denied a call is not passed on — the step reads `denied`, stops what comes after it and waits on a person, and `retries:` never retries it; on `claude` only',
  remote:
    '`true`: every session of the step is bridged to claude.ai, where anyone signed in to the account can drive it from a browser or a phone — on `claude` only',
  deadlineSeconds: COUNTS.deadlineSeconds.counts,
  memory:
    "the most memory each session of the step may use, a container's limit — `4Gi`, `512Mi`: a process past it is killed in the session's own scope alone; admission counts `memoryRequest:` where the step names one; its check keeps the daemon's default limit (`WF_MEMORY_LIMIT`) and asks `checkMemory:`",
  memoryRequest:
    "the memory each session of the step asks of the machine, a container's request — `1Gi`: the session is admitted by it, under its `memory:` or the daemon's default limit; unset asks the daemon's default (`WF_MEMORY_REQUEST`)",
  budget: "the most the step's tries may cost together, in dollars: past it the run files nothing more for it until a person raises it",
  env: "the variables the step's session, or a command node's line, is given, a map by name: each a plain text, or `{ valueFrom: { secretKeyRef: { name, key } } }`, a key of a Secret of the run's factory whose value is asked each time it starts; the step waits while a key has no value, and its checks are given their own `env:`, never this",
  check: "a shell command the run executes in the step's workspace after it hands off: exit 0 makes the step verified",
  checks:
    "the step's named checks, a YAML list of `{ name, run or condition, after, enabled, memoryRequest, env }`: each runs once the checks it waits on passed (the one above it where it names none, `after: []` for none), `enabled: false` turns one off, `condition: <name>` in place of `run:` waits on a condition its writer writes True for the step's try, `memoryRequest:` is the memory that check asks of the machine in place of `checkMemory:`, `env:` is the variables that check is given and no other, and the step is verified once every one exits 0 or is written True",
  run: "a command node's shell line: the node runs it with no agent session, signs off `done` on exit 0 with an answer its `output:` decodes, and `failed` on any other exit",
  checkMemory:
    "the memory the step's check asks of the machine, a container's request — `256Mi`: the check is admitted by it and keeps the daemon's default limit; unset asks the daemon's default for a check (`WF_CHECK_MEMORY_REQUEST`, 256Mi unset)",
  retries: COUNTS.retries.counts,
  checkFailurePolicy:
    'which exit codes of its check a person answers: `{ rules: [ { action: FailStep, onExitCodes: { operator: In, values: [78] } } ] }`, read in order, the first that holds deciding — on `FailStep` the run tries nothing on its own and waits on you',
  gate: "`true`: the step's closeout waits for a person — `nemia approve` — before anything after it is filed, verified first where it has a check; `{ role: <name> }`: the same, answered only by who holds that role",
  produces: 'the one handoff this node produces: a name typed by its `output:`, which other nodes consume by that name',
  output: 'a JSON Schema file beside the step: what its closeout declares, for a node that produces a handoff',
  view: "a json-render spec file beside the step: how its closeout reads on the board, placing the fields its `output:` declares by name; the step's replaces its agent's whole",
  gateView:
    "a json-render spec file beside the step: what its gate shows, short and in the author's order; what approving acts on and it leaves out is added after it; the step's replaces its agent's whole",
  tally:
    "what `nemia stats` counts of the step's closeouts, per day: fields its `output:` declares — an array's items, a number's value — or `field.flag`, an array's items whose boolean flag is true",
  loop: "the step to run again when this one's closeout says `again: true`: one it waits on",
  rounds: COUNTS.rounds.counts,
  routes:
    'where each answer of this condition goes: a map from each route to the node it starts, a list of nodes, or `end`, which ends the run',
  route:
    "how this condition answers: a table over a producer's fact field (`{ from: <step>.<field>, table: { <value>: <route> } }`), a script (`{ script: <path> }`), or `judge`, a read-only agent",
  workflow:
    'the workflow this node routes to: it starts a run of it, handed this run as context and each thing it `consumes:` by name, and reads `sent`; on a card node with a list, the workflow of each card it files that names none',
  brief:
    "what a `workflow:` node briefs the run it starts with: `title`, its producer's title (the default); `card`, the run's own card as given",
  forEach:
    "the list a node acts on one item at a time, as `<step>.<field>`: a `workflow:` node starts a run for each part of a field declared with the parts shape, a card node carries out each item of a field declared with the changes shape, by the item's own action",
  relabel:
    "the label edits a card node with no list makes: `key=value` sets a key, `key-` removes it; on the run's own card they send it back, so no trigger queues it again",
  waitsFor:
    'the conditions this step waits on, and nothing else: it runs no session and no command, and passes once each is written True for its try by a program or a person (`nemia condition`), as a Pod waits on its `readinessGates`',
};

/**
 * The six fields of every closeout's envelope in v1. They are the run's: `summary` and `body` are the step's own account, for
 * the person who decides, so an `output:` may not declare one of them. The schema itself is `CLOSEOUT_SCHEMA` in closeout.ts, and a
 * test holds the two to each other.
 */
export const CLOSEOUT_FIELDS = ['apiVersion', 'outcome', 'summary', 'body', 'artifacts', 'needs'] as const;

/**
 * Where a step works: its `place:`, or `git` for a step frozen on a run record before the key, as every step worked then; a step file
 * without the line is refused at load (`placeRequired`). The one reader of a step's place. Pure.
 * @param step The step, its `place:` among it.
 */
export const stepPlace = (step: Pick<StepSpec, 'place'>) => step.place ?? 'git';

/**
 * A step's checks, in its order: its `checks:`, or its `check: <line>` as one check named `check` (`SHORTHAND_CHECK`); none where it has
 * neither.
 * @param step The step, whose `checks:` or `check:` is read.
 */
export const stepChecks = (step: Pick<StepSpec, 'check' | 'checks'>) =>
  (step.checks ?? (step.check === undefined ? [] : [{ name: SHORTHAND_CHECK, run: step.check, after: [] }])) satisfies readonly CheckSpec[];

/**
 * Whether a step is judged by a check: it has a `check:` line, or a `checks:` list holding one at least, an empty list being no check.
 * @param step The step.
 */
export const hasChecks = (step: Pick<StepSpec, 'check' | 'checks'>) => !!step.check || (step.checks?.length ?? 0) > 0;

/**
 * The fields a step's `output:` declares, in the schema's order. `[]` for a step that declares none.
 * @param step The step.
 */
export const outputFields = (step: StepSpec) => Object.keys(step.output?.schema.properties ?? {});

/**
 * Keys refused with a reason of their own, because each is one somebody will write expecting it to
 * work, and "not a key a step has" would be a worse answer than the truth.
 */
export const REFUSED: Record<string, string> = {
  card:
    'a card node says no verb: each item of the list it carries out names its own `action` (create, patch or delete) in the changes shape. Delete the line:' +
    " `kind: card` with `forEach: <step>.<field>` carries out a list of changes, and with no `forEach:` it sends the run's own card back, its `relabel:` the label edits",
  input:
    "a step's brief is handed what it `consumes:` by the name of the thing, not the step that made it. Delete the line, give the" +
    ' producing step `produces: <name>` beside its `output:`, and write `consumes: <name>` here: the order follows from it',
  workspace:
    "every step of a run works in a worktree of its own, and a run ends with a branch, so no step runs in the repository's own checkout:" +
    ' `workspace: base` is gone, and `workspace: worktree` is what a step without the line already is. Delete the line: `nemia decide <run>`' +
    " says where the run's branch stands and how to merge it. A workflow that lands its runs ends with a wait node (`waitsFor:`) on a condition" +
    ' its factory writes. A step that works in a folder the run makes says `place: folder`',
  guide:
    "the harness reads CLAUDE.md or AGENTS.md from the step's workspace on its own. Standing rules belong" +
    ' in that file, and what only this step needs to know belongs in the body',
  maxAttempts:
    'the runtime makes one attempt at a session and tries nothing again on its own, so a count of attempts has nothing' +
    " to count. Trying again is the run's: `retries: N` files the step again after its check refuses it, and `nemia retry <run> <step>`" +
    ' asks for a try of one that failed, was lost or could not start (`--continue` continues its session, `--fresh` starts clean). Delete the line',
  background:
    'every Claude Code session runs on the Agent SDK: a step runs as a job, which runs its brief to its end, and a session that must' +
    " outlive a brief is the runtime's long-lived task (`restartPolicy: 'Always'`), which no step files. Delete the line: the step runs" +
    ' as a job on the Agent SDK',
};

/**
 * The field of a cause about a workflow's step, spelled as objects' `stepField` spells it (`steps[<name>]`, then `.<key>`): written here
 * because the pure entries load no module of objects, whose door loads all of effect. `test/file-causes.test.ts` holds the two equal.
 * @param step The step's name.
 * @param key The key of the step's file the cause is about, or undefined where it is about the step as a whole.
 */
export const stepField = (step: string, key: string | undefined) => `steps[${step}]${key === undefined ? '' : `.${key}`}`;

/** One problem of a file the orchestrator reads, as the Status's cause: its code, the key it is about and the words that say the fix. */
export type FileCause = StatusCause & {
  readonly message: string;
  /** The word of the file it is about and those near it, which `causePlaced` makes its place, fix or hint of; never served. */
  readonly about?: WordAbout;
};

/**
 * A file that is wrong: its author's to fix, and each cause says how. An `Invalid`, so its `exitCode` is 2, whose `details.causes` are the
 * problems and whose message is theirs, one to a line. A cause's `about` stays on `causes`, for `causePlaced`, and is not in the details.
 */
export class WorkflowError extends Invalid {
  readonly causes: readonly [FileCause, ...FileCause[]];

  constructor(causes: readonly [FileCause, ...FileCause[]]) {
    super({
      message: [...new Set(causes.map((c) => c.message))].join('\n'),
      details: { causes: causes.map(({ about: _, ...served }) => served) },
    });
    this.causes = causes;
  }
}

/**
 * Throws a `WorkflowError` of one cause: how a workflow, a step or an agent file that does not read is refused.
 * @param cause What is wrong: its code, the key it is about where it is one, and the words that say the fix.
 */
export function refuse(cause: FileCause): never {
  throw new WorkflowError([cause]);
}

/**
 * Which of the causes a reader gathered a refused file answers with: a key keeps the first cause found on it, a cause about no key is
 * always kept, in the order found. Proved by tsverify (`file-causes.contract.ts`).
 * @param causes Every cause the reader gathered, in the order found.
 */
export const causesAnswered: CausesAnswered = (causes) =>
  causes.filter((cause, at) => cause.field === undefined || !causes.slice(0, at).some((before) => before.field === cause.field));

/** The most words a hint names. */
const HINT_MOST = 3;

/** The words near the one a cause is about, asked in one short sentence. */
const hintOf = (near: readonly string[]) =>
  `Did you mean ${near
    .slice(0, HINT_MOST)
    .map((word) => `\`${word}\``)
    .join(' or ')}?`;

/**
 * A cause put on the file: on the word it is about, where the file writes it plainly; else where the reader said its line; else where the
 * value of its key starts; none for a cause about no key the file writes. The one word near it is its `fix` where the word is written
 * plainly and its reader does not only ask; any other near words are its `hint`. Proved by tsverify (`file-causes.contract.ts`).
 * @param cause The cause, with its place where the reader said one, and the word it is about.
 * @param spots Where each key the file writes starts its value, by its field.
 * @param words Every word the file writes plainly, each with its place.
 */
export const causePlaced: CausePlaced = (cause, spots, words) => {
  const { about } = cause;
  const word = about && words.find((w) => w.field === cause.field && w.of === about.of && w.word === about.word);
  const near = about?.near ?? [];
  const fix = word !== undefined && near.length === 1 && about?.asks !== true ? near[0] : undefined;
  const written = cause.line === undefined ? spots.find((s) => s.field === cause.field) : cause;
  const at = word ?? written;
  return {
    reason: cause.reason,
    field: cause.field,
    message: cause.message,
    ...(at?.line === undefined ? {} : { line: at.line }),
    ...(at?.column === undefined ? {} : { column: at.column }),
    ...(fix === undefined ? {} : { fix }),
    ...(fix !== undefined || near.length === 0 ? {} : { hint: hintOf(near) }),
  };
};

/** Whether a cause is about a whole step (`steps[<name>]`, no key): such causes are each kept, as ones about no key are. */
const wholeStep = (cause: FileCause) => cause.field !== undefined && /^steps\[[^\]]*\]$/.test(cause.field);

/**
 * A reader's collector of problems: `run` carries out a judgement and keeps the causes of a `WorkflowError` it throws, answering
 * undefined, so the reader goes on to the next key; `refused` throws what was gathered, as `causesAnswered` answers it, and nothing where
 * nothing was. A reader that gathers reports every problem of a file, not its first.
 */
export function gathered() {
  const causes: FileCause[] = [];
  return {
    causes,
    run<T>(judge: () => T) {
      try {
        return judge();
      } catch (err) {
        if (!(err instanceof WorkflowError)) throw err;
        causes.push(...err.causes);
        return undefined;
      }
    },
    refused(more: readonly FileCause[] = []) {
      const all = [...new Set([...causes, ...more])];
      const keyed = causesAnswered(all.filter((cause) => !wholeStep(cause)));
      const [first, ...rest] = all.filter((cause) => wholeStep(cause) || keyed.includes(cause));
      if (first !== undefined) throw new WorkflowError([first, ...rest]);
    },
  };
}

/** A step sent as its whole file, written byte for byte, its comments and layout as they are: its name and the file's text. */
export type StepText = { name: string; text: string };

/**
 * Whether a step of a write is sent as its file's text.
 * @param step The step, as a draft or as its text.
 */
export const isStepText = (step: { name: string }): step is StepText => 'text' in step;

/** What `gathered` answers: the collector of one reading. */
export type Gathered = ReturnType<typeof gathered>;

/**
 * The routes a condition may answer, its `routes:` map's keys in the order its file writes them: none for a node that is no condition.
 * @param step The node read.
 */
export const routeWords = (step: Pick<StepSpec, 'routes'>) => Object.keys(step.routes ?? {});

/**
 * Whether `key` is a key a step's frontmatter takes (`NODE_KEYS`).
 * @param key A frontmatter key, as written.
 */
export const isStepKey = (key: string): key is NodeKey => (NODE_KEYS as readonly string[]).includes(key);

export const FRONTMATTER = /^---[ \t]*\n([\s\S]*?\n)?---[ \t]*(?:\n|$)/;

/**
 * A markdown file's frontmatter and its body, trimmed: how a step is written, and a plan's card (`plan.ts`). `block` is the lines
 * between the two `---`, or null for a file with none. `name` is what a refusal calls the file.
 *
 * A byte-order mark and `\r\n` are read away first: left in, either one hides the frontmatter in the body, and every key in it is
 * dropped without a word. Refused: a frontmatter opened on the first line that never closes.
 * @param name What a refusal calls the file.
 * @param text The file's text.
 */
export function splitFrontmatter(name: string, text: string) {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const m = FRONTMATTER.exec(text);
  if (!m && /^---[ \t]*\n/.test(text)) {
    refuse({
      reason: 'FieldValueInvalid',
      message: `${name}: the frontmatter opened on the first line never closes, so every key in it would be read as prose. End it with a line that is just \`---\`.`,
    });
  }
  return { block: m ? (m[1] ?? '') : null, body: (m ? text.slice(m[0].length) : text).trim() };
}

/**
 * A folder's README, in any case — `readme.md` is the same file to the person who wrote it. It is people's documentation, never read and
 * never a step: read as one, it would be an agent told the folder's documentation.
 * @param file A file's name.
 */
export const isReadme = (file: string) => /^readme\.md$/i.test(file);

/** The name of a workflow's page: the file of its folder that says what it is for, its machine needs and, below them, its body. */
export const WORKFLOW_PAGE = 'WORKFLOW.md';

/**
 * Whether a file's name is a workflow's page, `WORKFLOW.md` in any case: read for the workflow's description, needs and body, and
 * never a step.
 * @param file A file's name.
 */
export const isWorkflowPage = (file: string) => /^workflow\.md$/i.test(file);

/**
 * The folder of agents, beside the workflows that name them: `agents/`. A workflow may not have its name — `workflowsIn` never lists it,
 * and `loadWorkflows`, `workflowFolder` and `writeWorkflow` refuse it (`agentsFolderRefusal`).
 */
export const AGENTS_FOLDER = 'agents';

/**
 * The folder of skills, beside the agents that give them: `skills/`, each skill a folder of its own holding a `SKILL.md`. No workflow has
 * its name either (`agentsFolderRefusal`).
 */
export const SKILLS_FOLDER = 'skills';

/**
 * The folder of a repository's, a tree's or a store's workflows: `workflows/`, which holds workflow folders, beside `agents/` and
 * `skills/`.
 */
export const WORKFLOWS_FOLDER = 'workflows';

/**
 * The folder of carried files, beside the workflows that share them: `carried/`, what a template's own `carried/` is rendered into, copied
 * byte for byte. A run freezes it beside its workflow's copy and tells its checks and sessions where as `WF_CARRIED_FILES`, so no workflow
 * has its name either (`agentsFolderRefusal`).
 */
export const CARRIED_FOLDER = 'carried';

/**
 * The folder of a factory's tree, and of the template it is applied from, that is the factory's home: where a run's local sessions
 * start, its project files theirs. Copied byte for byte from the template's into the tree's, and kept once in the
 * store at `nemia start` under `frozen/<hex>/` (`runHomeAt`), shared by the runs that froze it and read-only to every session.
 */
export const HOME_FOLDER = 'home';

/** The name of the plugin the run's dependency skills are listed under, `<plugin>:<skill>`, a namespace of their own beside the step's. */
export const DEPENDENCY_PLUGIN = 'nemia-dependencies';

/**
 * The name of the plugin the skills the run's factory gives it are listed under, `<plugin>:<skill>`: those no folder offered to its
 * sessions
 * holds (another repository's, the library's, Nemia's own, the factory's own files'). It stands in the folder that keeps the dependency
 * plugin
 * (`Run.dependencyFiles`), in this subfolder of it.
 */
export const GIVEN_PLUGIN = 'nemia-given';

/** The folder of the run's plugins' folder that holds the plugin of the skills the factory gives the run (`GIVEN_PLUGIN`). */
export const GIVEN_FOLDER = 'given';

/**
 * What a step's process runs with, a container's `resources`: its `memory:` as `limits.memory` and its `memoryRequest:` as
 * `requests.memory`, either or both, or nothing, where the engine's defaults stand (`WF_MEMORY_LIMIT`, `WF_MEMORY_REQUEST`). The runtime
 * gives a request alone the engine's default limit beside it. Filed on a session, inside `localFields`, since the runtime refuses
 * resources on a remote agent, and on a command node's task; a check is filed without them, asking its step's `checkMemory:` instead
 * (`checkRequestOf`).
 * @param step The step whose `memory:` and `memoryRequest:` are read.
 */
export const resourcesOf = (step: Pick<StepSpec, 'memory' | 'memoryRequest'>) =>
  step.memory === undefined && step.memoryRequest === undefined
    ? {}
    : {
        resources: {
          ...(step.memory === undefined ? {} : { limits: { memory: step.memory } }),
          ...(step.memoryRequest === undefined ? {} : { requests: { memory: step.memoryRequest } }),
        },
      };
