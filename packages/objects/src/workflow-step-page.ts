/**
 * A workflow step's page (`WorkflowStepPage`): what a step's file holds, its keys as the loader read them, and what a run of it would be
 * told. Plain Schemas of JSON, as every object of this package is.
 */
import { Schema } from 'effect';
import { CardSkill } from './definition.ts';
import { NamedSecrets } from './secret.ts';
import {
  CHECK_FAILURE_ACTIONS,
  COMMON_KEYS,
  DEFINITION_ORIGINS,
  EXIT_CODE_OPERATORS,
  RULE_TOOL_KINDS,
  RULE_VERDICTS,
  SETTING_ORIGINS,
  TOLD_LAYERS,
} from './words.ts';
import { StepLayers } from './workflow.ts';

const Text = Schema.NullOr(Schema.String);

/** One key of a file as a step's page lays them out: the key, its value as the package read it (null where unset), and what it means. */
export const KeyRow = Schema.Struct({
  key: Schema.String.annotate({ description: 'The key.' }),
  value: Text.annotate({ description: 'Its value as the package read it; null where unset.' }),
  meaning: Schema.String.annotate({ description: 'What the key means.' }),
});
export type KeyRow = typeof KeyRow.Type;

/** A skill a step is given, with where it is found. */
export const FoundSkill = Schema.Struct({
  name: Schema.String.annotate({ description: "The skill's name." }),
  from: Schema.NullOr(Schema.Literals(DEFINITION_ORIGINS)).annotate({
    description: 'Where the skill is found: the factory, the repository, your library or a builtin; null where none is found.',
  }),
  foundIn: Text.annotate({ description: 'The folder it is found in; null where none is found, or in the factory.' }),
  description: Text.annotate({ description: 'What the skill is for, as its SKILL.md says; null where none reads.' }),
});
export type FoundSkill = typeof FoundSkill.Type;

/** One fence rule: its verdict, and the tool it groups under. */
export const FenceRule = Schema.Struct({
  rule: Schema.String.annotate({ description: 'The rule as written.' }),
  verdict: Schema.Literals(RULE_VERDICTS).annotate({ description: 'Whether it allows or denies.' }),
  tool: Schema.String.annotate({ description: 'The tool, or the MCP server, it groups under.' }),
  kind: Schema.Literals(RULE_TOOL_KINDS).annotate({ description: 'How it names the tool: with a scope, whole, or a server.' }),
  scope: Text.annotate({ description: 'What the rule scopes the tool to; null where none.' }),
});
export type FenceRule = typeof FenceRule.Type;

/** What one side of a step gives: skills, servers and rules. */
export const StepShare = Schema.Struct({
  skills: Schema.Array(FoundSkill).annotate({ description: 'The skills it gives, each with where it is found.' }),
  mcp: Schema.Array(Schema.String).annotate({ description: 'The MCP servers it loads.' }),
  rules: Schema.Array(FenceRule).annotate({ description: 'Its fence rules.' }),
});
export type StepShare = typeof StepShare.Type;

/**
 * A workflow step's page (`GET /api/namespaces/<namespace>/workflows/<name>/steps/<step>`): which workflow (`from`, the place it is read
 * from, `dir` its folder) and step, its body, its file as written, every key a step may set with its value as the loader read it, what its
 * agent says it can do (`agentSkills`, null for none), and, read now in the namespace's factory (`factory`, null for `default`): what a run
 * of it would be told by layer, the agent the factory hires into it, the factories that hire into it (with none named), whether an agent
 * can be hired into it and which, its skills, servers and rules as the agent's share and the step's, the size of each layer in words,
 * where each key every harness takes comes from, its checks, and its newest runs.
 */
