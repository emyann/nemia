/**
 * Whether a proposal may remove a skill (`skillRemoval`, proved by `contracts/skill-removal.contract.ts`), and who names one: the agents
 * and the steps of a tree's files (`namersInTree`), those the objects a proposal writes before the removal leave naming it
 * (`namersAfter`), and how a person reads them (`namersSaid`). Only a name with no volume and no folder is a skill of the tree's. Pure.
 */
import type { ProposedObject } from 'objects';
import type { SkillRemovalOf } from '../../contracts/skill-removal.contract.ts';
import { skillsLineOf } from '../roster/skills-line.ts';
import { AGENTS_FOLDER } from '../step/step.ts';
import { fileParts } from './workflow-spec.ts';

/** An agent, or a step as `<workflow>/<step>`, that names a skill. */
export type SkillNamer = { readonly by: 'agent' | 'step'; readonly name: string };

/**
 * Whether a skill is removed: refused where one names it and would find none of that name, with who names it either way.
 * @param skill Who names it, and whether its name is found elsewhere once it is gone.
 */
export const skillRemoval: SkillRemovalOf = (skill) => ({
  kind: skill.namedBy.length > 0 && !skill.foundElsewhere ? 'refused' : 'removed',
  namedBy: skill.namedBy,
});

/**
 * The agents and the steps of a factory's tree whose `skills:` line names `skill`.
 * @param files Each markdown file of the tree, by its path in it, with its text.
 * @param skill The skill's name.
 */
export const namersInTree = (files: readonly (readonly [string, string])[], skill: string) =>
  files.flatMap(([at, text]) => {
    const [holder, folder, file, ...more] = at.split('/');
    if (holder !== 'workflows' || folder === undefined || file === undefined || more.length > 0 || !file.endsWith('.md')) return [];
    if (!skillsLineOf(text).includes(skill)) return [];
    const name = file.slice(0, -'.md'.length);
    return [folder === AGENTS_FOLDER ? { by: 'agent', name } : { by: 'step', name: `${folder}/${name}` }] satisfies SkillNamer[];
  }) satisfies SkillNamer[] as SkillNamer[];

/** A value as a record, or none where it is not an object. */
const recordOf = (value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Readonly<Record<string, unknown>>) : {};

/** Whether a step's keys, or an Agent's spec, name `skill` on their `skills`, a line or a list. */
const keysName = (keys: unknown, skill: string) => {
  const { skills } = recordOf(keys);
  if (Array.isArray(skills)) return skills.includes(skill);
  return typeof skills === 'string' && skillsLineOf(`---\nskills: ${skills}\n---\n`).includes(skill);
};

/** Whether a step of a Workflow's spec names `skill`: by its keys, or by the frontmatter of the whole file it is sent as. */
const stepNames = (step: Readonly<Record<string, unknown>>, skill: string) =>
  typeof step.file === 'string' ? keysName(fileParts(String(step.name), step.file).keys, skill) : keysName(step.keys, skill);

/** Whether an object of a proposal leaves an Agent's `skills:` line as it is: a change that says nothing of it. */
const keepsSkills = ({ kind, spec }: ProposedObject) => kind === 'Agent' && spec !== undefined && recordOf(spec).skills === undefined;

/** Who names `skill` in what an object of a proposal writes: the Agent, or each step of the Workflow. */
const namersWritten = ({ kind, metadata, spec }: ProposedObject, skill: string) => {
  const { nodes } = recordOf(spec);
  const steps = kind === 'Workflow' && Array.isArray(nodes) ? nodes.map(recordOf).filter((step) => stepNames(step, skill)) : [];
  return [
    ...(kind === 'Agent' && keysName(spec, skill) ? [{ by: 'agent' as const, name: metadata.name }] : []),
    ...steps.map((step) => ({ by: 'step' as const, name: `${metadata.name}/${String(step.name)}` })),
  ] satisfies SkillNamer[];
};

/**
 * Who names `skill` once the objects `earlier` are written over what the files say: an Agent or a Workflow among them names what its
 * spec does, and nothing where it is removed.
 * @param now Who names it as the files are.
 * @param earlier The objects the proposal writes before the removal.
 * @param skill The skill's name.
 */
export const namersAfter = (now: readonly SkillNamer[], earlier: readonly ProposedObject[], skill: string) => {
  const written = new Set(earlier.filter((object) => !keepsSkills(object)).map(({ kind, metadata }) => `${kind}/${metadata.name}`));
  const kept = now.filter(({ by, name }) => !written.has(by === 'agent' ? `Agent/${name}` : `Workflow/${name.split('/')[0]}`));
  return [...kept, ...earlier.flatMap((object) => namersWritten(object, skill))];
};

/**
 * Who names a skill, as a person reads it: `agent planner, step build/review`.
 * @param namers Who names it.
 */
export const namersSaid = (namers: readonly SkillNamer[]) => namers.map(({ by, name }) => `${by} ${name}`);
