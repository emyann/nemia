/**
 * What the library's reads share — an agent's card entry, a skill's place and cost and a skill an agent gives, a file written beside a
 * step, every key of a step, and a key's row on a card's or a step's page — each type with the schema `get` decodes it with.
 */
import { Schema, Struct } from 'effect';
import { DEFINITION_ORIGINS, NODE_KEYS, NodeKeys, type CardSkill, type DefinitionOrigin } from 'objects';

/** One thing an agent says it can do, in the A2A protocol's words: `objects`' `CardSkill`. */
export type AgentSkill = CardSkill;

/**
 * Where a skill is (an origin of `objects`): the factory's own tree, your library (the store's `workflows/skills/`), the repository the
 * board serves, or what is built into Nemia.
 */
export type SkillSource = DefinitionOrigin;

/**
 * The word the api reads — on a step's page, a start, a card's `from:` — for where a workflow is from: `user`, or `repo` for any
 * other origin, the factory's own tree among them, which those routes read under `repo`.
 * @param from The origin a page's address names.
 */
export const sourceOf = (from: string) => (from === 'user' ? 'user' : 'repo');

/**
 * A card entry as an object says it, its lists copied into the board's plain type.
 * @param entry The card entry, as the object says it.
 */
export const cardEntryOf = (entry: {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly examples?: readonly string[];
  readonly inputModes?: readonly string[];
  readonly outputModes?: readonly string[];
}) => ({
  id: entry.id,
  name: entry.name,
  description: entry.description,
  tags: [...entry.tags],
  ...(entry.examples ? { examples: [...entry.examples] } : {}),
  ...(entry.inputModes ? { inputModes: [...entry.inputModes] } : {}),
  ...(entry.outputModes ? { outputModes: [...entry.outputModes] } : {}),
});

/**
 * The origin a page's address names (its `$from`), as the api reads `?origin=`: one of its words, else none, the one it serves.
 * @param from The origin a page's address names (its `$from`).
 */
export const originWord = (from: string) => DEFINITION_ORIGINS.find((origin) => origin === from);

/**
 * Mirrors `SkillCost` in the package: what a skill costs a turn, about, at four characters a token. Named, a turn carries its listing (its
 * name and description); preloaded, its body too.
 */
export type SkillCost = { preload: boolean; listed: number; body: number; perTurn: number };

/**
 * A skill an agent gives, as its Agent object's `status.given` says it: named as its line writes it, where a start finds it and what it
 * costs — or why none is found. `from` is the place whose page it has; `foundIn` is the folder this repository has it in, for any skill
 * the repository holds, its own root's included, and null for one found elsewhere or nowhere.
 */
export type GivenSkill = {
  name: string;
  from: SkillSource | null;
  foundIn: string | null;
  entry: AgentSkill | null;
  error: string | null;
  preload: boolean;
  cost: SkillCost | null;
};

/** A JSON file written beside the steps by the save that carries it; an agent's, beside the agent. */
export type BesideFile = { file: string; text: string };

/** The keys that each name a file beside a step or an agent: its result schema, its closeout's view and its gate's. */
export const BESIDE_KEYS = ['output', 'view', 'gateView'] as const;

/** One of `BESIDE_KEYS`. */
export type BesideKey = (typeof BESIDE_KEYS)[number];

/** What the name of a file each of those keys is given ends in, after its step's or its agent's. */
const BESIDE_ENDS = { output: 'schema.json', view: 'view.json', gateView: 'gate-view.json' } as const satisfies Record<BesideKey, string>;

/**
 * The file a new schema or view is written to where none is named: beside its step or its agent, after it.
 * @param name The step's or the agent's name.
 * @param key The key that names the file.
 */
export const besideFileFor = (name: string, key: BesideKey) => `${name}.${BESIDE_ENDS[key]}`;

/** The file held for each of those keys, null for none. */
export type Beside = Readonly<Record<BesideKey, BesideFile | null>>;

/** No file held for any of them. */
export const NOTHING_BESIDE: Beside = { output: null, view: null, gateView: null };

/** Every key a step of a workflow sets, before any run froze it, each resolved: `objects`' `NodeKeys`, every key required. */
export type WorkflowStepSpec = typeof WorkflowStepSpecSchema.Type;

/** A key of a step, as the package's `NODE_KEYS` names it. */
export type { NodeKey } from 'objects';

/** Decodes a `NodeKey`: `objects`' `NODE_KEYS`, in their order. */
export const NodeKeySchema = Schema.Literals(NODE_KEYS);

/**
 * Decodes a `WorkflowStepSpec`: `objects`' `NodeKeys`, every key required, since a workflow's status resolves every key a step sets
 * (`null` where it is unset) and the board reads each.
 */
export const WorkflowStepSpecSchema = Schema.Struct(Struct.map(NodeKeys.schema.fields, Schema.requiredKey));

/** Decodes the keys a step takes from an agent, each only where the agent sets it (`KeyForm.agents`). */
export const StepSpecPartSchema = WorkflowStepSpecSchema.mapFields(Struct.map(Schema.optionalKey));

/** One key of a card or a step, as its page lays them out: `objects`' `KeyRow`. */
export type { KeyRow } from 'objects';
