/**
 * `nemia template export`'s mapping of a factory's folders onto a template (`draftOf`): each workflow's folder copied whole, since a
 * template's workflow is a factory's folder, each step file written without its `agent:` line, which becomes a hire of the manifest; each
 * agent onto an agent's folder; each skill a step or an agent names, carried whole; and a factory's hires, instruction and rules onto the
 * manifest, NEMIA.md and RULES.md. Pure: the store reads with the loader's own readers, hands the parts in, and writes what comes back. A
 * key the template has no place for is refused by name.
 */
import { FRONTMATTER_AT, withKey } from '../frontmatter/frontmatter.ts';
import { HARNESS_KNOBS } from 'agent-runtime/vocabulary';
import type { Agent } from '../agents/agents.ts';
import { type FileCause, type HarnessPassed, WorkflowError } from '../step/step.ts';
import { DEFAULT_HARNESS, isRemoteHarness } from '../harness/harness.ts';
import { rulesOf, toolsOf } from '../keys/index.ts';
import { FACTORY_RULES_FILE } from '../factory/rules/rules.ts';
import type { RevisionsPolicy } from '../factory/factory.ts';
import { TEMPLATE_LAYOUT_VERSION, HARNESS_FENCE_KEYS, TEMPLATE_STEP_KEYS } from './layout.ts';

/** A step as its file writes it: its name, its own keys as the parser names them (never its agent's), its file and the file's text. */
type StepSource = {
  name: string;
  keys: Readonly<Record<string, string>>;
  file: string;
  text: string;
  /** What its harness's block passes through (`env`, `options`), where it holds any. */
  passed?: HarnessPassed;
};

/** A workflow of the repository: its folder, its steps, and every file of its folder, by path in it. */
export type WorkflowSource = {
  name: string;
  dir: string;
  steps: readonly StepSource[];
  files: readonly string[];
};

/** An agent found where the loader finds it: its file, as read, and the text of its output schema and of its views where it names each. */
type AgentSource = {
  name: string;
  file: string;
  agent: Agent;
  output: string | undefined;
  view: string | undefined;
  gateView: string | undefined;
};

/**
 * Where a skill named is: its folder, the folder of one named with its folder (`named`, which a template never carries), one of Nemia's
 * builtin skills (`builtin`), or why it is not found (a refusal in the loader's code and words, or none).
 */
type SkillFound = { dir: string } | { named: string } | 'builtin' | { refused: Pick<FileCause, 'reason' | 'message'> } | undefined;

/**
 * A factory's parts the draft holds: its name, its file, its hires, and its instruction's words and its rules', each with the file they
 * were read from.
 */
type FactorySource = {
  name: string;
  file: string;
  hires: Readonly<Record<string, string>>;
  instruction: { words: string; file: string } | undefined;
  rules: { words: string; file: string } | undefined;
  /** Whether its runs follow merged revisions, where it says: exported as the manifest's `spec.revisions`. */
  revisions?: RevisionsPolicy;
};

/** What `draftOf` reads: the template's name, the workflows, a factory's parts, and the loader's answer for an agent and a skill. */
export type Source = {
  template: string;
  workflows: readonly WorkflowSource[];
  factory: FactorySource | undefined;
  agent: (name: string) => AgentSource | { refused: readonly FileCause[] } | undefined;
  skill: (name: string) => SkillFound;
};

/**
 * A file of the draft: a document, a text, a file or folder copied from `copy` with its modes, or the skill folder `skill` carried as its
 * real files, a link it follows as what it points at.
 */
type DraftFile = { path: string } & ({ document: unknown } | { text: string } | { copy: string } | { skill: string });

/** The draft: its files, where each part came from, and what refuses it, a cause for each; nothing is written while one stands. */
export type Draft = { files: DraftFile[]; from: Array<{ part: string; from: string }>; refusals: FileCause[] };

/**
 * The field of a refusal about the file `file`, or about its key `key`.
 * @param file The file's path.
 * @param key The key it is about, undefined for the file whole.
 */
export const fileField = (file: string, key?: string) => `files[${file}]${key === undefined ? '' : `.${key}`}`;

