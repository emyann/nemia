/**
 * The agents and the steps of a factory a skill is given to: what the Give sheet lists (`skillHoldersQuery`), and one press of it
 * (`giveSkill`), which writes the `skills:` line of one file. A step's file keeps every other byte; an agent is sent whole, as its file
 * says it, with the line changed. Each is read as it stands at the press, so what is saved is what was read, and saved in the factory where
 * the api says the caller's own save is approved, else filed as a proposal that waits.
 */
import { queryOptions } from '@tanstack/react-query';
import { Option, Schema } from 'effect';
import type { AgentList, DefinitionOrigin, Proposal, ProposalPhase, WorkflowList } from 'objects';
import { skillLine, skillList } from './agents';
import { namespaceOf } from './api/namespace.ts';
import { agents, proposals, workflows } from './api/objects.ts';
import { readWorkflow, saveStepFile } from './api/workflows.ts';
import { pace } from './feed.ts';
import { namesSkill, skillsOnFile, skillsWith, withSkillsLine } from './skills';
import { editPress } from './stepEdit';

/** An agent or a step of a factory: its name, the workflow a step is in, where its file is read from, and the skills its own line names. */
export type SkillHolderRow = {
  kind: 'agent' | 'step';
  name: string;
  /** The workflow the step is in; null for an agent. */
  workflow: string | null;
  origin: DefinitionOrigin;
  skills: readonly string[];
  /** The proposals not yet applied that change the file, each with the skills its line would name. */
  asked: readonly SkillsAsked[];
};

/** What a proposal would have one agent or step name, and its own name. */
type SkillsAsked = { proposal: string; skills: readonly string[] };

/** The names a step's `skills:` key holds, as the api serves the key: a list, or the line as written. */
const stepSkills = (value: unknown) => {
  if (Array.isArray(value)) return value.map(String);
  return typeof value === 'string' ? skillList(value) : [];
};

/** An agent of a factory, as the sheet lists it. */
const agentHolder = (agent: AgentList['items'][number]) =>
  ({
    kind: 'agent',
    name: agent.metadata.name,
    workflow: null,
    origin: agent.status.origin,
    skills: skillList(agent.spec.skills ?? ''),
    asked: [],
  }) satisfies SkillHolderRow;

/** The steps of a workflow that have an agent, which alone take skills, as the sheet lists them. */
const stepHolders = (workflow: WorkflowList['items'][number]) =>
  workflow.status.steps
    .filter((step) => step.own !== null)
    .map(
      (step) =>
        ({
          kind: 'step',
          name: step.name,
          workflow: workflow.metadata.name,
          origin: workflow.status.origin,
          skills: stepSkills(workflow.spec.nodes.find((node) => node.name === step.name)?.keys['skills']),
          asked: [],
        }) satisfies SkillHolderRow,
    );

/** The phases a proposal's change is still to come in: one of these is not filed a second time. */
const TO_COME: readonly ProposalPhase[] = ['waiting', 'approved', 'applying'];

/** What is read of a proposed agent's or workflow's spec: the agent's `skills:` line, and each step's file or keys. */
const ProposedSpec = Schema.Struct({
  skills: Schema.optionalKey(Schema.NullOr(Schema.String)),
  nodes: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        name: Schema.String,
        file: Schema.optionalKey(Schema.String),
        keys: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
      }),
    ),
  ),
});

/** The agents and steps a proposed object writes, by key, each with the skills it would name; a line that cannot be read here left out. */
const askedIn = ({ kind, metadata, spec }: Proposal['spec']['objects'][number]) => {
  const read = Option.getOrNull(Schema.decodeUnknownOption(ProposedSpec)(spec));
  if (read === null) return [];
  if (kind === 'Agent') return [{ key: metadata.name, skills: skillList(read.skills ?? '') }];
  if (kind !== 'Workflow') return [];
  return (read.nodes ?? []).flatMap(({ name, file, keys }) => {
    const skills = file === undefined ? stepSkills(keys?.['skills']) : skillsOnFile(file);
    return skills === null ? [] : [{ key: `${metadata.name}/${name}`, skills }];
  });
};

/**
 * What each proposal would have an agent or a step name, by the agent's name or the step's behind its workflow's (`<workflow>/<step>`).
 * @param proposals The proposals, whole.
 */
export const skillsAskedOf = (proposals: readonly Pick<Proposal, 'metadata' | 'spec'>[]) => {
  const asked = new Map<string, SkillsAsked[]>();
  for (const { metadata, spec } of proposals)
    for (const { key, skills } of spec.objects.flatMap(askedIn))
      asked.set(key, [...(asked.get(key) ?? []), { proposal: metadata.name, skills }]);
  return asked;
};

