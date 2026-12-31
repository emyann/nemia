/**
 * One step file, read and written: `parseWorkflow` reads its frontmatter into a `StepSpec` through each key's reader, and
 * `renderStep` writes one back, the parser run backwards; `loopOf` and `roundsOf` read the one edge that points backwards.
 */
import {
  AGENTS_FOLDER,
  DEFAULT_ROUNDS,
  isStepKey,
  NODE_KIND_KEYS,
  NODE_KINDS,
  gathered,
  refuse,
  REFUSED,
  splitFrontmatter,
  NODE_KEYS,
  type FileCause,
  type Gathered,
  type HarnessPassed,
  type RouteEval,
  type StepAgent,
  type NodeKey,
  type StepOutput,
  type StepSpec,
  WorkflowError,
} from '../step/step.ts';
import { MAP_KEYS, readFrontmatter, renderFrontmatter, type FrontmatterEntry, type FrontmatterPair } from '../frontmatter/frontmatter.ts';
import { nearTo } from '../near/near.ts';
import { routeOf, routesFrom, routeWritten, routesOf, routesWritten, routingOf } from '../route/index.ts';
import { nodeKeysRefusal } from './node-keys.ts';
import type { NodeKind } from 'objects';
import { checkFailurePolicyOf, checkFailurePolicyWritten, checksOf, checksWritten, waitChecksOf } from '../check/index.ts';
import { DEFAULT_HARNESS, declarationOf, fenceKeyOf, isRemoteHarness, remoteRefusal } from '../harness/harness.ts';
import {
  budgetOf,
  checkOf,
  commandRunOf,
  bareSkillOf,
  composedRefusal,
  ONE_BARE_NAME,
  sameBareIn,
  serversRefusal,
  contextOf,
  contextText,
  countOf,
  denialsOf,
  memoryOf,
  checkMemoryOf,
  memoryRequestOf,
  gateDraftOf,
  gateOf,
  harnessOf,
  outputOf,
  remoteOf,
  codeModeOf,
  tracingOf,
  rulesOf,
  serverNamesOf,
  skillNamesOf,
  writableNamesOf,
  readsNamesOf,
  slotOf,
  triggerRuleOf,
  toolsOf,
  wordOf,
  placeNamed,
  placeRequired,
} from '../keys/index.ts';
import {
  codexModeWritten,
  codexSandboxNamed,
  refuseFenceBlock,
  fencedPairs,
  FORMER_KEYS,
  formerKeyWritten,
  placeSpelled,
  readKeys,
  type Spelled,
  type FenceBlock,
} from '../former/former.ts';
import { envDrafted, withVariables } from './step-env.ts';
import type { Agent, Agents, SkillsFound } from '../agents/agents.ts';
import { headedLayers } from './layers.ts';
import { tallyOf } from '../tally/tally.ts';
import { mergedOutput, viewsNamed, withViews } from '../keys/index.ts';
import { addedSkillsRefusal, agentDeniesOf, deniesWith, fenceRefusal, offerRefusal, ownDenies, refuseUnwritable } from './fence.ts';

/** A factory's `rules` as a step on `harness` is told them, trimmed: none for blank rules, and none on a remote agent. */
const rulesTold = (rules: string | undefined, harness: string | undefined) =>
  isRemoteHarness(harness?.trim()) ? undefined : rules?.trim() || undefined;

/**
 * The words a step is told above its own note, each kept apart on the frozen step: its agent's instructions, the person's custom
 * instructions for the agent, and the factory's rules as `rulesTold` gives them. A layer that says nothing has no key.
 */
const wordsAbove = (agent: Agent, factoryRules: string | undefined) => ({
  ...(agent.body && { instructions: agent.body }),
  ...(agent.customInstructions && { customInstructions: agent.customInstructions }),
  ...(factoryRules && { factoryRules }),
});

/** A node with no agent: its own note is its brief, and it has no skills or servers to add to. */
function agentless(
  name: string,
  { meta, spelled, fenced }: { meta: Partial<Record<NodeKey, string>>; spelled: Spelled; fenced: FenceBlock | undefined },
  own: string,
  read: ((file: string) => string | undefined) | undefined,
  gather: Gathered,
) {
  refuseFenceBlock(name, fenced, meta.harness);
  bodiedOrSessionless(name, own, meta);
  const step = withVariables(
    {
      ...stepFrom(name, codexSandboxNamed(name, meta, meta.harness), own, read, spelled, undefined, gather),
      ...passedOf(fenced),
    },
    meta.env,
    gather,
  );
  if (meta.skills !== undefined)
    refuse({
      reason: 'FieldValueInvalid',
      field: 'skills',
      message: `${name}: \`skills: ${meta.skills}\` adds skills to the step's agent, and this step has none. Name one — \`agent: <name>\` — whose skills these add to, or delete the line.`,
    });
  if (meta.mcp !== undefined) refuse({ reason: 'FieldValueInvalid', field: 'mcp', message: agentlessServers(name, meta.mcp) });
  refuseUnwritable(step, undefined);
  return step satisfies StepSpec;
}

/**
 * One step, from its file's text.
 *
 * `read` answers for a file beside the step — the folder's, relative to it — or `undefined` when there
 * is none. Only `output:` names one, and a step parsed without a folder cannot have it read.
 *
 * `agents` are the agents `agent:` may name (`loadAgents`). A step that names one is resolved here, once: each role key the agent sets is
 * the step's unless the step sets it too — the fence under either name, `permissionMode:` or `sandbox:`, as one key, so a step with a fence
 * of its own is given neither of its agent's; a fence key the step sets may only narrow its agent's (`fenceRefusal`), but for
 * `disallowedTools:`, which adds to its agent's: the session is refused the step's own rules, then each of the agent's they do not cover
 * (`deniesWith`, `StepAgent.agentDenies`). What the step is told is the agent's instructions, then a person's custom instructions for it
 * (`Agent.customInstructions`), then the step's own note, each under the heading of its layer's number and owner (`headedLayers`) — the
 * agent's alone when the step has none. Custom instructions are words and set no key. The step's own lines are read against the harness it
 * runs on, its agent's where it names none, before the two are merged: a step's `permissionMode:` on codex is its own `sandbox:`. A schema
 * the agent's `output:` names is read beside the agent, and one the step names beside the step; the step's output is both, merged
 * (`mergedOutput`), each field with one owner, and a field both declare is refused naming it and both declarers. Everything downstream of
 * the parser sees the resolved step; `agent` on it says what was the step's own.
 *
 * `hired` is the agent a factory hires into a step (`Hire`): a step whose file names no agent is resolved with it exactly as if its file
 * said `agent: <name>`. A step whose file names its own agent and is hired one too is refused, naming both (`attachedAgent`).
 *
 * `rules` are the rules of the factory the step is loaded in, told between the custom instructions and the step's own note and kept on
 * the step's agent (`StepAgent.factoryRules`): words too, which set no key. A step with no agent is not told them, nor one on a remote
 * agent, whose brief leaves the machine.
 *
 * A file that says no `place:` is refused before any line is judged against its agent (`placeRequired`): no agent gives a step its place.
 * A command node (`run:`) takes none of its agent's keys or words (`commandNode`): the agent is only the caller it acts as.
 * @param name The step's name, said in a refusal.
 * @param text The step file's text.
 * @param read Answers for a file beside the step, relative to its folder, or undefined where there is none; left out, none is read.
 * @param agents The agents a step's `agent:` line, or a hire, is read from; left out, none is.
 * @param skills The skills found in each place, which an agent's or a step's skill is looked up in.
 * @param hired The agent a factory hires into the step; undefined for none.
 * @param rules The factory's rules told to the step's agent; undefined for none.
 */