/**
 * What refused a read of the file `file`, each at its field: a file's own causes with their codes and places, else the error's words as
 * one that is invalid.
 * @param file The file's path.
 * @param err What the read threw.
 */
export const causesIn = (file: string, err: Error) =>
  (err instanceof WorkflowError
    ? err.causes.map((cause) => ({ ...cause, field: fileField(file, cause.field) }))
    : [{ reason: 'FieldValueInvalid', field: fileField(file), message: err.message }]) satisfies FileCause[] as FileCause[];

/** The keys a step's or an agent's harness block holds, besides its fence. */
const BLOCK_KEYS = ['model', 'effort', 'context', 'codeMode', 'tracing'] as const;

/** The step keys the template places, besides an agent's: the rest are refused by name. */
const PLACED = new Set<string>(TEMPLATE_STEP_KEYS);

/** A list as today's lines write one: comma-separated, each trimmed. */
const listOf = (written: string) =>
  written
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

/** The fence key of `harness` that takes one word, which today's `permissionMode:` and `sandbox:` lines both name. */
const isWordKey = (key: string) => Object.values(HARNESS_KNOBS).some((knobs) => knobs.fence.key === key);

/**
 * The block of `harness` that `keys`, a step's own or an agent's, write: its model, effort and context as written, and its fence, a word
 * under the harness's fence key and each tool list read as the loader reads it. Undefined where they write none.
 */
function blockOf(file: string, keys: Readonly<Record<string, string | undefined>>, harness: string, passed?: HarnessPassed) {
  const fence: Record<string, string | readonly string[]> = {};
  for (const key of HARNESS_FENCE_KEYS) {
    const written = keys[key];
    if (written === undefined) continue;
    if (isWordKey(key)) fence[HARNESS_KNOBS[harness]?.fence.key ?? key] = written;
    else if (key === 'tools') fence[key] = toolsOf(file, written, harness) ?? [];
    else fence[key] = rulesOf(file, key as 'allowedTools' | 'disallowedTools', written) ?? [];
  }
  const block: Record<string, unknown> = {};
  for (const key of BLOCK_KEYS) if (keys[key] !== undefined) block[key] = keys[key];
  if (Object.keys(fence).length) block.fence = fence;
  if (passed?.env !== undefined) block.env = passed.env;
  if (passed?.options !== undefined) block.options = passed.options;
  return Object.keys(block).length ? block : undefined;
}

/** The step keys of `step` the template has no place for: every key but `agent`, which a hire carries. */
const unplaced = (step: StepSource) => Object.keys(step.keys).filter((key) => key !== 'agent' && !PLACED.has(key));

/** The agent `found` as the template writes it: its spec and the files of its folder. */
function agentFiles(found: AgentSource) {
  const { agent } = found;
  const harness = agent.keys.harness ?? DEFAULT_HARNESS;
  const block = isRemoteHarness(harness) ? undefined : blockOf(found.file, agent.keys, harness, agent.passed);
  const spec = {
    role: agent.role ?? agent.name,
    description: agent.description ?? agent.role ?? agent.name,
    ...(agent.skills?.length ? { skills: agent.skills } : {}),
    ...(agent.mcp?.length ? { mcp: agent.mcp } : {}),
    ...(agent.overridable !== undefined ? { overridable: agent.overridable } : {}),
    ...(agent.keys.harness !== undefined ? { harness: agent.keys.harness } : {}),
    ...(found.output !== undefined ? { output: { path: `agents/${agent.name}/output.schema.json` } } : {}),
    ...(found.view !== undefined ? { view: { path: `agents/${agent.name}/view.json` } } : {}),
    ...(found.gateView !== undefined ? { gateView: { path: `agents/${agent.name}/gate-view.json` } } : {}),
    ...(block ? { [harness]: block } : {}),
  };
  const folder = `agents/${agent.name}`;
  return [
    { path: `${folder}/agent.yaml`, document: documentOf('Agent', agent.name, undefined, spec) },
    ...(agent.body ? [{ path: `${folder}/instructions.md`, text: `${agent.body}\n` }] : []),
    ...(found.output !== undefined ? [{ path: `${folder}/output.schema.json`, text: found.output }] : []),
    ...(found.view !== undefined ? [{ path: `${folder}/view.json`, text: found.view }] : []),
    ...(found.gateView !== undefined ? [{ path: `${folder}/gate-view.json`, text: found.gateView }] : []),
  ];
}

