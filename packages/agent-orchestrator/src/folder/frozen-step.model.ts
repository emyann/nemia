/**
 * A step as a run froze it, and the schema it is read back by (`FrozenStepSchema`): a field per key of a step, checked for the type the
 * parser gives it, so what `nemia start` kept in `steps.json` is read as it was written.
 */
import { Schema } from 'effect';
import { EnvValue, FIELD_SHAPES, GATE_FILE_CHANGES, TRIGGER_RULES } from 'objects';

/**
 * Shapes a field of a run's frozen output may still hold, retired since the run started and read as the shape that replaced them
 * (`shapesAsNamed`, former.ts): `cards` is `changes`, so a run frozen with a list of `cards` does not lose its record.
 */
export const RETIRED_SHAPES = ['cards'] as const;
import { NODE_BRIEFS, NODE_KEYS, NODE_KINDS, type NodeKey } from '../step/step.ts';
import { PLACES } from '../keys/index.ts';
import { FORMER_HARNESS_PROMPTS, FORMER_KEYS } from '../former/former.ts';
import { HARNESS_PROMPTS } from '../agents/agents.ts';

const Rest = [Schema.Record(Schema.String, Schema.Unknown)] as const;

const Strings = Schema.mutable(Schema.Array(Schema.String));

/** An `output:` schema as the parser writes it (`OutputSchema`): strict, of an object, and every other key it has kept. */
const OutputSchemaSchema = Schema.StructWithRest(
  Schema.Struct({
    type: Schema.Literal('object'),
    properties: Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Unknown)),
    required: Strings,
    additionalProperties: Schema.Literal(false),
  }),
  Rest,
);

/**
 * The words a former `systemPrompt:` line said: each former word of `harnessPrompt:` (`FORMER_HARNESS_PROMPTS`), and each word of it that
 * kept its name (`no-coding`).
 */
const SYSTEM_PROMPT_WORDS: readonly string[] = [
  ...Object.keys(FORMER_HARNESS_PROMPTS),
  ...HARNESS_PROMPTS.filter((word) => !Object.values(FORMER_HARNESS_PROMPTS).includes(word)),
];

/**
 * A field of each key a step no longer has, still read off a run frozen with it, as it was typed: `input`, which `consumes:` replaced,
 * and `when` and `ends`, which a condition's `routes:` replaced (`nodesAsNamed` moves them, and their names among its agent's
 * keys), `background`, which ran a step's sessions as background sessions before every session ran on the Agent SDK, and
 * `workspace`, which ran the ending step in the repository's own checkout before every step worked in a worktree of its own
 * (`workspace: folder`, read as `place: folder`, is still `asNamed`'s). Kept decoded and read by nothing: the step is filed as a
 * job, and the ends of its sessions said no denials, which the stats read as not measured.
 */
const retiredStepFields = {
  input: Schema.optionalKey(Strings),
  background: Schema.optionalKey(Schema.Boolean),
  workspace: Schema.optionalKey(Schema.String),
  when: Schema.optionalKey(Strings),
  ends: Schema.optionalKey(Strings),
  card: Schema.optionalKey(Schema.Literals(['create', 'patch', 'delete', 'backlog', 'given', 'routed'])),
  formerAction: Schema.optionalKey(Schema.Literals(['create', 'patch', 'delete'])),
};

/**
 * The agent a step names, as the parser resolves it (`StepAgent`): each key it gives one a step has (`NODE_KEYS`), had under a former
 * name (`FORMER_KEYS`) or had before it was retired (`retiredStepFields`: `when` and `input` among the keys of a run frozen before the
 * node kinds), its harness prompt under its name now or its former one, in the words each had (`FORMER_OWN_KEYS`), every other key kept.
 */
