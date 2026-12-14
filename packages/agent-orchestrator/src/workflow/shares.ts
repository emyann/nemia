/**
 * A step's session's lists cut into the agent's share and the step's own (`shareOf`, proved by contracts/step-shares.contract.ts),
 * and the four lists of a resolved step so cut (`stepSharesOf`): its allow rules, its deny rules, its skills and its MCP servers, each
 * rule with the tool the step's harness groups it under. And what each of the five layers of instructions weighs in words
 * (`layerWordsOf`). Pure.
 */
import type { ShareOf } from '../../contracts/step-shares.contract.ts';
import { rulesOf } from '../harness/harness.ts';
import type { NodeKey, StepSpec } from '../step/step.ts';

/** The words of a list as a line writes it: comma-separated, a blank entry taken out. */
const entriesOf = (text: string | undefined) =>
  (text ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');

/** Each of `xs` once, in order of first appearance: what `shareOf` asks of its lists. */
const onceOf = (xs: readonly string[]) => xs.filter((x, i) => !xs.slice(0, i).includes(x));

/**
 * One list a session runs with, cut into the agent's share and the step's: a step with no agent owns every line; a step with an agent
 * whose file writes none has none; one whose line adds to the agent's owns the lines the agent lacks, and one whose line replaces it, its
 * whole list.
 * @param read The list as the resolved step carries it, whether the step's file writes its key, the agent's own list, and whether a line
 * adds.
 * @public
 */
export const shareOf: ShareOf = (read) => {
  if (read.agent === null) return { agent: null, step: read.resolved };
  const agent = read.agent;
  if (!read.ownWrites) return { agent, step: [] };
  if (!read.adds) return { agent, step: read.resolved };
  return { agent, step: read.resolved.filter((x) => !agent.includes(x)) };
};

/** A fence rule and the tool its harness groups it under; a harness with no rules groups none. */
type RuleRow = {
  readonly rule: string;
  readonly verdict: 'allow' | 'deny';
  readonly tool: string;
  readonly kind: 'scoped' | 'whole' | 'server';
  readonly scope: string | null;
};

/** What one side of a step gives, as the resolved step reads: skills' names, servers' names and its rules. */
export type StepShareRead = { readonly skills: readonly string[]; readonly mcp: readonly string[]; readonly rules: readonly RuleRow[] };

/** What an agent's own file gives of a session's lists, as the agent was read: its skills and servers, and its keys as text. */
export type AgentGives = {
  readonly skills?: readonly string[] | undefined;
  readonly mcp?: readonly string[] | undefined;
  readonly keys: Readonly<Partial<Record<string, string>>>;
};

/**
 * The skills and servers a step's session runs with, and the agent's own among them: from the agent's file where it read, else what the
 * resolved step tells apart — the skills its own line adds, the servers its own `mcp` line names.
 * @param step The resolved step.
 * @param agent What the step's agent's own file gives, undefined where it did not read.
 */
function listsOf(step: StepSpec, agent?: AgentGives) {
  const skills = step.agent?.skills ?? step.skills;
  const mcp = step.agent?.mcp ?? step.mcp;
  const without = (all: readonly string[] | undefined, own: readonly string[]) => (all ?? []).filter((x) => !own.includes(x));
  return {
    skills,
    mcp,
    agentSkills: agent?.skills ?? without(skills, step.agent?.addedSkills ?? []),
    agentMcp: agent?.mcp ?? without(mcp, step.mcp ?? []),
  };
}

/**
 * The agent's share and the step's own of step `step`'s skills, MCP servers and rules, read off the resolved step: the keys its file
 * writes (`StepAgent.keys`), what its agent's own file gives (`agent`), the denies it gave the step (`agentDenies`), and its harness's
 * grouping of a rule (`toolOf`, none where the harness declares no rules). A step with no agent has no agent's share. A step's
 * allow line replaces its agent's list, so its share is the whole of it, and the agent's the agent's whole: the two do not add up.
 * @param step The resolved step.
 * @param agent What the step's agent's own file gives, undefined where the step has no agent or its agent did not read: its allow rules,
 * which the resolved step does not keep once the step writes its own, and its skills and servers (`listsOf`).
 */
export function stepSharesOf(step: StepSpec, agent?: AgentGives) {
  const named = step.agent ?? null;
  const rules = rulesOf(step.harness);
  const toolOf = rules?.toolOf;
  const ruleKeys = rules?.ruleLists;
  const cut = (key: NodeKey, resolved: readonly string[] | undefined, adds: boolean, given: readonly string[]) => {
    const ownWrites = named?.keys.includes(key) ?? false;
    return shareOf({
      resolved: onceOf(resolved ?? []),
      ownWrites,
      agent: named === null ? null : ownWrites ? given : (resolved ?? []),
      adds,
    });
  };
  const nothing = shareOf({ resolved: [], ownWrites: false, agent: named === null ? null : [], adds: true });
  const allow = ruleKeys === undefined ? nothing : cut(ruleKeys.allow, step[ruleKeys.allow], false, entriesOf(agent?.keys[ruleKeys.allow]));
  const deny =
    ruleKeys === undefined
      ? nothing
      : cut(ruleKeys.deny, step[ruleKeys.deny], true, named?.agentDenies ?? entriesOf(agent?.keys[ruleKeys.deny]));
  const lists = listsOf(step, agent);
  const skills = cut('skills', lists.skills, true, lists.agentSkills);
  const mcp = cut('mcp', lists.mcp, true, lists.agentMcp);
  const rows = (verdict: 'allow' | 'deny', rules: readonly string[]) =>
    rules.map((rule) => ({ rule, verdict, ...(toolOf?.(rule) ?? { tool: rule, kind: 'whole' as const, scope: null }) }) satisfies RuleRow);
  const side = (pick: 'agent' | 'step') =>
    ({
      skills: (pick === 'agent' ? skills.agent : skills.step) ?? [],
      mcp: (pick === 'agent' ? mcp.agent : mcp.step) ?? [],
      rules: [
        ...rows('allow', (pick === 'agent' ? allow.agent : allow.step) ?? []),
        ...rows('deny', (pick === 'agent' ? deny.agent : deny.step) ?? []),
      ],
    }) satisfies StepShareRead;
  return { agent: named === null ? null : side('agent'), step: side('step') };
}

/** How many words a layer's text holds: none for an absent one. */
const wordsIn = (text: string | null) => (text === null ? 0 : text.split(/\s+/).filter((word) => word !== '').length);

/**
 * The size in words of each of the five layers of instructions, in the order a person reads them: the agent's, the person's custom
 * ones, the folder's files (null: the harness reads them itself), the factory's and the step's policy. An absent layer has none.
 * @param layers The layers' texts, as a run would be told them.
 */
export function layerWordsOf(layers: { instructions: string | null; custom: string | null; factory: string | null; policy: string }) {
  return [
    { layer: 'instructions', words: wordsIn(layers.instructions) },
    { layer: 'custom', words: wordsIn(layers.custom) },
    { layer: 'folder', words: null },
    { layer: 'factory', words: wordsIn(layers.factory) },
    { layer: 'policy', words: wordsIn(layers.policy) },
  ] as const;
}