export function parseWorkflow(
  name: string,
  text: string,
  read?: (file: string) => string | undefined,
  agents?: Agents,
  skills?: SkillsFound,
  hired?: Hire,
  rules?: string,
) {
  const gather = gathered();
  try {
    const step = readStep(gather, name, text, read, agents, skills, hired, rules);
    gather.refused();
    return step;
  } catch (err) {
    if (err instanceof WorkflowError) gather.refused(err.causes);
    gather.refused();
    throw err;
  }
}

/** `parseWorkflow`'s reading, each line and each key's reader under `gather`, which collects what they refuse. */
function readStep(
  gather: Gathered,
  name: string,
  text: string,
  read: ((file: string) => string | undefined) | undefined,
  agents: Agents | undefined,
  skills: SkillsFound | undefined,
  hired: Hire | undefined,
  rules: string | undefined,
) {
  const { block, body: own } = splitFrontmatter(name, text);
  let {
    meta: { agent: written, ...meta },
    spelled,
    block: fenced,
  } = block === null
    ? { meta: {} as Partial<Record<NodeKey, string>>, spelled: {}, block: undefined }
    : readKeys<NodeKey>(
        name,
        block,
        (key, entries) => (isStepKey(key) || key === 'workspace' ? undefined : keyRefused(name, key, entries)),
        MAP_KEYS,
        gather,
      );
  meta = placeSpelled(name, meta);
  if (Object.hasOwn(meta, 'workspace'))
    refuse({ reason: 'FieldValueNotSupported', field: 'workspace', message: unknownKey(name, 'workspace') });
  const kind = kindOf(name, meta.kind);
  kindRefusal(name, kind, [...Object.keys(meta), ...(written === undefined ? [] : ['agent'])]);
  placedOrWaits(name, meta);
  const attached = attachedAgent(name, written, hired);
  if (attached === undefined) return agentless(name, { meta, spelled, fenced }, own, read, gather);
  const agent = agentOf(name, attached, agents, hired);
  if (kind === 'command') return commandNode(name, { meta, spelled, fenced }, own, read, agent.name, gather);
  refuseFenceBlock(name, fenced, meta.harness, agent.keys.harness);
  meta = codexSandboxNamed(name, meta, meta.harness ?? agent.keys.harness);
  const inherited = fenceOf(meta) === undefined ? agent.keys : withoutFence(agent.keys);
  const factoryRules = rulesTold(rules, meta.harness ?? agent.keys.harness);
  const body = headedLayers([
    ['instructions', agent.body],
    ['custom', agent.customInstructions],
    ['factory', factoryRules],
    ['policy', own],
  ]);
  if (!body)
    refuse({
      reason: 'FieldValueRequired',
      field: 'body',
      message: `${name}: the body is empty, and so is ${AGENTS_FOLDER}/${agent.name}.md's — a step with nothing to say is not a step. Write what the agent is told in its file, or this step's own note below its frontmatter.`,
    });
  const output = joinedOutput(name, agent, meta, read);
  const resolved = { ...inherited, ...meta };
  delete resolved.output;
  for (const key of ['view', 'gateView'] as const) if (meta[key] === undefined) delete resolved[key];
  const over = stepFrom(name, resolved, body, read, spelled, output, gather);
  const { step: fencedStep, agentDenies } = withAgentDenies(name, over, meta, agent, fenced);
  const step = withVariables(fencedStep, meta.env, gather);
  agentStepRefusal(name, agent, meta, step, skills);
  refuseUnwritable(step, agent.name);
  const added = step.skills?.filter((skill) => !agent.skills?.includes(skill));
  const sessionSkills = [...(agent.skills ?? []), ...(added ?? [])];
  oneBareName(name, agent, sessionSkills);
  const keys = NODE_KEYS.filter((key) => Object.hasOwn(meta, key));
  return {
    ...step,
    agent: {
      name: agent.name,
      ...ownPassedOf(fenced),
      keys,
      body: own,
      given: givenBy(name, keys, step),
      ...wordsAbove(agent, factoryRules),
      ...(sessionSkills.length && { skills: sessionSkills }),
      ...(added && { addedSkills: added }),
      ...(agentDenies && { agentDenies }),
      ...(agent.harnessPrompt !== undefined && { harnessPrompt: agent.harnessPrompt }),
      mcp: sessionServers(agent, step),
    },
  } satisfies StepSpec as StepSpec;
}

/**
 * The keys a step's agent gave it, each as it would be written: every key the step has that its own file did not write, but `agent`.
 * @param name The step's name.
 * @param keys The keys its own file wrote.
 * @param step The step as resolved over its agent.
 */
const givenBy = (name: string, keys: readonly NodeKey[], step: StepSpec) =>
  Object.fromEntries(
    NODE_KEYS.flatMap((key) => {
      const value = key === 'agent' || keys.includes(key) ? undefined : writtenValue(name, key, step[key]);
      return value === undefined ? [] : [[key, value]];
    }),
  ) satisfies Partial<Record<NodeKey, string>>;

/**
 * The output of a step with an agent: its agent's schema and views, read beside the agent, and its own, read beside the step, merged.
 * @param name The step's name, which a refusal starts with.
 * @param agent The step's agent.
 * @param meta The step's own keys.
 * @param read How a file beside the step is read.
 */
const joinedOutput = (
  name: string,
  agent: Agent,
  meta: Partial<Record<NodeKey, string>>,
  read: ((file: string) => string | undefined) | undefined,
) =>
  mergedOutput(name, agent.name, outputOf(name, agent.keys.output, agent.read), outputOf(name, meta.output, read), {
    agent: viewsNamed(name, agent.keys, agent.read),
    step: viewsNamed(name, meta, read),
  });

/**
 * A command node (`run:`) read from its own lines alone: it runs no session, so none of its agent's keys is laid over it — no harness,
 * model, fence, skills, servers or `output:` fields of the agent's, which would judge its exit as a session's closeout. The agent is the
 * caller it acts as, under its try's token, and nothing else.
 * @param name The node's name.
 * @param lines The node's own frontmatter: its lines, how each key was spelled, and the fence block it writes, if any.
 * @param own The node's own body below its frontmatter.
 * @param read How a file beside the node is read: its own `output:` schema.
 * @param agent The name of the agent it acts as.
 */