const StepAgentSchema = Schema.StructWithRest(
  Schema.Struct({
    name: Schema.String,
    keys: Schema.mutable(Schema.Array(Schema.Literals([...NODE_KEYS, ...Object.keys(FORMER_KEYS), ...Object.keys(retiredStepFields)]))),
    body: Schema.String,
    given: Schema.Record(Schema.String, Schema.String),
    instructions: Schema.optionalKey(Schema.String),
    customInstructions: Schema.optionalKey(Schema.String),
    factoryRules: Schema.optionalKey(Schema.String),
    skills: Schema.optionalKey(Strings),
    addedSkills: Schema.optionalKey(Strings),
    agentDenies: Schema.optionalKey(Strings),
    harnessPrompt: Schema.optionalKey(Schema.Literals(HARNESS_PROMPTS)),
    mcp: Schema.optionalKey(Strings),
    systemPrompt: Schema.optionalKey(Schema.Literals(SYSTEM_PROMPT_WORDS)),
  }),
  Rest,
);

/** A field for every key a step has (`NODE_KEYS`), with its name and body: a key added there and not here fails the typecheck. */
export type FrozenStepFields = { readonly [K in NodeKey | 'name' | 'body' | 'gateRole' | 'gateFiles']: Schema.Top };

/** A view as it is frozen with its step: the file it was read from, and its json-render spec. */
const FrozenView = Schema.Struct({
  file: Schema.String,
  spec: Schema.Struct({ root: Schema.String, elements: Schema.Record(Schema.String, Schema.Unknown) }),
});

/** The variables of a step or of a check: each a plain text, or the key of a Secret it names, as written and never a value. */
const StepEnv = Schema.Record(Schema.String, EnvValue);