/** What of the agent `found` the template has no place for: a harness prompt, a remote, or a key the loader reads no other way. */
function agentRefusals(found: AgentSource) {
  const { agent } = found;
  const keys = Object.keys(agent.keys).filter((key) => key !== 'output' && key !== 'harness' && !PLACED.has(key));
  if (agent.harnessPrompt !== undefined) keys.push('harnessPrompt');
  return keys.map((key) => unplacedCause(found.file, key));
}

/** The cause that refuses `key`, written in `file`: the template has no place for it. */
const unplacedCause = (file: string, key: string) =>
  ({
    reason: 'FieldValueNotSupported',
    field: fileField(file, key),
    message: `${file}: \`${key}:\` has no place in a template, which holds a step's wiring, reads, own closeout schema, views and tally, and its harness's block. Remove the line, and export again. Nothing was written.`,
  }) satisfies FileCause;

/** A document of `kind` named `name`, with what a person reads of it and its `spec`. */
const documentOf = (kind: string, name: string, description: string | null | undefined, spec: unknown) => ({
  apiVersion: TEMPLATE_LAYOUT_VERSION,
  kind,
  metadata: { name, ...(description ? { description } : {}) },
  spec,
});

/** What a draft gathers while it maps: its files, where each came from, the refusals, and the agents and skills to carry. */
type Gathered = Draft & { agents: Map<string, string>; skills: Map<string, string> };

/** The agent `step` is filled by: its own `agent:`, or the factory's hire; both refused, naming each. */
function filledBy(source: Source, workflow: string, step: StepSource, into: Gathered) {
  const hired = source.factory?.hires[`${workflow}/${step.name}`];
  const own = step.keys.agent;
  if (own !== undefined && hired !== undefined)
    into.refusals.push({
      reason: 'FieldValueDuplicate',
      field: fileField(step.file, 'agent'),
      message: `${step.file}: \`agent: ${own}\` fills this step, and the factory ${source.factory?.name} hires ${hired} into it too. Take the hire back — nemia delete hires/${workflow}.${step.name} -n ${source.factory?.name} — or delete the step's \`agent:\` line. Nothing was written.`,
    });
  return own ?? hired;
}

/**
 * The step file `step` as the template holds it: its text with its `agent:` line taken out, every other line as written, since a hire of
 * the manifest says who fills it.
 */
function withoutAgent(step: StepSource) {
  const found = FRONTMATTER_AT.exec(step.text);
  if (!found || step.keys.agent === undefined) return step.text;
  const [head = '', open = '', , block = '', close = ''] = found;
  return `${open}${withKey(step.file, block, 'agent', undefined)}${close}${step.text.slice(head.length)}`;
}

/** The workflow `workflow` copied into `into`: each file of its folder, a step's without its `agent:` line, and who fills each step. */
function gatherWorkflow(source: Source, workflow: WorkflowSource, into: Gathered, hires: Record<string, string>) {
  const folder = `workflows/${workflow.name}`;
  const written = new Map<string, string>();
  for (const step of workflow.steps) {
    into.refusals.push(...unplaced(step).map((key) => unplacedCause(step.file, key)));
    const agent = filledBy(source, workflow.name, step, into);
    if (agent !== undefined) {
      const hire = `${workflow.name}/${step.name}`;
      hires[hire] = agent;
      into.agents.set(agent, step.file);
      const by = step.keys.agent === undefined ? `${source.factory?.file}, its hire` : `${step.file}, its agent: line`;
      into.from.push({ part: `nemia.yaml hires ${hire}: ${agent}`, from: by });
    }
    for (const skill of step.keys.skills === undefined ? [] : listOf(step.keys.skills)) into.skills.set(skill, step.file);
    try {
      written.set(`${step.name}.md`, withoutAgent(step));
    } catch (err) {
      into.refusals.push(...causesIn(step.file, err as Error));
    }
  }
  for (const file of workflow.files) {
    const text = written.get(file);
    into.files.push(
      text === undefined ? { path: `${folder}/${file}`, copy: `${workflow.dir}/${file}` } : { path: `${folder}/${file}`, text },
    );
  }
  into.from.push({ part: `${folder}/`, from: workflow.dir });
}