function commandNode(
  name: string,
  lines: { meta: Partial<Record<NodeKey, string>>; spelled: Spelled; fenced: FenceBlock | undefined },
  own: string,
  read: ((file: string) => string | undefined) | undefined,
  agent: string,
  gather: Gathered,
) {
  const { meta, spelled, fenced } = lines;
  refuseFenceBlock(name, fenced, meta.harness);
  if (fenced?.passed !== undefined)
    refuse({
      reason: 'FieldValueInvalid',
      field: 'run',
      message: `${name}: \`${fenced.harness}: { env, options }\` passes variables and flags to a session, and a command node (\`run:\`) runs none. Delete them, or make the node a step with an agent.`,
    });
  const step = withVariables(stepFrom(name, meta, own, read, spelled, undefined, gather), meta.env, gather);
  refuseUnwritable(step, undefined);
  const keys = NODE_KEYS.filter((key) => Object.hasOwn(meta, key));
  return { ...step, agent: { name: agent, keys, body: own, given: {} } } satisfies StepSpec as StepSpec;
}

/**
 * Step `step`, read from its own lines `own` over its agent `agent`'s, with what its session is refused: where its own file writes a
 * `disallowedTools:` line and its agent denies anything, its own rules then each of the agent's they do not cover (`deniesWith`), and
 * the agent's apart, which the step's provenance keeps (`StepAgent.agentDenies`). Any other step as it was read, with none apart.
 */
function withAgentDenies(
  name: string,
  step: StepSpec,
  own: Partial<Record<NodeKey, string>>,
  agent: Agent,
  fenced: FenceBlock | undefined,
) {
  const agentDenies = own.disallowedTools === undefined ? [] : agentDeniesOf(agent);
  refuseStrandedPassed(name, step, agent);
  const withPassed = { ...step, ...passedOf({ passed: passedOver(agent.passed, fenced?.passed) }) };
  if (!agentDenies.length) return { step: withPassed };
  return { step: { ...withPassed, disallowedTools: deniesWith(step.disallowedTools ?? [], agentDenies) }, agentDenies };
}

/**
 * Refuses step `step` whose agent `agent` passes variables or flags through its harness's block where the step runs on another
 * harness, or on a remote one: the runtime files them for the agent's harness alone, so they would be written and never reach a session.
 * @param name The step's name.
 * @param step The step, resolved over its agent.
 * @param agent The agent it acts as.
 */
function refuseStrandedPassed(name: string, step: StepSpec, agent: Agent) {
  if (agent.passed === undefined) return;
  const own = agent.keys.harness ?? DEFAULT_HARNESS;
  const runs = step.harness ?? DEFAULT_HARNESS;
  if (runs !== own || isRemoteHarness(runs))
    refuse({
      reason: 'FieldValueInvalid',
      field: 'env',
      message: `${name}: ${AGENTS_FOLDER}/${agent.name}.md passes \`env\` or \`options\` through its \`${own}:\` block, and the step runs on ${runs}, which would never receive them. Run the step on ${own}, or delete the block's \`env\` and \`options\` from the agent's file.`,
    });
}

/** `passed` as a step's field, or nothing where it passes nothing. */
const passedOf = (held: { passed?: HarnessPassed } | undefined) => (held?.passed === undefined ? {} : { passed: held.passed });

/** `passed`, the step's own, as its agent's provenance holds it (`StepAgent.ownPassed`), or nothing where it passes nothing. */
const ownPassedOf = (fenced: FenceBlock | undefined) => (fenced?.passed === undefined ? {} : { ownPassed: fenced.passed });

/**
 * Refuses step `name` whose session would hold two skills of one bare name (`sameBareIn`) among `skills`, its agent `agent`'s then those
 * its own line adds: the refusal names the step, both skills and whose line each is on.
 */
function oneBareName(name: string, agent: Agent, skills: readonly string[]) {
  const same = sameBareIn(skills);
  if (!same) return;
  const [first, second] = same.map(
    (skill) =>
      `\`${skill}\`, on ${agent.skills?.includes(skill) ? `${AGENTS_FOLDER}/${agent.name}.md's \`skills:\`` : "this step's `skills:`"}`,
  );
  refuse({
    reason: 'FieldValueDuplicate',
    field: 'skills',
    message: `${name}: its session would be given ${first}, and ${second}: two skills named \`${bareSkillOf(same[1])}\`. ${ONE_BARE_NAME} Keep one of them here, and give the other to another step.`,
  });
}

/** The refusal of an `mcp:` line, written as `line`, on step `name`, which has no agent whose servers it would add to. */
const agentlessServers = (name: string, line: string) =>
  `${name}: \`mcp: ${line}\` adds MCP servers to the step's agent's, and this step has none. Name one — \`agent: <name>\` — whose servers these add to, or delete the line.`;

/** The MCP servers a session of `step` loads: those its agent `agent` names, then those the step's own `mcp:` line adds, each once. */
const sessionServers = (agent: Agent, step: StepSpec) => [...new Set([...(agent.mcp ?? []), ...(step.mcp ?? [])])];

/**
 * Refuses step `name`, resolved as `step` from its own lines `own` and its agent `agent`: a fence key that would widen the agent's
 * (`fenceRefusal`), a composition the harness cannot take (`composedRefusal`, `serversRefusal`), and, given the places' `skills`, a
 * skill none of them has.
 * The servers are asked of the agent's line, then of the step's own (`mcp:`).
 * Each is asked of the agent's skills, then of those the step adds (`skills:`), the step's own fence for them asked by
 * `addedSkillsRefusal`: a skill the agent's fence cannot load.
 */
function agentStepRefusal(
  name: string,
  agent: Agent,
  own: Partial<Record<NodeKey, string>>,
  step: StepSpec,
  skills: SkillsFound | undefined,
) {
  const unofferedWhy = offerRefusal(name, agent, own);
  if (unofferedWhy !== undefined) refuse({ reason: 'FieldValueInvalid', field: unofferedWhy.key, message: unofferedWhy.message });
  const loosened = fenceRefusal(name, agent, own, step);
  if (loosened !== undefined) refuse({ reason: 'FieldValueInvalid', field: loosened.key, message: loosened.message });
  const by = `${name}: \`agent: ${agent.name}\``;
  const composed =
    composedRefusal(by, agent.skills, agent.harnessPrompt, step) ??
    serversRefusal(by, agent.mcp, step) ??
    serversRefusal(name, step.mcp, step);
  if (composed !== undefined) refuse({ reason: 'FieldValueInvalid', field: composed.key, message: composed.message });
  if (skills) for (const skill of agent.skills ?? []) skillAt(name, agent.name, skill, skills);
  if (own.skills === undefined || !step.skills) return;
  const unloadable = addedSkillsRefusal(name, agent, own.skills, step.skills, step);
  if (unloadable !== undefined) refuse({ reason: 'FieldValueInvalid', field: 'skills', message: unloadable });
  const added = composedRefusal(name, step.skills, undefined, step);
  if (added !== undefined) refuse({ reason: 'FieldValueInvalid', field: added.key, message: added.message });
  const line = `${name}: \`skills: ${own.skills}\``;
  if (skills) for (const skill of step.skills) foundSkill(`${line} adds the skill \`${skill}\``, "this step's", skill, skills);
}