/** The proposals of a factory still to come that change an agent or a workflow, each read whole. */
const comingOf = async (namespace: string) => {
  const { items } = await proposals.list(namespace);
  const coming = items.filter(
    ({ status, spec }) => TO_COME.includes(status.phase) && spec.objects.some(({ kind }) => kind === 'Agent' || kind === 'Workflow'),
  );
  return Promise.all(coming.map(({ metadata }) => proposals.get(namespace, metadata.name)));
};

/**
 * What names one agent or step: an agent's name, a step's behind its workflow's.
 * @param holder The agent or the step.
 */
export const holderKeyOf = (holder: Pick<SkillHolderRow, 'name' | 'workflow'>) =>
  holder.workflow === null ? holder.name : `${holder.workflow}/${holder.name}`;

/**
 * The proposal still to come that gives one agent or step the skill, or takes it back; null where none does.
 * @param holder The agent or the step.
 * @param skill The skill's name.
 */
export const proposalFor = (holder: SkillHolderRow, skill: string) =>
  holder.asked.find(({ skills }) => namesSkill(skills, skill) !== namesSkill(holder.skills, skill))?.proposal ?? null;

/**
 * Every agent and step of a factory, each with the skills its own file names and what the proposals still to come would have it name. Keyed
 * under `['skills']`, so a give reads it again, and polled while it is shown, since another person approves a proposal.
 * @param factory The factory's name.
 */
export const skillHoldersQuery = (factory: string) =>
  queryOptions({
    queryKey: ['skills', 'holders', factory],
    queryFn: async () => {
      const namespace = namespaceOf(factory);
      const [team, flows, coming] = await Promise.all([agents.list(namespace), workflows.list(namespace), comingOf(namespace)]);
      const asked = skillsAskedOf(coming);
      return [...team.map(agentHolder), ...flows.flatMap(stepHolders)].map((holder) => ({
        ...holder,
        asked: holder.origin === 'factory' ? (asked.get(holderKeyOf(holder)) ?? []) : [],
      })) satisfies SkillHolderRow[];
    },
    refetchInterval: () => pace(15_000),
  });

/** What a give did: nothing to change, saved, or filed as the proposal it names, which waits. */
export type SkillGiven = { kind: 'same' } | { kind: 'saved' } | { kind: 'proposed'; proposal: string };

/** The press for a definition of the factory's own, by what the api says of the caller's save. */
const pressOf = (savesApproved: boolean | undefined) => (editPress('factory', savesApproved) === 'propose' ? 'propose' : 'save');

/** Gives a step the skill, or takes it back: its file sent as written but for its `skills:` line. */
async function giveStep(factory: string, workflow: string, step: string, skill: string, given: boolean) {
  const now = await readWorkflow('factory', workflow, { factory });
  const text = now.sources?.find(({ path }) => path === `${step}.md`)?.text;
  if (text === undefined) throw new Error(`${workflow} has no ${step} file: reload the page.`);
  const next = withSkillsLine(text, skill, given);
  if (next === text) return { kind: 'same' } satisfies SkillGiven;
  const press = pressOf(now.savesApproved);
  const { proposal } = await saveStepFile(now, step, next, { press, factory });
  return (press === 'propose' && proposal !== null ? { kind: 'proposed', proposal } : { kind: 'saved' }) satisfies SkillGiven;
}

/** Gives an agent the skill, or takes it back: its spec sent as read but for its `skills:` line. */
async function giveAgent(factory: string, name: string, skill: string, given: boolean) {
  const namespace = namespaceOf(factory);
  const now = await agents.get(namespace, name, { origin: 'factory' });
  const was = skillList(now.spec.skills ?? '');
  const names = skillsWith(was, skill, given);
  if (names === was) return { kind: 'same' } satisfies SkillGiven;
  const spec = { ...now.spec, skills: names.length === 0 ? null : skillLine([...names]) };
  const metadata = { name, resourceVersion: now.metadata.resourceVersion };
  if (pressOf(now.status.savesApproved) === 'save') {
    await agents.save(namespace, name, { metadata, spec });
    return { kind: 'saved' } satisfies SkillGiven;
  }
  const filed = await proposals.create(namespace, { objects: [{ kind: 'Agent', verb: 'update', metadata, spec }], title: `Edit ${name}` });
  return { kind: 'proposed', proposal: filed.metadata.name } satisfies SkillGiven;
}

/**
 * Gives one agent or step of the factory's own the skill, or takes it back. Rejects with the api's refusal in its words, or with why the
 * line cannot be changed here.
 * @param factory The factory's name.
 * @param skill The skill's name, as a line is to spell it.
 * @param holder The agent or the step.
 * @param given Whether it is to name the skill.
 */
export const giveSkill = (factory: string, skill: string, holder: SkillHolderRow, given: boolean) =>
  holder.workflow === null ? giveAgent(factory, holder.name, skill, given) : giveStep(factory, holder.workflow, holder.name, skill, given);
