/**
 * A workflow step's page (`WorkflowStepPage`): what a step's file holds, its keys as the loader read them, and what a run of it would be
 * told. Plain Schemas of JSON, as every object of this package is.
 */
import { Schema } from 'effect';
import { CardSkill } from './definition.ts';
import { StepLayers } from './workflow.ts';

const Text = Schema.NullOr(Schema.String);

/** One key of a file as a step's page lays them out: the key, its value as the package read it (null where unset), and what it means. */
export const KeyRow = Schema.Struct({
  key: Schema.String.annotate({ description: 'The key.' }),
  value: Text.annotate({ description: 'Its value as the package read it; null where unset.' }),
  meaning: Schema.String.annotate({ description: 'What the key means.' }),
});
export type KeyRow = typeof KeyRow.Type;

/**
 * A workflow step's page (`GET /api/namespaces/<namespace>/workflows/<name>/steps/<step>`): which workflow (`from`, the place it is read
 * from, `dir` its folder) and step, its body, its file as written, every key a step may set with its value as the loader read it, what its
 * agent says it can do (`agentSkills`, null for none), and, read now in the namespace's factory (`factory`, null for `default`): what a run
 * of it would be told by layer, the agent the factory hires into it, the factories that hire into it (with none named), whether an agent
 * can be hired into it and which, where each skill of its layers is found, and its newest runs.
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
  skillsFrom: Schema.Array(
    Schema.Struct({
      name: Schema.String.annotate({ description: "The skill's name." }),
      from: Schema.NullOr(Schema.Literals(['user', 'repo', 'builtin'])).annotate({
        description: 'Where the skill is found: the user library, the repository or a builtin; null where none is found.',
      }),
      foundIn: Text.annotate({ description: 'The folder it is found in; null where none is found.' }),
      description: Text.annotate({ description: 'What the skill is for, as its SKILL.md says; null where none reads.' }),
    }),
  ).annotate({
    description:
      "Where each skill of the step's layers is found: the person's library, the repository's or a builtin, and the folder; null where none is found.",
  }),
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