/**
 * The folder of the skill `skill` that step `step`'s agent names, or why not: none of the places has it, or two of one repository do.
 * @param step The step's name, said in the refusal.
 * @param agent The agent's name.
 * @param skill The skill's name.
 * @param skills The skills found in each place.
 */
export function skillAt(step: string, agent: string, skill: string, skills: SkillsFound) {
  return foundSkill(`${step}: \`agent: ${agent}\` gives the skill \`${skill}\``, "the agent's", skill, skills);
}

/**
 * The folder of the skill `skill`, or why not, after `named`, which says who gives it: none of the places has it — and the fix takes it off
 * `whose` `skills:` line — or two of one repository do.
 */
function foundSkill(named: string, whose: string, skill: string, skills: SkillsFound) {
  const found = skills.at.get(skill);
  if (found instanceof WorkflowError)
    refuse({ reason: found.causes[0].reason, field: 'skills', message: `${named}, which cannot be used — ${found.message}` });
  if (found !== undefined) return found;
  return refuse({
    reason: 'FieldValueNotFound',
    field: 'skills',
    message: `${named}, and no skills folder has it — looked in ${skills.looked.join(', ')}. A skill is a folder holding a SKILL.md: write skills/${skill}/SKILL.md beside ${AGENTS_FOLDER}/, or take \`${skill}\` off ${whose} \`skills:\`.`,
  });
}

/** The fence a step's lines write, under either name: Claude Code's permission mode or Codex's sandbox. */
const fenceOf = (keys: Partial<Record<string, string>>) => keys.sandbox ?? keys.permissionMode;

/** An agent's keys with neither fence, for a step that writes its own. */
function withoutFence<T extends Partial<Record<string, string>>>(keys: T) {
  const { permissionMode: _mode, sandbox: _sandbox, ...rest } = keys;
  return rest as T;
}

/**
 * An agent a factory hires into a step (`nemia apply -f hire.yaml -n <factory>`): the agent's name, the factory's, and the
 * step as the hire names it,
 * `<workflow>/<step>`.
 */
export type Hire = { agent: string; factory: string; step: string };

/** The agent a step is resolved with: its file's `agent:`, else the one a factory hires into it. Refused: both, naming each. */
function attachedAgent(step: string, written: string | undefined, hired: Hire | undefined) {
  if (written !== undefined && hired !== undefined)
    refuse({
      reason: 'FieldValueInvalid',
      field: 'agent',
      message: `${step}: \`agent: ${written}\` fills this step in every factory, and the factory ${hired.factory} hires ${hired.agent} into it too. Take the hire back — nemia delete hires/${hired.step.replace('/', '.')} -n ${hired.factory} — or delete the step's \`agent:\` line. Nothing was started.`,
    });
  return written ?? hired?.agent;
}

/**
 * The agent `agent:` names — or, for a step whose file names none, the one its factory hires (`hired`) — or why not: one there is not,
 * listing those there are, or one whose file is refused, in its words.
 */
function agentOf(step: string, name: string, agents: Agents | undefined, hired?: Hire) {
  const found = agents?.get(name);
  const named = hired ? `the factory ${hired.factory} hires \`${name}\` into it, and its` : `\`agent: ${name}\` names an agent whose`;
  if (found instanceof WorkflowError)
    refuse({ reason: 'FieldValueInvalid', field: 'agent', message: `${step}: ${named} file is refused — ${found.message}` });
  if (found !== undefined) return found;
  const there = [...(agents?.keys() ?? [])].sort();
  return refuse({
    reason: 'FieldValueNotFound',
    field: 'agent',
    message: notAnAgent(step, name, there, hired),
    ...(hired === undefined && { about: { of: 'value', word: name, near: nearTo(name, there) } }),
  });
}

/** Why `name` is not an agent of `step`, among the agents `there` are: named by its `agent:` line, or by the factory that `hired` it. */
function notAnAgent(step: string, name: string, there: readonly string[], hired: Hire | undefined) {
  const missing = hired ? `the factory ${hired.factory} hires \`${name}\` into it, which` : `\`agent: ${name}\``;
  const instead = hired ? `hire one — nemia apply -f hire.yaml -n ${hired.factory}` : undefined;
  return (
    `${step}: ${missing} is not an agent here. ` +
    (there.length
      ? `The agents are: ${there.join(', ')} — ${instead ?? 'name one'}, or write ${AGENTS_FOLDER}/${name}.md beside them.`
      : `There are none: an agent is a file in ${AGENTS_FOLDER}/, beside the workflow's folder — write ${AGENTS_FOLDER}/${name}.md, or ${instead ?? 'delete the line'}.`)
  );
}

/**
 * `kind:`, what a node is: one of `NODE_KINDS`, or undefined where its file says none (`nodeKeysRefusal` refuses that). An agent's own
 * keys, read through `stepFrom` as a step's, say none and read as a step.
 * @param name The node's name, which a refusal names.
 * @param written The text of its `kind:` line, or undefined where it has none.
 */
function kindOf(name: string, written: string | undefined) {
  const kind = written?.trim();
  if (kind === undefined) return undefined;
  const found = NODE_KINDS.find((k) => k === kind);
  if (found === undefined)
    refuse({
      reason: 'FieldValueNotSupported',
      field: 'kind',
      message: `${name}: \`kind: ${kind}\` is no kind of node. Write one of ${NODE_KINDS.join(', ')}.`,
      about: { of: 'value', word: kind, near: nearTo(kind, NODE_KINDS) },
    });
  return found satisfies NodeKind | undefined;
}

/** The key each kind of node needs, which says what it does. */
const KIND_NEEDS: Readonly<Partial<Record<NodeKind, readonly NodeKey[]>>> = {
  condition: ['routes', 'route'],
  workflow: ['workflow'],
  command: ['run'],
  wait: ['waitsFor'],
  join: ['after'],
};

/**
 * Refuses a node file whose keys its kind does not take (`nodeKeysRefusal`: one table, `NODE_KIND_KEYS`), one with no `kind:`, and one
 * that lacks the key its kind needs. Read before any value is judged.
 * @param name The node's name, which a refusal names.
 * @param kind The node's kind, or undefined where its file says none.
 * @param keys The keys its file writes.
 */