export const WorkflowStepPage = Schema.Struct({
  workflow: Schema.String.annotate({ description: 'The workflow the step is of.' }),
  from: Schema.Literals(['repo', 'user', 'builtin']).annotate({
    description:
      "Where the workflow is read from: the factory's repository, the person's library (`user`), or the workflows Nemia ships (`builtin`).",
  }),
  dir: Schema.String.annotate({ description: "The workflow's folder." }),
  step: Schema.String.annotate({ description: "The step's name." }),
  body: Schema.String.annotate({ description: "The step's body: what its agent is told to do." }),
  source: Schema.String.annotate({ description: "The step's file as written." }),
  keys: Schema.Array(KeyRow).annotate({
    description: 'Every key a step may set, with its value as the loader read it (null where unset) and what it means.',
  }),
  agentSkills: Schema.NullOr(Schema.Array(CardSkill)).annotate({
    description: "What the step's agent says it can do, as card entries; null where it has none.",
  }),
  factory: Text.annotate({ description: "The factory the page was read in, the namespace's; null for default." }),
  layers: StepLayers.annotate({
    description: "What a run of the step would be told now, by layer: its agent's, the person's, the factory's, and the step's policy.",
  }),
  hired: Text.annotate({ description: 'The agent the factory hires into the step; null where it hires none.' }),
  hiredIn: Schema.Array(
    Schema.Struct({
      factory: Schema.String.annotate({ description: 'The factory that hires an agent into the step.' }),
      agent: Schema.String.annotate({ description: 'The agent it hires.' }),
    }),
  ).annotate({
    description: 'The factories that hire an agent into the step, each with the agent; empty where none does.',
  }),
  hiring: Schema.Struct({
    refused: Text.annotate({ description: 'Why no agent can be hired into the step; null where one can.' }),
    agents: Schema.Array(
      Schema.Struct({
        name: Schema.String.annotate({ description: "The agent's name." }),
        description: Text.annotate({ description: "The agent's description; null for none." }),
      }),
    ).annotate({ description: 'The agents that can be hired into the step.' }),
  }).annotate({
    description:
      'Whether an agent can be hired into the step: why not (null where it can), and the agents that can, each with its description.',
  }),
  shares: Schema.Struct({
    agent: Schema.NullOr(StepShare).annotate({
      description: "What the step's agent gives: its own skills, servers and rules; null where the step has no agent.",
    }),
    step: StepShare.annotate({
      description: "What the step's own file adds: its skills and servers and its rules, apart from its agent's.",
    }),
  }).annotate({
    description:
      "The step's skills, servers and rules, the agent's share and the step's apart. A step's allowed rules replace its agent's: the two do not add up.",
  }),
  layerWords: Schema.Array(
    Schema.Struct({
      layer: Schema.Literals(TOLD_LAYERS).annotate({ description: 'Which layer of instructions.' }),
      words: Schema.NullOr(Schema.Int).annotate({ description: "The layer's size in words; null where the harness reads it itself." }),
    }),
  ).annotate({ description: 'The size in words of each of the five instruction layers, in order.' }),
  settings: Schema.Array(
    Schema.Struct({
      key: Schema.Literals(COMMON_KEYS).annotate({ description: 'A key every harness takes.' }),
      value: Text.annotate({ description: 'Its value as the session gets it; null where unset.' }),
      from: Schema.Literals(SETTING_ORIGINS).annotate({ description: 'Where the value came from.' }),
      agentValue: Text.annotate({ description: "The agent's value where the step's file overrides it; null otherwise." }),
    }),
  ).annotate({ description: 'Where each key every harness takes comes from: the step, its template, its agent or the default.' }),
  secrets: NamedSecrets.annotate({
    description: 'The keys of Secrets its session or its command is given, never a value; empty where none.',
  }),
  checks: Schema.Struct({
    chain: Schema.Array(
      Schema.Struct({
        name: Schema.String.annotate({ description: "The check's name." }),
        condition: Text.annotate({ description: 'The condition it waits on; null for a check that runs a command.' }),
        after: Schema.Array(Schema.String).annotate({ description: 'The checks it waits on.' }),
        secrets: NamedSecrets.annotate({ description: 'The keys of Secrets it is given, never a value; empty where none.' }),
      }),
    ).annotate({ description: "The step's checks, in the order its file writes them; empty where it has none." }),
    retries: Schema.NullOr(Schema.Int).annotate({
      description: 'How many times a refused check is tried again; null where the step sets none.',
    }),
    failurePolicy: Schema.Array(
      Schema.Struct({
        action: Schema.Literals(CHECK_FAILURE_ACTIONS).annotate({ description: 'What the rule does with a refusal it matches.' }),
        operator: Schema.Literals(EXIT_CODE_OPERATORS).annotate({ description: 'Whether the exit code is among the codes, or not.' }),
        codes: Schema.Array(Schema.Int).annotate({ description: 'The exit codes the rule reads.' }),
      }),
    ).annotate({ description: "The rules of the step's failure policy, read in order; empty where it has none." }),
  }).annotate({ description: "The step's checks, their retries and the exit codes that fail it, as the loader read them." }),
  recentRuns: Schema.Array(
    Schema.Struct({
      id: Schema.String.annotate({ description: "The run's id." }),
      brief: Schema.String.annotate({ description: "The run's brief." }),
      createdAt: Schema.String.annotate({ description: 'When the run was made, as an ISO 8601 time.' }),
      factory: Text.annotate({ description: "The run's factory; null for none." }),
      filed: Schema.Boolean.annotate({ description: "Whether the run's task was filed." }),
    }),
  ).annotate({
    description: "The step's newest runs: each run's id, brief, when it was made, its factory and whether its task was filed.",
  }),
}).annotate({ identifier: 'WorkflowStepPage' });
export type WorkflowStepPage = typeof WorkflowStepPage.Type;
