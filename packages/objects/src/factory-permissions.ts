/**
 * A factory's permissions as the api serves them (`GET /api/factories/<name>/permissions`): the permission rules of the settings files
 * of its home and of each volume, each with where it comes from and which sessions read it, and for each step of each workflow the
 * factory runs, its reach — its agent, its fence, where its session starts, the skills it names and its MCP servers — with the skills
 * every run is offered. Plain Schemas of JSON.
 */
import { Schema } from 'effect';
import { PERMISSION_EFFECTS, RULES_HELD_IN, RULES_READ_BY, SESSION_STARTS_IN } from './words.ts';

const volume = Schema.NullOr(Schema.String).annotate({ description: 'The volume that holds it, by name; null for the home.' });
const heldIn = Schema.Literals(RULES_HELD_IN).annotate({
  description: "Where it is held: the factory's home, a repository the factory works on, or a volume shared read-only with every run.",
});

/** One settings file of the home or of a volume, and which sessions read it. */
export const PermissionSource = Schema.Struct({
  heldIn,
  volume,
  file: Schema.String.annotate({ description: 'The settings file, by its path.' }),
  readBy: Schema.Literals(RULES_READ_BY).annotate({ description: "Which sessions read this file's rules." }),
  error: Schema.NullOr(Schema.String).annotate({
    description: 'Why the file or a part of it could not be read, and how to fix it; null where it read.',
  }),
});
export type PermissionSource = typeof PermissionSource.Type;

/** One permission rule of a settings file. */
export const PermissionRule = Schema.Struct({
  rule: Schema.String.annotate({ description: 'The rule as the settings file writes it, such as Bash(npm test:*).' }),
  effect: Schema.Literals(PERMISSION_EFFECTS).annotate({ description: 'What it does to a call it matches.' }),
  heldIn,
  volume,
  file: Schema.String.annotate({ description: 'The settings file it is written in, by its path.' }),
});
export type PermissionRule = typeof PermissionRule.Type;

/** A skill a step names, and who names it. */
export const StepNamedSkill = Schema.Struct({
  name: Schema.String.annotate({ description: "The skill's name." }),
  from: Schema.Literals(['agent', 'step']).annotate({ description: "Whether the step's agent names it, or the step itself." }),
});
export type StepNamedSkill = typeof StepNamedSkill.Type;

/** One step of a workflow, and what its session can reach. */
export const StepPermissions = Schema.Struct({
  workflow: Schema.String.annotate({ description: 'The workflow the step is in.' }),
  step: Schema.String.annotate({ description: "The step's name." }),
  agent: Schema.NullOr(Schema.String).annotate({
    description: "The agent that runs the step: the factory's hire, else the step's own; null for none.",
  }),
  startsIn: Schema.Literals(SESSION_STARTS_IN).annotate({
    description: "Where the step's session starts, which decides whose settings it reads.",
  }),
  rulesFrom: Schema.Array(
    Schema.Struct({ heldIn, volume }).annotate({ description: 'A settings file whose rules hold for the step.' }),
  ).annotate({
    description:
      "The settings files whose rules the step's session can run under. For a step that starts in the workspace these are the repository volumes, and the session reads the one of the repository its run works in.",
  }),
  fence: Schema.Array(
    Schema.Struct({
      key: Schema.String.annotate({ description: 'The fence key, such as disallowedTools.' }),
      value: Schema.String.annotate({ description: 'What it is set to.' }),
    }),
  ).annotate({ description: "Each fence key the step ends up with, its agent's and its own merged, as resolved." }),
  named: Schema.Array(StepNamedSkill).annotate({ description: 'The skills the step names, its agent’s then its own.' }),
  mcp: Schema.Array(Schema.String).annotate({ description: 'The MCP servers the step is given.' }),
});
export type StepPermissions = typeof StepPermissions.Type;

/** A skill offered to the runs of one repository. */
export const OfferedByRepository = Schema.Struct({
  volume: Schema.String.annotate({ description: 'The repository volume, by name.' }),
  names: Schema.Array(Schema.String).annotate({ description: 'The skills offered to the runs that work in it.' }),
});
export type OfferedByRepository = typeof OfferedByRepository.Type;

/** A workflow of the factory that did not load. */
export const UnloadedWorkflow = Schema.Struct({
  workflow: Schema.String.annotate({ description: 'The workflow.' }),
  message: Schema.String.annotate({ description: 'Why it did not load, and what to do about it.' }),
});
export type UnloadedWorkflow = typeof UnloadedWorkflow.Type;

/** The permissions of the factory `factory`, read whole. */
export const FactoryPermissions = Schema.Struct({
  factory: Schema.String.annotate({ description: 'The factory.' }),
  home: Schema.Boolean.annotate({ description: 'Whether the factory has a home, where its sessions start.' }),
  sources: Schema.Array(PermissionSource).annotate({ description: 'The settings files of the home and of each volume, volumes by name.' }),
  rules: Schema.Array(PermissionRule).annotate({ description: 'Every rule of those files, the home first, then the volumes by name.' }),
  offered: Schema.Struct({
    everyRun: Schema.Array(Schema.String).annotate({ description: 'The skills every run is offered.' }),
    byRepository: Schema.Array(OfferedByRepository).annotate({
      description: 'The skills offered to the runs of a repository, by repository.',
    }),
  }).annotate({ description: 'The skills a run is offered beside those a step names.' }),
  steps: Schema.Array(StepPermissions).annotate({ description: 'Each step of each workflow the factory runs.' }),
  unloaded: Schema.Array(UnloadedWorkflow).annotate({ description: 'The workflows that did not load, so their steps are not listed.' }),
});
export type FactoryPermissions = typeof FactoryPermissions.Type;