/** The agents gathered, each mapped into `into` with the skills it names, or refused: none found, or the loader's refusal of it. */
function gatherAgents(source: Source, into: Gathered) {
  for (const [name, by] of [...into.agents].sort(([a], [b]) => a.localeCompare(b))) {
    const found = source.agent(name);
    if (found === undefined || 'refused' in found) {
      into.refusals.push(
        ...(found?.refused ?? [
          {
            reason: 'FieldValueNotFound' as const,
            field: fileField(by, 'agent'),
            message: `${by} is filled by ${name}, and no agent of that name is found: write it, or fill the step with one there is.`,
          },
        ]),
      );
      continue;
    }
    into.refusals.push(...agentRefusals(found));
    into.files.push(...agentFiles(found));
    into.from.push({ part: `agents/${name}/`, from: found.file });
    for (const skill of found.agent.skills ?? []) if (!into.skills.has(skill)) into.skills.set(skill, found.file);
  }
}

/**
 * The skills gathered, each carried whole, a builtin skill of Nemia left out and said, one named with its folder left
 * out and said too, with where it was read, or refused: none found, or the loader's refusal of it.
 */
function gatherSkills(source: Source, into: Gathered) {
  for (const [name, by] of [...into.skills].sort(([a], [b]) => a.localeCompare(b))) {
    const found = source.skill(name);
    if (found === 'builtin') into.from.push({ part: `skills/${name}/`, from: 'left out: a builtin skill of Nemia' });
    else if (found !== undefined && 'named' in found)
      into.from.push({ part: name, from: `left out: a skill of the repository's folder, named and not carried, read from ${found.named}` });
    else if (found === undefined || 'refused' in found)
      into.refusals.push({
        ...(found?.refused ?? {
          reason: 'FieldValueNotFound',
          message: `${by} names the skill ${name}, and none is found: carry it, or remove the name.`,
        }),
        field: fileField(by, 'skills'),
      });
    else {
      into.files.push({ path: `skills/${name}`, skill: found.dir });
      into.from.push({ part: `skills/${name}/`, from: found.dir });
    }
  }
}

/**
 * The draft of the template `source.template`: each workflow, the agents its steps are filled by, the skills those agents and steps name
 * (a builtin skill of Nemia left out), and the manifest with every hire, a factory's and the steps' own, and the
 * factory's revisions policy where it says one; NEMIA.md from the factory's instruction,
 * and RULES.md from its rules. Refused, a cause for each, nothing to write: a key the template has no place for, a step filled twice, an
 * agent or a skill not found.
 * @param source What the draft is made from: the template's name, its workflows and factory, and how each agent and skill named is found.
 */
export function draftOf(source: Source) {
  const into: Gathered = { files: [], from: [], refusals: [], agents: new Map(), skills: new Map() };
  const hires: Record<string, string> = {};
  for (const workflow of source.workflows) gatherWorkflow(source, workflow, into, hires);
  gatherAgents(source, into);
  gatherSkills(source, into);
  const revisions = source.factory?.revisions;
  const manifest = documentOf('FactoryTemplate', source.template, undefined, {
    version: '0.1.0',
    hires,
    ...(revisions === undefined ? {} : { revisions }),
  });
  into.files.unshift({ path: 'nemia.yaml', document: manifest });
  into.from.unshift({ part: 'nemia.yaml', from: source.factory?.file ?? 'written here: version 0.1.0, named for its folder' });
  for (const [part, words] of [
    ['NEMIA.md', source.factory?.instruction],
    [FACTORY_RULES_FILE, source.factory?.rules],
  ] as const) {
    if (!words) continue;
    into.files.push({ path: part, text: `${words.words.trim()}\n` });
    into.from.push({ part, from: words.file });
  }
  return { files: into.files, from: into.from, refusals: into.refusals };
}