function kindRefusal(name: string, kind: NodeKind | undefined, keys: readonly string[]) {
  const judged = nodeKeysRefusal(NODE_KIND_KEYS, kind, keys);
  if (judged.kind === 'unkinded')
    refuse({
      reason: 'FieldValueRequired',
      field: 'kind',
      message: `${name}: the file says no \`kind:\`, and a node says what it is. Add \`kind: ${NODE_KINDS.join('`, `kind: ')}\` as the first line of its frontmatter.`,
    });
  if (judged.kind === 'refused') {
    refuse({
      reason: judged.takenBy.length ? 'FieldValueInvalid' : 'FieldValueNotSupported',
      field: judged.key,
      message: judged.takenBy.length
        ? `${name}: \`${judged.key}:\` is a key of ${judged.takenBy.join(', ')} nodes, and this node is \`kind: ${kind}\`. Delete the line, or change the node's \`kind:\`.`
        : `${name}: \`${judged.key}:\` is a key no node takes. Delete the line.`,
    });
  }
  const needed = kind === undefined ? undefined : KIND_NEEDS[kind]?.find((key) => !keys.includes(key));
  if (needed !== undefined)
    refuse({
      reason: 'FieldValueRequired',
      field: needed,
      message: `${name}: a \`kind: ${kind}\` node says \`${needed}:\`, and this one has none. Add the line, or change the node's \`kind:\`.`,
    });
}

/** A step's `place:` as its file says it, which a wait node and a join need not: each works in no place of its own (`placeRequired`). */
function placedOrWaits(name: string, meta: Partial<Record<NodeKey, string>>) {
  if (meta.kind !== 'wait' && meta.kind !== 'join') placeRequired(name, meta.place);
}

/**
 * A step with no agent has something to say. A wait node, a join and a command node run no session, so they have nothing: what a command
 * node lacks here is its agent, which the folder's read refuses in those words (`validateCommands`).
 */
function bodiedOrSessionless(name: string, own: string, meta: Partial<Record<NodeKey, string>>) {
  if (!own && meta.kind !== 'wait' && meta.kind !== 'join' && meta.kind !== 'command')
    throw new WorkflowError([
      { reason: 'FieldValueRequired', field: 'body', message: `${name}: the body is empty — a step with nothing to say is not a step` },
    ]);
}

/**
 * `waitsFor:`, the conditions a wait node waits on, as a list of names.
 * @param name The step's name, which a refusal starts with.
 * @param meta The step's keys as written.
 */
function waitsOf(name: string, meta: Partial<Record<NodeKey, string>>) {
  if (meta.waitsFor === undefined) return undefined;
  return meta.waitsFor
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean);
}

/**
 * A step from its keys as written and its body: each value read into the form the run uses, or refused in `name`'s words. `spelled` names a
 * key read under a former name (`FORMER_KEYS`) by that name, so a refusal quotes the line as the file has it. `resume: x` adds `x` to
 * `after`. `merged` is the output `parseWorkflow` resolved from a step and its agent, read in place of `meta.output`. Refused:
 * `model: inherit`, what Claude Code's `/agents` wizard writes for the parent's model, since a step's session has no parent.
 * @param name The step's name, said in a refusal.
 * @param meta The step's keys as written.
 * @param body The step file's body.
 * @param read Answers for a file beside the step, relative to its folder, or undefined where there is none; left out, none is read.
 * @param spelled Each key read under a former name, by that name.
 * @param merged The output resolved from the step and its agent; undefined to read `meta.output`.
 * @param gather Where the problems of each key's reader are kept, the key left unset and the rest read on; none, and the first is thrown.
 */
