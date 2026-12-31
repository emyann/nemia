/**
 * The agent library: an agent of yours written (`AGENTS_WRITE`, `writeAgent`) and removed (`AGENTS_REMOVE`, `removeAgent`), which the api
 * calls by its Agent's `replaceLibrary` and `deleteLibrary`, and tried on a short brief (`AGENTS_TRY`, `tryAgent`), an entry of the command
 * table — and one agent read for its page (`AGENTS_READ`, `agentRead`), on the api alone. The api guards
 * each write and words the board's answer around what each entry answers.
 */
import { AGENTS_RUN_WORDS } from 'objects';
import { Effect, Schema } from 'effect';
import { tried } from '../runtime-client.ts';
import type { Args } from '../command/command.ts';
import { yoursOrRefused } from '../yours/yours.ts';
import { templatedOf } from '../factory/door/factories.store.ts';
import type { Command, Handled, Served } from '../command/entry.verb.ts';
import type { AgentPlace, AgentReading } from '../roster/roster.ts';
import { definitionRevisionsNow } from '../definition-index/definition-index.store.ts';
import { agentRead } from '../roster/roster.store.ts';
import { tryAgent } from '../try/try.verb.ts';
import type { AgentDraft } from './agents.ts';
import type { AgentWritten } from './agents.store.ts';
import { AgentDoor, type AgentRemoved } from './agent-door.store.ts';
import { AgentName } from './agents.model.ts';
import { StoreRoot } from '../config/root.store.ts';
import { agentServersJudged, secretStepsJudged } from '../workflows/named-servers.verb.ts';
import {
  definitionDoorSaid,
  definitionJudged,
  definitionRevisionNow,
  definitionsSwept,
} from '../definition-index/definition-index.store.ts';

/** The text under `key`, or undefined where none was given. */
const textOf = (args: Args, key: string) => {
  const value = args[key];
  return typeof value === 'string' ? value : undefined;
};

/** What the agents' list handler takes: the repository whose agents it lists beside yours, `.` where none is named. */
export const AgentsInput = Schema.Struct({ repo: Schema.optionalKey(Schema.String) });
export type AgentsInput = typeof AgentsInput.Type;

/** What `nemia agents card`'s handler takes: the agent's name, the repository it is looked for in, and the place it is read from. */
export const AgentCardInput = Schema.Struct({
  name: Schema.String,
  repo: Schema.optionalKey(Schema.String),
  from: Schema.optionalKey(Schema.Literals(['repo', 'user', 'builtin'])),
});
export type AgentCardInput = typeof AgentCardInput.Type;

/** A file beside an agent, as a write sends it: its name and its text, null for none. */
const Beside = Schema.optionalKey(Schema.NullOr(Schema.Struct({ file: Schema.String, text: Schema.String })));

/** An agent's draft as the writer hands it, read by the command line off its file and built by the api from the Agent's spec. */
const AgentDraftValue = Schema.declare(
  (u: unknown): u is AgentDraft => typeof u === 'object' && u !== null && typeof (u as { name?: unknown }).name === 'string',
);

/**
 * What `nemia apply -f agent.yaml`'s handler takes: the place it writes (`from`, `yours` or `factory`, and the `factory` whose
 * tree), the agent's
 * name on the path where it changes or renames one (`name`), the repository it is judged on (`repo`), the `version` it was read at, its
 * `draft`, and the files its `output:`, `view:` and `gateView:` name (`beside`, each under its key); with `dryRun`, every check is made
 * and nothing is written.
 */
export const AgentWriteInput = Schema.Struct({
  from: Schema.String,
  name: Schema.optionalKey(Schema.String),
  factory: Schema.optionalKey(Schema.String),
  repo: Schema.optionalKey(Schema.String),
  version: Schema.optionalKey(Schema.String),
  draft: AgentDraftValue,
  beside: Schema.optionalKey(Schema.Struct({ output: Beside, view: Beside, gateView: Beside })),
  dryRun: Schema.optionalKey(Schema.Boolean),
});
export type AgentWriteInput = typeof AgentWriteInput.Type;

/**
 * What `nemia delete agents/<name>`'s handler takes: the place (`yours`), the agent's name, the `version` it was read at, and
 * the repository.
 */
export const AgentRemoveInput = Schema.Struct({
  from: Schema.String,
  name: Schema.String,
  version: Schema.optionalKey(Schema.String),
  repo: Schema.optionalKey(Schema.String),
});
export type AgentRemoveInput = typeof AgentRemoveInput.Type;

/**
 * What `nemia agents run`'s handler takes: the place (`yours`), the agent's name, its brief — none left for `tryAgent` to refuse in its
 * words — and the repository it is tried on.
 */
export const AgentTryInput = Schema.Struct({
  from: Schema.String,
  name: Schema.String,
  brief: Schema.optionalKey(Schema.String),
  repo: Schema.optionalKey(Schema.String),
});
export type AgentTryInput = typeof AgentTryInput.Type;

