/**
 * The SkillUse: one row of a factory's list of the skills it uses, served as an object in the factory's namespace and named by the
 * skill's name. A Skill is the definition, read from its files; a SkillUse is who gets that skill in this factory. The skills held in the
 * factory's folders are in its list by themselves; a library or Nemia's own skill is in it once added. A row says who gets the skill
 * (`spec.gets`), and the status says where it is stored, who names it and whether it is missing. Plain Schemas of JSON, as every object
 * of this package is.
 */
import { Schema } from 'effect';
import { API_VERSION, ObjectMeta, listOf } from './meta.ts';
import { SKILL_GETS, SKILL_HELD_IN, SKILL_NAMED_BY, SKILL_USE_STATES } from './words.ts';

/** Who gets the skill, and the repository where it is given to one. */
export const SkillUseSpec = Schema.Struct({
  gets: Schema.Literals(SKILL_GETS).annotate({
    description: 'Who gets the skill: every run, the runs that work in one repository, or only a step or an agent that names it.',
  }),
  repository: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'The name of the volume of the repository whose runs get the skill, for a skill no repository stores; absent where the skill is stored by one, or is given to every run or only named.',
    }),
  ),
}).annotate({ description: 'Who gets the skill in the factory, and the repository where it is given to one.' });
export type SkillUseSpec = typeof SkillUseSpec.Type;

/** What names a skill: an agent or a step, and its name. */
export const SkillUseNamedBy = Schema.Struct({
  by: Schema.Literals(SKILL_NAMED_BY).annotate({ description: 'Whether an agent or a step of a workflow names the skill.' }),
  name: Schema.String.annotate({ description: "The agent's name, or the step as `<workflow>/<step>`." }),
}).annotate({ description: 'An agent or a step that names the skill.' });
export type SkillUseNamedBy = typeof SkillUseNamedBy.Type;

/** Where the skill is stored, who gets it now, who names it, and whether it is missing. */
export const SkillUseStatus = Schema.Struct({
  state: Schema.Literals(SKILL_USE_STATES).annotate({
    description: 'Whether the skill is found (listed), or its row or a name an agent or a step gives has no skill any more (missing).',
  }),
  storedIn: Schema.NullOr(Schema.Literals(SKILL_HELD_IN)).annotate({
    description:
      "Where the skill is stored: the factory's home, its own files, a repository, the skills a repository's dependencies ship, a shared read-only volume, the library, or Nemia's own; null where it is missing.",
  }),
  volume: Schema.NullOr(Schema.String).annotate({
    description: 'The name of the volume that stores it; null where no volume does.',
  }),
  folder: Schema.NullOr(Schema.String).annotate({
    description:
      "The repository's folder of skills the skill is read from, for one a step or an agent names with its folder (`<folder>:<name>`), which only what names it gets; null for any other.",
  }),
  gets: Schema.Literals(SKILL_GETS).annotate({
    description:
      "Who gets the skill now: the row's choice, else the starting value of where it is stored, and none where the home's settings turn it off.",
  }),
  chosen: Schema.Boolean.annotate({
    description: 'Whether someone chose who gets it (the list holds a row), rather than the starting value.',
  }),
  workflowOnly: Schema.Boolean.annotate({
    description:
      "Whether only the steps of Nemia's built-in workflows find the skill, beside their agents: no row gives it to anyone else, who needs a copy of it in the library.",
  }),
  homeOff: Schema.Boolean.annotate({ description: "Whether the home's own settings turn the skill off, which wins over the row." }),
  namedBy: Schema.Array(SkillUseNamedBy).annotate({ description: 'The agents and the steps that name the skill; none where nobody does.' }),
  message: Schema.optionalKey(
    Schema.String.annotate({ description: 'What to do about a missing skill, naming the fix; absent where the skill is found.' }),
  ),
}).annotate({ description: 'Where the skill is stored, who gets it now, who names it, and whether it is missing.' });
export type SkillUseStatus = typeof SkillUseStatus.Type;

/** A row of a factory's skill list, as an object. */
export const SkillUse = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('SkillUse').annotate({
    description: "What the object is: a SkillUse, one row of a factory's list of the skills it uses.",
  }),
  metadata: ObjectMeta,
  spec: SkillUseSpec,
  status: SkillUseStatus,
});
export type SkillUse = typeof SkillUse.Type;

/** A page of a factory's skill list. */
export const SkillUseList = listOf('SkillUse', SkillUse);
export type SkillUseList = typeof SkillUseList.Type;