export function stepFrom(
  name: string,
  meta: Partial<Record<NodeKey, string>>,
  body: string,
  read: ((file: string) => string | undefined) | undefined,
  spelled: Spelled = {},
  merged?: StepOutput,
  gather?: Gathered,
) {
  const after = (meta.after ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (meta.resume && !after.includes(meta.resume)) after.push(meta.resume);
  const g = <T>(judge: () => T) => (gather === undefined ? judge() : (gather.run(judge) as T));
  const waits = g(() => waitsOf(name, meta));
  const harness = g(() => harnessOf(name, meta.harness));
  if (harness !== undefined && isRemoteHarness(harness)) g(() => remoteRefusal(name, meta, harness));
  const output = merged ?? g(() => withViews(name, outputOf(name, meta.output, read), viewsNamed(name, meta, read), 'step'));
  if (meta.model?.trim() === 'inherit') {
    g(() =>
      refuse({
        reason: 'FieldValueInvalid',
        field: 'model',
        message: `${name}: \`model: inherit\` is Claude Code's word for a subagent that runs on the model of the conversation that called it, and a step's session is called by no conversation: it would be started as \`--model inherit\`. Delete the line for the harness's own default, or name the id of a model its harness lists: \`model: <id>\`.`,
      }),
    );
  }
  return {
    name,
    kind: g(() => kindOf(name, meta.kind) ?? 'step'),
    after,
    triggerRule: g(() => triggerRuleOf(name, meta.triggerRule)),
    resume: meta.resume,
    place: g(() => placeNamed(name, meta.place)),
    writable: g(() => writableNamesOf(name, meta.writable)),
    reads: g(() => readsNamesOf(name, meta.reads)),
    slot: g(() => slotOf(name, meta.slot)),
    body,
    skills: g(() => skillNamesOf(name, meta.skills)),
    mcp: g(() => serverNamesOf(name, meta.mcp)),
    harness,
    model: meta.model,
    effort: g(() => wordOf(name, 'effort', meta.effort, harness)),
    context: g(() => contextOf(name, meta.context)),
    codeMode: g(() => codeModeOf(name, meta.codeMode)),
    tracing: g(() => tracingOffered(name, tracingOf(name, meta.tracing), harness)),
    permissionMode: g(() => wordOf(name, 'permissionMode', meta.permissionMode, harness)),
    sandbox: g(() => wordOf(name, 'sandbox', meta.sandbox, harness)),
    tools: g(() => toolsOf(name, meta.tools, harness)),
    disallowedTools: g(() => rulesOf(name, 'disallowedTools', meta.disallowedTools, spelled.disallowedTools)),
    allowedTools: g(() => rulesOf(name, 'allowedTools', meta.allowedTools, spelled.allowedTools)),
    denials: g(() => denialsOf(name, meta.denials, harness)),
    remote: g(() => remoteOf(name, meta.remote)),
    deadlineSeconds: g(() => countOf(name, 'deadlineSeconds', meta.deadlineSeconds)),
    memory: g(() => memoryOf(name, meta.memory)),
    memoryRequest: g(() => memoryRequestOf(name, meta.memoryRequest, meta.memory)),
    budget: g(() => budgetOf(name, meta.budget)),
    check: g(() => checkOf(name, meta.check)),
    checks: g(() => waitChecksOf(name, waits) ?? checksOf(name, meta.check, meta.checks)),
    run: g(() => commandRunOf(name, meta.run)),
    checkMemory: g(() => checkMemoryOf(name, meta.checkMemory, meta.check ?? meta.checks)),
    retries: g(() => countOf(name, 'retries', meta.retries)),
    checkFailurePolicy: g(() => checkPolicyOf(name, meta.checkFailurePolicy, meta.check ?? meta.checks ?? meta.run)),
    ...g(() => gateKeysOf(name, meta.gate)),
    consumes: g(() => consumesOf(name, meta.consumes)),
    produces: g(() => producesOf(name, meta.produces)),
    output,
    ...(meta.view !== undefined && { view: meta.view }),
    ...(meta.gateView !== undefined && { gateView: meta.gateView }),
    tally: g(() => tallyOf(name, meta.tally, output)),
    loop: g(() => loopOf(name, meta.loop, output)),
    rounds: g(() => roundsOf(name, meta.loop, meta.rounds)),
    ...g(() => routingOf(name, meta)),
    ...(waits !== undefined && { waitsFor: waits }),
  } satisfies StepSpec;
}

/**
 * `tracing` where the step's harness has a tracing to turn off, or refused: `tracing: false` on a harness that declares none would
 * be filed and dropped, a line that reads as a setting and holds nothing. `tracing: true` is what every step has and is refused nowhere.
 * @param name The step's name.
 * @param tracing What `tracing:` says, or undefined.
 * @param harness The harness the step runs on, or undefined for the default.
 */
function tracingOffered(name: string, tracing: boolean | undefined, harness: string | undefined) {
  if (tracing !== false || (harness !== undefined && isRemoteHarness(harness))) return tracing;
  if (declarationOf(harness)?.asks?.tracingOff === undefined)
    refuse({
      reason: 'FieldValueInvalid',
      field: 'tracing',
      message: `${name}: \`tracing: false\` turns off a tracing that ${harness ?? 'the default harness'} does not have. Delete the line, or run the step on a harness that has one.`,
    });
  return tracing;
}

/**
 * What a step's file passes through over what its agent's does, one name at a time: the step's variables and flags laid over the agent's.
 * @param base What the agent passes through, or undefined.
 * @param over What the step's own block passes through, or undefined.
 */
function passedOver(base: HarnessPassed | undefined, over: HarnessPassed | undefined) {
  const env = { ...base?.env, ...over?.env };
  const options = { ...base?.options, ...over?.options };
  const merged = {
    ...(Object.keys(env).length > 0 && { env }),
    ...(Object.keys(options).length > 0 && { options }),
  } satisfies HarnessPassed;
  return Object.keys(merged).length > 0 ? merged : undefined;
}

/**
 * A step as it is written back: what `renderStep` takes. A `StepSpec` is one, and so is a step whose `output:` names its file without the
 * schema, which is read from beside the step when the file is parsed, never from here — and one whose `agent` is only the agent's name, a
 * step drafted with its own keys and note alone, which the parser resolves.
 */
export type StepDraft = Omit<StepSpec, 'output' | 'agent'> & {
  output?: Pick<StepOutput, 'file'>;
  agent?: string | StepAgent | null;
};

/**
 * The keys whose empty list says what no line says: nothing to wait on, to read, to deny, to add. Not `tools:`, where none reads as every
 * tool to one person.
 */
const EMPTY_IS_UNSET: readonly NodeKey[] = [
  'after',
  'consumes',
  'writable',
  'reads',
  'skills',
  'mcp',
  'disallowedTools',
  'allowedTools',
  'tally',
];

/**
 * A step as its file: the frontmatter, with the keys the step sets in `NODE_KEYS`' order, each written as the parser reads it — a list as
 * `a, b`, a count and a budget as the number, a context window in its one canonical form (`contextText`: `200k`, however it was written),
 * `output:` as the file it names — then the body. The inverse of `parseWorkflow`: a step it
 * read renders to a file it reads back as the same step, which `test/workflow.test.ts` holds over every folder of this repository's team.
 * Pure.
 *
 * The frontmatter is written as YAML (`renderFrontmatter`): a value plain where it reads back the same, quoted where it would not, or
 * where it is a word of text that YAML reads as a boolean, a number or null (`run: "true"`, a named check's too), and a literal block
 * (`|-`) for one with a line break or too long to read on one line, as a long shell `check:` is.
 *
 * Unset is `undefined` or `null`, and an empty list where no line says the same (`EMPTY_IS_UNSET`). `rounds:` is written where the step
 * has it, the default included, and `after:` lists the step `resume:` names too, as the parser read it. A file's comments are not on
 * the step, so a render has none.
 *
 * A step whose `agent` says where its keys came from (`StepAgent`, as the parser resolves one) is written as its file was: `agent:`, the
 * keys the step set itself and its own note — never what the agent gave it, which would pin the agent's words in every step's file. A key
 * it did not set but whose value was changed since it was read is written too, as the step's own: a change is never dropped. Its body is
 * its own note, whatever `body` says. Its `disallowedTools:` is written without the denies its agent gave it (`ownDenies`), since a step's
 * line adds to its agent's: one that only repeated them writes no line. A step whose `agent` is a name is a draft of the step's own:
 * every key it sets is written, after `agent:`, and its body is its own note.
 *
 * It judges nothing the parser judges: a value the parser would refuse is written as given, and the parser refuses it in its own words
 * (`writeWorkflow` parses what it rendered before it writes). Refused here is only what a file cannot hold, which the parser would never
 * see: a key no step has, in the parser's words, since it would be dropped; a comma inside a step's name in `after:` or `consumes:`, which
 * would be read as two names. A line break in a value is no refusal: it is written
 * as a literal block, which holds it.
 *
 * A step with no key and a body that opens on `---` is written after a frontmatter of one blank line: with none before it, the body
 * would be read as the frontmatter, and after an empty one, as its block.
 * @param step The step to write.
 */
export function renderStep(step: StepDraft) {
  const unknown = Object.keys(step).find(
    (key) => key !== 'name' && key !== 'body' && key !== 'passed' && !isStepKey(key) && (step as Record<string, unknown>)[key] != null,
  );
  if (unknown !== undefined)
    refuse({
      reason: 'FieldValueNotSupported',
      field: unknown,
      message: Object.hasOwn(FORMER_KEYS, unknown) ? formerKeyWritten(step.name, unknown) : unknownKey(step.name, unknown),
    });
  if (fenceKeyOf(step.harness) === 'sandbox' && step.permissionMode != null) refuse(codexModeWritten(step.name, step.permissionMode));
  const provenance = step.agent != null && typeof step.agent === 'object' ? step.agent : undefined;
  const pairs = NODE_KEYS.flatMap((key) => {
    const mapped = mapPairOf(step, key);
    if (mapped !== undefined) return mapped;
    const value = writtenValue(step.name, key, key === 'agent' ? (provenance?.name ?? step.agent) : ownValue(step, key));
    if (provenance && key !== 'agent' && key !== 'kind' && !provenance.keys.includes(key) && value === provenance.given?.[key])
      return [] satisfies FrontmatterPair[];
    return (value === undefined ? [] : [[key, value]]) satisfies FrontmatterPair[];
  });
  const body = String((provenance ? provenance.body : step.body) ?? '').trim();
  const passed = provenance ? provenance.ownPassed : step.passed;
  const written = fencedPairs(pairs, step.harness == null ? undefined : String(step.harness).trim(), passed);
  if (written.length) return `---\n${renderFrontmatter(written)}---\n${body}\n`;
  return /^---[ \t]*(?:\n|$)/.test(body) ? `---\n\n---\n${body}\n` : `${body}\n`;
}

/**
 * The pair a key whose value is a map writes, or `undefined` for a key that is not one (`routes`, `route`, `checks`, `checkFailurePolicy`,
 * `env`, and a `gate` that names a role or files).
 * @param step The step to write.
 * @param key The key.
 */
function mapPairOf(step: StepDraft, key: NodeKey) {
  const pair = <V>(value: V | undefined, written: (v: V) => FrontmatterPair[1]) =>
    value === undefined ? [] : [[key, written(value)] satisfies FrontmatterPair];
  if (key === 'route') return pair(routeDrafted(step.name, step.route), routeWritten);
  if (key === 'routes') return pair(routesDrafted(step.name, step.routes), routesWritten);
  if (key === 'checks') return step.waitsFor != null ? [] : pair(checksDrafted(step.name, step.checks), checksWritten);
  if (key === 'env') return pair(envDrafted(step.name, step.env), (env) => env);
  if (key === 'checkFailurePolicy') return pair(policyDrafted(step.name, step.checkFailurePolicy), checkFailurePolicyWritten);
  if (key === 'gate') {
    const gate = gateDrafted(step.name, step.gate);
    return typeof gate === 'object' ? pair(gate, gateWritten) : undefined;
  }
  return undefined;
}

/** A gate's map as a file writes it: its role, the files it asks a yes for, or both. */
const gateWritten = ({ role, files }: Exclude<ReturnType<typeof gateDrafted>, true | undefined>) => ({
  ...(role === undefined ? {} : { role }),
  ...(files === undefined ? {} : { files: { paths: files.paths, changes: files.changes } }),
});

/** The value of `key` the step's own file holds: its own denies alone for `disallowedTools`, its agent's left to it (`ownDenies`). */
const ownValue = (step: StepDraft, key: NodeKey) =>
  key === 'disallowedTools' && step.disallowedTools != null ? ownDenies(step) : step[key];

/**
 * One key's value as its line writes it, or `undefined` for a key the step does not set. `output:` is written as the file it names, the
 * schema being the folder's; one naming no file is written with no value, which the parser refuses.
 */
function writtenValue(step: string, key: NodeKey, value: unknown) {
  if (value === undefined || value === null) return undefined;
  let text: string;
  if (Array.isArray(value)) {
    if (!value.length && EMPTY_IS_UNSET.includes(key)) return undefined;
    const entries = value.map(String);
    const split = key === 'after' || key === 'consumes' ? entries.find((entry) => entry.includes(',')) : undefined;
    if (split !== undefined) {
      refuse({
        reason: 'FieldValueNotSupported',
        field: key,
        message: `${step}: \`${key}\` lists \`${split}\`, and a list is split on every comma, so it would be read as ${split
          .split(',')
          .map((s) => `\`${s.trim()}\``)
          .join(', ')}. A step's name has no comma: give each step an entry of its own.`,
      });
    }
    text = entries.join(', ');
  } else if (key === 'context' && typeof value === 'number') {
    text = contextText(value);
  } else if (key === 'output' && typeof value === 'object') {
    text = writtenValue(step, key, (value as { file?: unknown }).file) ?? '';
  } else if (typeof value === 'object' || typeof value === 'function') {
    refuse({
      reason: 'FieldValueInvalid',
      field: key,
      message: `${step}: \`${key}\` is ${JSON.stringify(value) ?? `a ${typeof value}`}, and a frontmatter line holds a word, a number or a list: an object would be written as \`[object Object]\`.`,
    });
  } else {
    // oxlint-disable-next-line typescript/no-base-to-string -- the branches above took an object and a function
    text = String(value);
  }
  return text;
}