const frozenStepFields = {
  kind: Schema.optionalKey(Schema.Literals(NODE_KINDS)),
  name: Schema.String,
  body: Schema.String,
  after: Strings,
  triggerRule: Schema.optionalKey(Schema.Literals(TRIGGER_RULES)),
  resume: Schema.optionalKey(Schema.String),
  consumes: Schema.optionalKey(Strings),
  place: Schema.optionalKey(Schema.Literals(PLACES)),
  writable: Schema.optionalKey(Strings),
  reads: Schema.optionalKey(Strings),
  slot: Schema.optionalKey(Schema.Literal('none')),
  agent: Schema.optionalKey(StepAgentSchema),
  skills: Schema.optionalKey(Strings),
  mcp: Schema.optionalKey(Strings),
  harness: Schema.optionalKey(Schema.String),
  model: Schema.optionalKey(Schema.String),
  effort: Schema.optionalKey(Schema.String),
  context: Schema.optionalKey(Schema.Finite),
  codeMode: Schema.optionalKey(Schema.Boolean),
  tracing: Schema.optionalKey(Schema.Boolean),
  permissionMode: Schema.optionalKey(Schema.String),
  sandbox: Schema.optionalKey(Schema.String),
  tools: Schema.optionalKey(Strings),
  disallowedTools: Schema.optionalKey(Strings),
  allowedTools: Schema.optionalKey(Strings),
  denials: Schema.optionalKey(Schema.Literal('fail')),
  remote: Schema.optionalKey(Schema.Boolean),
  deadlineSeconds: Schema.optionalKey(Schema.Finite),
  memory: Schema.optionalKey(Schema.String),
  env: Schema.optionalKey(StepEnv),
  budget: Schema.optionalKey(Schema.Finite),
  check: Schema.optionalKey(Schema.String),
  checks: Schema.optionalKey(
    Schema.Array(
      Schema.Union([
        Schema.StructWithRest(
          Schema.Struct({
            name: Schema.String,
            run: Schema.String,
            after: Schema.Array(Schema.String),
            memoryRequest: Schema.optionalKey(Schema.String),
            env: Schema.optionalKey(StepEnv),
          }),
          Rest,
        ),
        Schema.StructWithRest(Schema.Struct({ name: Schema.String, condition: Schema.String, after: Schema.Array(Schema.String) }), Rest),
      ]),
    ),
  ),
  run: Schema.optionalKey(Schema.String),
  checkMemory: Schema.optionalKey(Schema.String),
  memoryRequest: Schema.optionalKey(Schema.String),
  retries: Schema.optionalKey(Schema.Finite),
  checkFailurePolicy: Schema.optionalKey(
    Schema.StructWithRest(
      Schema.Struct({
        rules: Schema.Array(
          Schema.StructWithRest(
            Schema.Struct({
              action: Schema.Literals(['FailStep', 'Count']),
              onExitCodes: Schema.StructWithRest(
                Schema.Struct({ operator: Schema.Literals(['In', 'NotIn']), values: Schema.Array(Schema.Finite) }),
                Rest,
              ),
            }),
            Rest,
          ),
        ),
      }),
      Rest,
    ),
  ),
  produces: Schema.optionalKey(Schema.String),
  gate: Schema.optionalKey(Schema.Literal(true)),
  gateRole: Schema.optionalKey(Schema.String),
  gateFiles: Schema.optionalKey(
    Schema.Struct({
      paths: Schema.Array(Schema.String),
      changes: Schema.Array(Schema.Literals(GATE_FILE_CHANGES)),
      added: Schema.optionalKey(Schema.Array(Schema.String)),
    }),
  ),
  output: Schema.optionalKey(
    Schema.StructWithRest(
      Schema.Struct({
        file: Schema.String,
        schema: OutputSchemaSchema,
        owners: Schema.optionalKey(
          Schema.Record(Schema.String, Schema.Struct({ by: Schema.Literals(['agent', 'step']), name: Schema.String, file: Schema.String })),
        ),
        shapes: Schema.optionalKey(Schema.Record(Schema.String, Schema.Literals([...FIELD_SHAPES, ...RETIRED_SHAPES]))),
        view: Schema.optionalKey(FrozenView),
        gateView: Schema.optionalKey(FrozenView),
      }),
      Rest,
    ),
  ),
  view: Schema.optionalKey(Schema.String),
  gateView: Schema.optionalKey(Schema.String),
  tally: Schema.optionalKey(Strings),
  loop: Schema.optionalKey(Schema.String),
  rounds: Schema.optionalKey(Schema.Finite),
  routes: Schema.optionalKey(Schema.Union([Strings, Schema.Record(Schema.String, Strings)])),
  route: Schema.optionalKey(
    Schema.Union([
      Schema.Struct({ kind: Schema.Literal('table'), from: Schema.String, table: Schema.Record(Schema.String, Schema.String) }),
      Schema.Struct({ kind: Schema.Literal('script'), script: Schema.String }),
      Schema.Struct({ kind: Schema.Literal('judge') }),
    ]),
  ),
  workflow: Schema.optionalKey(Schema.String),
  brief: Schema.optionalKey(Schema.Literals(NODE_BRIEFS)),
  forEach: Schema.optionalKey(Schema.String),
  relabel: Schema.optionalKey(Strings),
  waitsFor: Schema.optionalKey(Strings),
} satisfies FrozenStepFields;

/** A field under each former name of a key (`FORMER_KEYS`), checked as the key it is now: what `asNamed` moves onto that key. */
const formerStepFields = { disallow: frozenStepFields.disallowedTools, allow: frozenStepFields.allowedTools };

/**
 * A step as the run froze it at `nemia start`: the parser's output (`StepSpec`), each key of `NODE_KEYS`, each under its former name
 * (`FORMER_KEYS`), and each key retired since (`retiredStepFields`), checked for the type the parser gives it. It checks the shape, not
 * the vocabulary: a harness, a model or a mode is any text, a count any number, judged when the step is filed, so a word retired since
 * the run started does not lose the run. Every key it does not name is kept, as a record a newer `nemia` wrote keeps it. Read under the
 * names its keys have now by `asNamed`.
 */
export const FrozenStepSchema = Schema.StructWithRest(
  Schema.Struct({ ...frozenStepFields, ...formerStepFields, ...retiredStepFields }),
  Rest,
);