/**
 * An agent of yours written through the Agent door (`AgentDoor`, run at the store's root (`StoreRoot`) its handler is given): `draft`, the
 * agent; `beside`, the files its keys name, each with its text; `version`, what the agent was read at, none for a new one; and the agent's
 * name on the path (`name`), the one it is renamed from — none given for the agent of the draft's own name with no version, a new one.
 * Under `dryRun` nothing is written, the index is not swept, and the answer is what it would write, at the version sent. Written to the
 * tree of the factory `--factory` names for the place `factory`. Refused, as `Invalid`, for a place but those two (`yoursOrRefused`).
 */
export const AGENTS_WRITE: Handled<AgentWritten, AgentWriteInput> = {
  input: AgentWriteInput,
  handler: ({ from, name, factory, version, draft, beside, dryRun, ...given }) =>
    Effect.gen(function* () {
      const root = yield* StoreRoot;
      const tree =
        from === 'factory' && factory !== undefined ? (yield* templatedOf(factory, 'nemia apply -f agent.yaml')).tree : undefined;
      const repo = tree ?? given.repo;
      const dir = yield* tried(() =>
        yoursOrRefused('nemia apply -f agent.yaml', 'agents', from, name ?? null, repo ?? '', root, { factory, treeOf: () => tree ?? '' }),
      );
      const door = yield* AgentDoor;
      const at = { dir, ...(repo !== undefined && { repo }) };
      const judged = AgentName.read(name ?? draft.name);
      const there = yield* door.agents.there(judged, at);
      const namespace = from === 'factory' ? factory : undefined;
      if (there.kind === 'held') yield* definitionJudged('Agent', namespace, judged, version, 'write');
      if (namespace !== undefined) {
        yield* agentServersJudged(namespace, draft.name, draft.mcp);
        yield* secretStepsJudged(namespace, { kind: 'Agent', metadata: { name: draft.name }, spec: draft });
      }
      const held = version === undefined ? undefined : there.kind === 'held' ? there.version : version;
      const written = yield* definitionDoorSaid(
        'Agent',
        namespace,
        judged,
        there,
        door.agents.write(judged, draft, held, {
          ...at,
          ...(beside !== undefined && { beside }),
          ...(dryRun === true && { dryRun }),
        }),
      );
      if (dryRun === true) return { ...written, version: version ?? '' };
      yield* definitionsSwept();
      return { ...written, version: String(yield* definitionRevisionNow('Agent', namespace, AgentName.read(draft.name))) };
    }),
};

/** An agent of yours removed through the Agent door, against the `version` it was read at, which a removal without it names. */
export const AGENTS_REMOVE: Handled<AgentRemoved, AgentRemoveInput> = {
  input: AgentRemoveInput,
  handler: ({ from, name, version, repo }) =>
    Effect.gen(function* () {
      const root = yield* StoreRoot;
      const dir = yield* tried(() => yoursOrRefused('nemia delete agents/<name>', 'agents', from, name, repo ?? '', root));
      const door = yield* AgentDoor;
      const at = { dir, ...(repo !== undefined && { repo }) };
      const there = yield* door.agents.there(AgentName.read(name), at);
      if (there.kind === 'held') yield* definitionJudged('Agent', undefined, name, version, 'remove');
      const held = version === undefined ? undefined : there.kind === 'held' ? there.version : version;
      const removed = yield* definitionDoorSaid('Agent', undefined, name, there, door.agents.remove(AgentName.read(name), held, at));
      yield* definitionsSwept();
      return removed;
    }),
};

/**
 * An agent of yours tried on a short brief (`tryAgent`): its try's folder written and a run of it started with no repository, as any
 * folder team's is; a tick files it. Refused before anything is written, as `tryAgent` says.
 */
export const AGENTS_TRY: Served<{ id: string }, AgentTryInput> = {
  ...AGENTS_RUN_WORDS,
  input: AgentTryInput,
  handler: ({ from, name, brief = '', repo = '' }) =>
    Effect.flatMap(StoreRoot, (home) => tryAgent({ who: 'nemia agents run', from, name, brief, repo, home })),
};

/**
 * One agent of the agents folder the api resolved (`dir`), its skills found as a start on `repo` finds them (`agent`), or null where the
 * folder has no file of its name. Its `version` is its revision in `namespace`, the library's where none is given.
 */
export const AGENTS_READ: Handled<{ agent: AgentReading | null }> = {
  handler: (args) =>
    Effect.gen(function* () {
      const root = yield* StoreRoot;
      const agent = yield* agentRead(textOf(args, 'from') as AgentPlace, textOf(args, 'dir') ?? '', textOf(args, 'name') ?? '', {
        repo: textOf(args, 'repo') ?? '',
        home: root,
        namespace: textOf(args, 'namespace'),
        revisions: yield* definitionRevisionsNow(),
      });
      return { agent };
    }),
};

/** The board's agent library entry, in the order the table lists them. */
export const LIBRARY_ENTRIES: readonly (Command | Served)[] = [AGENTS_TRY] as readonly (Command | Served)[];