/**
 * The things a node consumes: a comma list of names, none with a dot, which is how a field of a thing is reached (`forEach:` and
 * a table's `from:`).
 * @param step The node's name.
 * @param consumes The line's value, undefined where it has none.
 */
function consumesOf(step: string, consumes: string | undefined) {
  const names = consumes
    ?.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const dotted = names?.find((n) => n.includes('.'));
  if (dotted !== undefined) {
    refuse({
      reason: 'FieldValueInvalid',
      field: 'consumes',
      message: `${step}: \`consumes: ${dotted}\` names a field, and a handoff is consumed whole, by its name. Write \`consumes: ${dotted.split('.', 1)[0]}\`; a \`forEach:\` or a route table reaches a field of it.`,
    });
  }
  return names;
}

/**
 * The one thing a node produces: a single name with no comma or dot.
 * @param step The node's name.
 * @param produces The line's value, undefined where it has none.
 */
function producesOf(step: string, produces: string | undefined) {
  const name = produces?.trim();
  if (name === undefined) return undefined;
  if (name === '' || /[,.\s]/.test(name)) {
    refuse({
      reason: 'FieldValueInvalid',
      field: 'produces',
      message: `${step}: \`produces: ${produces}\` is not one name. A node produces one thing, named with no comma, dot or space: \`produces: spec\`.`,
    });
  }
  return name;
}

/**
 * `loop:` as written, refused unless the step can say whether to go round again: one step, and `again` declared
 * boolean in its `output:`. That the step it names comes before this one is the workflow's to say (`validate`).
 */
function loopOf(step: string, loop: string | undefined, output: StepOutput | undefined) {
  if (loop === undefined) return undefined;
  if (loop.includes(',')) {
    refuse({
      reason: 'FieldValueInvalid',
      field: 'loop',
      message: `${step}: \`loop: ${loop}\` names more than one step. A loop runs one earlier step again, and every step between it and this one follows: name the first of them.`,
    });
  }
  const named = `${step}: \`loop: ${loop}\` runs ${loop} again when this step's closeout says \`again: true\``;
  const declare = 'Declare it — `"again": { "type": "boolean" }`, listed in `required` — so the run reads a yes or a no, never prose.';
  if (!output)
    refuse({
      reason: 'FieldValueRequired',
      field: 'output',
      message: `${named}, and this step declares no \`output:\`, so its closeout has no \`again\`. Give it an \`output:\` schema. ${declare}`,
    });
  const again = output.schema.properties.again;
  if (!again)
    refuse({
      reason: 'FieldValueInvalid',
      field: 'output',
      message: `${named}, and \`output: ${output.file}\` does not declare \`again\`. ${declare}`,
    });
  if (again.type !== 'boolean') {
    refuse({
      reason: 'FieldValueInvalid',
      field: 'output',
      message: `${named}, and \`output: ${output.file}\` declares \`again\` as ${JSON.stringify(again.type ?? again)}. It is \`"type": "boolean"\`: true or false, and nothing the run would have to interpret.`,
    });
  }
  return loop;
}

/** `rounds:`, which counts the rounds of a loop: refused on a step with no `loop:`, and `DEFAULT_ROUNDS` on one that does not say. */
function roundsOf(step: string, loop: string | undefined, rounds: string | undefined) {
  if (rounds !== undefined && loop === undefined) {
    refuse({
      reason: 'FieldValueRequired',
      field: 'loop',
      message: `${step}: \`rounds: ${rounds}\` counts the rounds of a loop, and this step has no \`loop:\`. Add \`loop: <step>\`, naming the earlier step to run again, or delete the line. To try one step again after its check refuses it, that is \`retries:\`.`,
    });
  }
  return loop === undefined ? undefined : (countOf(step, 'rounds', rounds) ?? DEFAULT_ROUNDS);
}

/**
 * The refusal of a key no step has, by name: with a reason of its own where it has one (`REFUSED`), and otherwise with the keys a step has.
 */
const unknownKey = (step: string, key: string) =>
  Object.hasOwn(REFUSED, key)
    ? `${step}: a node may not set \`${key}\` — ${REFUSED[key]}.`
    : `${step}: \`${key}\` is not a key a node has. A node's keys are: ${NODE_KEYS.join(', ')}. Correct the spelling or delete the line — a key the run does not read is a constraint nobody enforces.`;

/**
 * Why step `step` may not set `key`, with the key near it: among those its `kind:` takes, or every key a node has where the kind does
 * not read, less those the file writes already. None near a key with a reason of its own (`REFUSED`), which is no misspelling.
 */
const keyRefused = (step: string, key: string, entries: readonly FrontmatterEntry[]) => {
  const said = entries.find((entry) => entry.key === 'kind')?.value;
  const kind = NODE_KINDS.find((one) => one === said);
  const taken: readonly string[] = kind === undefined ? NODE_KEYS : ['kind', ...NODE_KIND_KEYS[kind]];
  const free = taken.filter((one) => !entries.some((entry) => entry.key === one));
  return {
    message: unknownKey(step, key),
    about: { of: 'key', word: key, near: Object.hasOwn(REFUSED, key) ? [] : nearTo(key, free) },
  } satisfies Pick<FileCause, 'message' | 'about'>;
};

/** A step's `checkFailurePolicy:`, read only beside a `check:`: with none, no exit code is there for it to read. */
function checkPolicyOf(step: string, text: string | undefined, check: string | undefined) {
  if (text !== undefined && check === undefined)
    refuse({
      reason: 'FieldValueInvalid',
      field: 'checkFailurePolicy',
      message: `${step}: \`checkFailurePolicy:\` reads the exit code of the step's \`check:\`, and this step has none. Add \`check: <command>\`, or delete the line.`,
    });
  return checkFailurePolicyOf(step, text);
}

/**
 * A draft's `route:`, read as a file's line would be: the parsed eval, the map a step's frontmatter reads as, or its line as a Workflow's
 * spec carries it — `judge`, the JSON text `readKeys` keeps of its map, or the map in YAML flow. Undefined for none.
 */
function routeDrafted(step: string, drafted: unknown) {
  if (drafted == null) return undefined;
  if (typeof drafted === 'object' && 'kind' in drafted)
    return drafted as RouteEval satisfies RouteEval | undefined as RouteEval | undefined;
  if (typeof drafted !== 'string') return routeOf(step, JSON.stringify(drafted)) satisfies RouteEval | undefined as RouteEval | undefined;
  let read: unknown;
  try {
    read = readFrontmatter(step, `route: ${drafted}`).entries[0]?.value;
  } catch {
    read = drafted;
  }
  return routeOf(step, typeof read === 'string' ? read : JSON.stringify(read)) satisfies RouteEval | undefined as RouteEval | undefined;
}

/**
 * A draft's `routes:`, read and refused as a file's line would be: the parsed map (a route to its nodes, none for a route that ends the
 * run), the map a node's frontmatter reads as, or its line as a Workflow's spec carries it (JSON text, or the map in YAML flow).
 */
function routesDrafted(step: string, drafted: unknown) {
  if (drafted == null) return undefined;
  if (typeof drafted === 'object' && !Array.isArray(drafted)) return routesFrom(step, drafted as Record<string, unknown>);
  if (typeof drafted !== 'string') return routesOf(step, JSON.stringify(drafted));
  let read: unknown;
  try {
    read = readFrontmatter(step, `routes: ${drafted}`).entries[0]?.value;
  } catch {
    read = drafted;
  }
  return routesOf(step, typeof read === 'string' ? read : JSON.stringify(read));
}

/**
 * A draft's `checks:`, read and refused as a file's lines would be (`checksOf`): the resolved plan, the list a step's frontmatter reads as,
 * or its YAML flow as the api's builder sends it. A check's `memoryRequest:` that is one setting's expression is kept for the load to fill.
 */
function checksDrafted(step: string, drafted: unknown) {
  if (drafted == null) return undefined;
  if (typeof drafted !== 'string') return checksOf(step, undefined, JSON.stringify(drafted), true);
  let read: unknown;
  try {
    read = readFrontmatter(step, `checks: ${drafted}`).entries[0]?.value;
  } catch {
    read = drafted;
  }
  return checksOf(step, undefined, typeof read === 'string' ? read : JSON.stringify(read), true);
}

/** The keys a step's `gate:` line gives it: its gate, and the role that answers it and the files that need a yes, where it names them. */
function gateKeysOf(step: string, line: string | undefined) {
  const gate = gateOf(step, line);
  if (gate === undefined) return {};
  if (gate === true) return { gate } satisfies Pick<StepSpec, 'gate'>;
  return {
    gate: true,
    ...(gate.role === undefined ? {} : { gateRole: gate.role }),
    ...(gate.files === undefined ? {} : { gateFiles: gate.files }),
  } satisfies Pick<StepSpec, 'gate' | 'gateRole' | 'gateFiles'>;
}

/**
 * A draft's `gate:` where it is a map, as a Workflow's keys carry it, read and refused as a file's would be. A role, `paths` or `changes`
 * that hold an expression are kept for the load to fill. Undefined for any other value, which is written as given.
 * @param step The step's name, which a refusal names.
 * @param drafted The draft's value of the key.
 */
export function gateDrafted(step: string, drafted: unknown) {
  return typeof drafted === 'object' && drafted !== null ? gateDraftOf(step, JSON.stringify(drafted)) : undefined;
}

/**
 * A draft's `checkFailurePolicy:`, read and refused as a file's line would be: the parsed policy, the map a step's frontmatter reads as
 * (a Workflow proposal's keys, each exit code a number), or its line as the api's builder sends it (YAML flow, `checkFailurePolicyLine`).
 */
function policyDrafted(step: string, drafted: unknown) {
  if (drafted == null) return undefined;
  if (typeof drafted !== 'string') return checkFailurePolicyOf(step, JSON.stringify(drafted));
  let read: unknown;
  try {
    read = readFrontmatter(step, `checkFailurePolicy: ${drafted}`).entries[0]?.value;
  } catch {
    read = drafted;
  }
  return checkFailurePolicyOf(step, typeof read === 'string' ? read : JSON.stringify(read));
}
