/**
 * A checked template rendered into a factory's own folder (`renderFactory`): the inverse of `nemia template export`'s `draftOf`. A
 * workflow of the template is already a factory's folder, its page and one file for each step, and is copied byte for byte: its settings
 * are read when the workflow loads. Each agent becomes an agent file (`renderAgent`) with its output schema beside it, its fence lists
 * written whole with the lines their `{ path }` items name (`withSharedLines`), each skill's folder and the template's `carried/` are
 * carried as they are, and the manifest's hires, its revisions policy and the workflows become the factory's wiring (`factory.json`), its
 * instruction `NEMIA.md`, its rules `RULES.md`. The tree is laid out as yours is: `workflows/<workflow>/`, `workflows/agents/` and
 * `workflows/skills/`. Pure: the store reads the folder and the files a document names, and writes what comes back. A setting's value
 * reaches inside text of the files the manifest's settings serve: each `${{ settings.<name> }}` is written with it in every string of a
 * document (`substitute`), and in an agent's instructions, `NEMIA.md` and `RULES.md` — while every other file (a script, a skill's files,
 * a schema, a README, a workflow's files) is copied byte for byte.
 */
import { renderAgent, type AgentDraft } from '../../agents/agents.ts';
import type { HarnessPassed, PassedOption } from '../../step/step.ts';
import { DEFAULT_HARNESS } from '../../harness/harness.ts';
import { REVISIONS_POLICIES, type RevisionsPolicy } from '../factory.ts';
import { FACTORY_RULES_FILE, factoryRulesRefusal } from '../rules/rules.ts';
import { AGENTS_FOLDER, CARRIED_FOLDER, HOME_FOLDER, SKILLS_FOLDER } from '../../step/step.ts';
import {
  dutiesOf,
  dutiesRefused,
  isMap,
  listensOf,
  listItemsOf,
  programEnvRefused,
  statesOf,
  withSharedLines,
  type ReadFolder,
} from '../../template/index.ts';
import { expressionsIn, settingsWritten, type SettingsDeclared } from '../../setting/setting.ts';
import type { EnvNamed } from '../../secret/index.ts';
import { substitute, type Settings } from './settings.ts';
import type { Program } from '../factory.ts';

/** What a template's own files are filled with: the settings its manifest declares, and the values of every setting. */
type Fill = { declared: SettingsDeclared; held: Settings };

const WHERE = "nemia.yaml's spec.settings";
import { selectorsRefusal } from '../../watch/selector.ts';
import { labelValuesOf, requiredLabelsOf } from '../../label-spelling/label-spelling.ts';

/**
 * A checked template as the store hands it in: its folder as read, the text of one of its files by its path, and the lines of a file of
 * shared lines (`sharedLinesOf`), undefined where it is no list of strings.
 */
export type TemplateRead = {
  folder: ReadFolder;
  text: (file: string) => string;
  lines: (file: string) => readonly string[] | undefined;
};

/**
 * The wiring a factory made from a template is given: every workflow it holds, by name, who fills each `<workflow>/<step>`, and whether
 * its runs follow merged revisions, where the manifest says (`spec.revisions`), and the values each label key it names takes, where the
 * manifest's `spec.labelValues` renders any (`renderedLabelValues`), the label keys every card carries, where `spec.requiredLabels`
 * renders any (`renderedRequiredLabels`), and the workflow its first card runs in, where the
 * manifest names it (`renderedFirstWorkflow`).
 */
export type Wiring = {
  workflows: string[];
  hires: Record<string, string>;
  revisions?: RevisionsPolicy;
  triggers?: Record<string, { selector: string; target: { kind: 'Workflow'; name: string }; since: string }>;
  labelValues?: Readonly<Record<string, readonly string[]>>;
  requiredLabels?: readonly string[];
  programs?: Record<string, Program>;
  firstWorkflow?: string;
};

/**
 * The card triggers of a template's manifest as a tree's wiring holds them, its settings rendered: each whose selector renders
 * non-empty, its target's workflow by name; none where none is left. A selector that renders to one no card's labels can be read by
 * (`selectorsRefusal`) is refused by its trigger's name and the settings it read, never kept to queue nothing.
 * @param triggers The manifest's `triggers`, as its YAML reads, settings substituted.
 * @param written The manifest's `triggers` as the template writes them, whose selectors name the settings they read.
 */
function renderedTriggers(triggers: unknown, written: unknown) {
  const out: NonNullable<Wiring['triggers']> = {};
  const refused: string[] = [];
  for (const [name, t] of Object.entries(isMap(triggers) ? triggers : {})) {
    if (!isMap(t) || !isMap(t.target)) continue;
    const selector = typeof t.selector === 'string' ? t.selector.trim() : '';
    if (!selector) continue;
    const unread = selectorsRefusal([selector]);
    if (unread !== undefined) {
      refused.push(unreadTriggerRefusal(name, selector, unread, isMap(written) ? written[name] : undefined));
      continue;
    }
    out[name] = { selector, target: { kind: 'Workflow', name: String(t.target.name) }, since: '' };
  }
  return { wiring: Object.keys(out).length ? { triggers: out } : {}, refused };
}

/** The program `name` as a tree's wiring holds it, off its rendered `spec`, or why its file `file` is refused. */
function renderedProgram(name: string, spec: Spec, file: string) {
  const run = typeof spec.run === 'string' ? spec.run.trim() : '';
  if (!run)
    return {
      refused: [
        `${file}: the program ${name}'s run, as rendered, is empty: set the setting it reads, or write a command, and apply again.`,
      ],
    };
  const heard = listensOf({ name, listens: spec.listens });
  if (heard.refused.length) return { refused: heard.refused.map(({ message }) => `${file}, as rendered: ${message}`) };
  const unnamed = programEnvRefused({ name, env: spec.env, shared: spec.shared }, false);
  if (unnamed.length) return { refused: unnamed.map(({ message }) => `${file}, as rendered: ${message}`) };
  const states = statesOf(spec.states);
  const taken = dutiesOf({ name, writes: spec.writes, duties: spec.duties });
  const program = {
    run,
    writes: Array.isArray(spec.writes) ? spec.writes.map(String) : [],
    ...(isMap(spec.env) && Object.keys(spec.env).length ? { env: spec.env as EnvNamed } : {}),
    ...(spec.shared === true ? { shared: true } : {}),
    ...(states === undefined ? {} : { states }),
    ...(heard.listens.length ? { listens: heard.listens } : {}),
    ...(taken.length ? { duties: taken } : {}),
  } satisfies NonNullable<Wiring['programs']>[string];
  return { program };
}

/**
 * The programs a template carries (`programs/<name>/program.yaml`) as a tree's wiring holds them, their settings rendered: each by its
 * folder's name, its `run:` line, the conditions it writes, the variables it is given, the states it gives them, the events it listens to
 * and the duties it takes, where it declares any. A program whose `run:` renders empty, a duty of which names nothing once rendered
 * (`dutiesRefused`), a variable of which it cannot be given (`programEnvRefused`), or which listens to what it could never hear
 * (`listensOf`), is refused by name, never kept to run nothing.
 * @param specs Each program's name and its document's spec, settings substituted.
 */
function renderedPrograms(specs: readonly { readonly name: string; readonly spec: Spec }[]) {
  const out: NonNullable<Wiring['programs']> = {};
  const refused: string[] = [];
  const fileOf = (name: string) => `programs/${name}/program.yaml`;
  const duties = dutiesRefused(specs.map(({ name, spec }) => ({ name, writes: spec.writes, duties: spec.duties })));
  refused.push(...duties.map(({ name, message }) => `${fileOf(name)}, as rendered: ${message}`));
  for (const { name, spec } of specs) {
    const file = fileOf(name);
    if (duties.some((d) => d.name === name)) continue;
    const kept = renderedProgram(name, spec, file);
    if (kept.refused !== undefined) refused.push(...kept.refused);
    else out[name] = kept.program;
  }
  return { wiring: Object.keys(out).length ? { programs: out } : {}, refused };
}

/** Why a template's trigger `name` is refused: its selector renders as `selector`, which no card's labels are read by. */
function unreadTriggerRefusal(name: string, selector: string, unread: string, written: unknown) {
  const raw = isMap(written) && typeof written.selector === 'string' ? written.selector : '';
  const named = expressionsIn(raw).map((found) => found.name);
  const fix = named.length
    ? `set ${named.map((p) => `--set ${p}=<value>`).join(' and ')} to what makes it a selector, as the setting's description says`
    : "mend the trigger's selector in nemia.yaml";
  return `nemia.yaml: trigger ${name}'s selector, as rendered, is refused: ${unread}. It would queue no card: ${fix}, and apply again.`;
}

/**
 * The workflow a template's first card runs in as the wiring carries it, its settings rendered: none where it renders empty or the
 * manifest names none. One that names no workflow of the template is refused naming the settings the manifest's text reads.
 * @param firstWorkflow The manifest's `firstWorkflow`, settings substituted.
 * @param written The manifest's `firstWorkflow` as the template writes it, which names the settings it read.
 * @param workflows The template's workflows, by name.
 */
function renderedFirstWorkflow(firstWorkflow: unknown, written: unknown, workflows: readonly string[]) {
  const named = typeof firstWorkflow === 'string' ? firstWorkflow.trim() : '';
  const out: { wiring: Pick<Wiring, 'firstWorkflow'>; refused: string[] } = { wiring: {}, refused: [] };
  if (named === '') return out;
  if (workflows.includes(named)) return { ...out, wiring: { firstWorkflow: named } };
  const settings = expressionsIn(typeof written === 'string' ? written : '').map((found) => found.name);
  const fix = settings.length ? `set ${settings.map((p) => `--set ${p}=<value>`).join(' and ')}` : 'set spec.firstWorkflow in nemia.yaml';
  const offered = workflows.join(', ') || 'none';
  out.refused.push(
    `nemia.yaml: firstWorkflow, as rendered, names ${named}, no workflow of the template: ${fix} to one of ${offered}, and apply again.`,
  );
  return out;
}

/**
 * The values each label key takes that a template's manifest states, its settings rendered (`labelValuesOf`): none where it renders
 * empty. A word that renders as no label is refused naming the settings the manifest's text reads, never dropped.
 * @param labelValues The manifest's `labelValues`, settings substituted.
 * @param written The manifest's `labelValues` as the template writes it, which names the settings it read.
 */
function renderedLabelValues(labelValues: unknown, written: unknown) {
  const parsed = labelValuesOf(typeof labelValues === 'string' ? labelValues : '');
  if ('refused' in parsed) {
    const raw = typeof written === 'string' ? written : '';
    const named = expressionsIn(raw).map((found) => found.name);
    const fix = named.length
      ? `set ${named.map((p) => `--set ${p}=<value>`).join(' and ')} to key=value words apart by spaces, as the setting's description says`
      : 'mend spec.labelValues in nemia.yaml to key=value words apart by spaces';
    const out: { wiring: Pick<Wiring, 'labelValues'>; refused: string[] } = {
      wiring: {},
      refused: [`nemia.yaml: labelValues, as rendered, is refused: ${parsed.refused}. ${fix}, and apply again.`],
    };
    return out;
  }
  const out: { wiring: Pick<Wiring, 'labelValues'>; refused: string[] } = {
    wiring: Object.keys(parsed.values).length ? { labelValues: parsed.values } : {},
    refused: [],
  };
  return out;
}

/**
 * The label keys every card of a factory made from a template carries, its settings rendered (`requiredLabelsOf`): none where it
 * renders empty. A word that is no key a person's label can take is refused naming the settings the manifest's text reads.
 * @param requiredLabels The manifest's `requiredLabels`, settings substituted.
 * @param written The manifest's `requiredLabels` as the template writes it, which names the settings it read.
 */
function renderedRequiredLabels(requiredLabels: unknown, written: unknown) {
  const parsed = requiredLabelsOf(typeof requiredLabels === 'string' ? requiredLabels : '');
  const out: { wiring: Pick<Wiring, 'requiredLabels'>; refused: string[] } = { wiring: {}, refused: [] };
  if ('refused' in parsed) {
    const raw = typeof written === 'string' ? written : '';
    const named = expressionsIn(raw).map((found) => found.name);
    const fix = named.length
      ? `set ${named.map((p) => `--set ${p}=<value>`).join(' and ')} to label keys apart by spaces, as the setting's description says`
      : 'mend spec.requiredLabels in nemia.yaml to label keys apart by spaces';
    out.refused.push(`nemia.yaml: requiredLabels, as rendered, is refused: ${parsed.refused}. ${fix}, and apply again.`);
    return out;
  }
  if (parsed.keys.length) out.wiring = { requiredLabels: parsed.keys };
  return out;
}

/**
 * The keys of its own a template's manifest writes into the wiring (`TEMPLATE_KEYS`), its settings rendered, and why each is refused.
 * @param manifest The manifest's spec, settings substituted.
 * @param written The manifest's spec as the template writes it, which names the settings each key read.
 * @param workflows The template's workflows, by name.
 */
function renderedKeys(manifest: Spec, written: Spec | undefined, workflows: readonly string[]) {
  const labelValues = renderedLabelValues(manifest.labelValues, written?.labelValues);
  const requiredLabels = renderedRequiredLabels(manifest.requiredLabels, written?.requiredLabels);
  const firstWorkflow = renderedFirstWorkflow(manifest.firstWorkflow, written?.firstWorkflow, workflows);
  return {
    wiring: { ...labelValues.wiring, ...requiredLabels.wiring, ...firstWorkflow.wiring },
    refused: [...labelValues.refused, ...requiredLabels.refused, ...firstWorkflow.refused],
  };
}

/**
 * A rendered factory: each file to write, by its path in the tree; each file of the template carried as it is (`from`) to `path`; its
 * wiring; and what refuses it, each by name — nothing is written while one stands.
 */
export type Rendered = {
  files: Array<{ path: string; text: string }>;
  copies: Array<{ path: string; from: string }>;
  wiring: Wiring;
  refusals: string[];
};

/** A document's spec, its setting expressions filled. */
type Spec = Record<string, unknown>;

/** The tree's folder of workflows, agents and skills, as yours lays them out. */
const WORKFLOWS = 'workflows';

/** The holders of a template's access, each file of them copied byte for byte to the same path at the tree's root. */
const ACCESS_FOLDERS: readonly string[] = ['roles', 'rolebindings', 'clusterrolebindings'];

/** The copies a file of the template makes into the tree, none for one the render writes in its own way: where it goes, and where from. */
function copiesOf(file: string) {
  const [holder, , leaf] = file.split('/');
  const isSkillDocument = leaf === 'skill.yaml' && file.split('/').length === 3;
  if ((holder === SKILLS_FOLDER && !isSkillDocument) || holder === CARRIED_FOLDER) return [{ path: `${WORKFLOWS}/${file}`, from: file }];
  if (holder === HOME_FOLDER || ACCESS_FOLDERS.includes(holder ?? '')) return [{ path: file, from: file }];
  return [];
}

/** The keys of a harness's block that today's format writes as they are. */
const BLOCK_WORDS = ['model', 'effort', 'context', 'codeMode', 'tracing'] as const;

/** A value as a frontmatter line writes it: a list as `a, b`, anything else as its words. */
const lineOf = (value: unknown) => (Array.isArray(value) ? value.map(String).join(', ') : String(value));

/**
 * A part of a template the render fills with settings: an agent, a program, or the factory's own (the manifest, its instruction and its
 * rules), by its name, null for the factory's; its document and the spec it holds, as written; and the file each of its `Text` keys
 * takes its words from, none for a key whose words stand in the spec.
 */
export type FilledPart = {
  readonly kind: 'agent' | 'program' | 'factory';
  readonly name: string | null;
  readonly file: string;
  readonly spec: Spec;
  readonly texts: Readonly<Record<string, string>>;
};

/** The file of the template each `Text` key of `spec` takes its words from: the one it names (`{path}`), else its own of `own`, if held. */
function textFiles(spec: Spec, own: Readonly<Record<string, string>>, read: TemplateRead) {
  const files: Record<string, string> = {};
  for (const [key, file] of Object.entries(own)) {
    const value = spec[key];
    if (isMap(value) && typeof value.path === 'string') files[key] = value.path;
    else if (value === undefined && read.folder.files.includes(file)) files[key] = file;
  }
  return files;
}

/**
 * Every part of the template `read` that a render fills with settings, in the order it fills them: the factory's own, each agent and each
 * program. The one list: the render fills these alone, and who reads a setting outside the workflows is read from the same
 * (`factorySettings`). The manifest's own declarations are no part: they say the settings, and read none.
 * @param read The template as read.
 */
export function filledParts(read: TemplateRead) {
  const specOf = (file: string) => (read.folder.documents.get(file) as { spec?: Spec } | null)?.spec ?? {};
  const { settings: _declared, ...manifest } = specOf('nemia.yaml');
  const parts: FilledPart[] = [
    {
      kind: 'factory',
      name: null,
      file: 'nemia.yaml',
      spec: manifest,
      texts: textFiles(manifest, { instruction: 'NEMIA.md', rules: FACTORY_RULES_FILE }, read),
    },
  ];
  for (const name of namesOf(read, 'agents', 'agent.yaml')) {
    const file = `agents/${name}/agent.yaml`;
    const spec = specOf(file);
    parts.push({ kind: 'agent', name, file, spec, texts: textFiles(spec, { instructions: `agents/${name}/instructions.md` }, read) });
  }
  for (const name of namesOf(read, 'programs', 'program.yaml')) {
    const file = `programs/${name}/program.yaml`;
    parts.push({ kind: 'program', name, file, spec: specOf(file), texts: {} });
  }
  return parts;
}

/** The spec of `part` with its settings filled, and the words of its `Text` key, from its file or its spec, filled; undefined for none. */
function partFilled(part: FilledPart, read: TemplateRead, fill: Fill) {
  const spec = substitute(part.spec, fill.declared, fill.held) as Spec;
  const words = (key: string) => {
    const file = part.texts[key];
    if (file !== undefined) return settingsWritten(read.text(file), fill.declared, fill.held, WHERE);
    const own: unknown = spec[key];
    return own === undefined ? undefined : lineOf(own);
  };
  return { spec, words };
}

/** The bytes of `value`'s file (`{path}`), else of `file` when the template holds it, else none: a schema, carried as it is. */
function carriedOr(value: unknown, file: string, read: TemplateRead) {
  if (isMap(value) && typeof value.path === 'string') return read.text(value.path);
  if (value !== undefined) return typeof value === 'string' ? value : JSON.stringify(value);
  return read.folder.files.includes(file) ? read.text(file) : undefined;
}

/**
 * A fence key's value as its line writes it: a tool list whole, each `{ path }` item in it replaced by the lines of the template's file it
 * names (`withSharedLines`), so the factory's tree holds the full list; a word as it is. A file that is no list of strings, which the
 * lint refuses before a render, gives none.
 */
function fenceLine(value: unknown, read: TemplateRead) {
  if (!Array.isArray(value)) return lineOf(value);
  const items = listItemsOf(value);
  const linesOf = Object.fromEntries(items.flatMap((item) => ('path' in item ? [[item.path, read.lines(item.path) ?? []]] : [])));
  return lineOf(withSharedLines(items, linesOf));
}

/**
 * What a block's `env` and `options` pass through, as the folder's files write them: each variable's value as text, each flag's as text,
 * `true` or a list of text. Refused into `refusals`: a value of neither shape (`false`, a map).
 */
function passedOf(where: string, name: string, block: Spec, refusals: string[]) {
  const env: Record<string, string> = {};
  const options: Record<string, PassedOption> = {};
  for (const [key, value] of Object.entries(isMap(block.env) ? block.env : {})) env[key] = String(value);
  for (const [key, value] of Object.entries(isMap(block.options) ? block.options : {})) {
    if (value === true) options[key] = true;
    else if (Array.isArray(value)) options[key] = value.map(String);
    else if (typeof value === 'string' || typeof value === 'number') options[key] = String(value);
    else
      refusals.push(
        `${where}: \`${name}.options.${key}\` is ${JSON.stringify(value)}, and a flag takes text, true for the flag alone, or a list of text. Correct it, and apply again.`,
      );
  }
  return {
    ...(Object.keys(env).length > 0 && { env }),
    ...(Object.keys(options).length > 0 && { options }),
  } satisfies HarnessPassed;
}

/** The keys the block `block` of the harness `name` writes as today's lines name them, and what it passes through (`passedOf`). */
function blockLines(where: string, name: string, block: Spec, read: TemplateRead, refusals: string[]) {
  const keys: Record<string, string> = {};
  for (const key of BLOCK_WORDS) if (block[key] !== undefined) keys[key] = lineOf(block[key]);
  if (isMap(block.fence)) for (const [key, value] of Object.entries(block.fence)) keys[key] = fenceLine(value, read);
  return { keys, passed: passedOf(where, name, block, refusals) };
}

/**
 * The keys of the block `blocks[harness]` as today's lines name them: its model, effort and context, and each fence key under its own name
 * (`permissionMode`, `sandbox`, a tool list), and what it passes through (`env`, `options`). Refused into `refusals`: a block of another
 * harness than the one it runs on, since today's folder holds the keys of one.
 */
function blockKeys(where: string, blocks: Spec, harness: string, read: TemplateRead, refusals: string[]) {
  let held: ReturnType<typeof blockLines> = { keys: {}, passed: {} };
  for (const [name, block] of Object.entries(blocks)) {
    if (!isMap(block)) continue;
    if (name === harness) held = blockLines(where, name, block, read, refusals);
    else
      refusals.push(
        `${where}: \`${name}:\` is a block for ${name}, and this runs on ${harness}: a factory's folder holds the keys of the harness it runs on alone. Remove the block, or run it on ${name}.`,
      );
  }
  return held;
}

/** The blocks of a spec: every key but `known`, each a harness's. */
const blocksOf = (spec: Spec, known: readonly string[]) => Object.fromEntries(Object.entries(spec).filter(([key]) => !known.includes(key)));

/** The workflow `name`'s folder, into `out`: every file carried as it is, its settings read when the workflow loads. */
function renderWorkflow(name: string, read: TemplateRead, out: Rendered) {
  const folder = `${WORKFLOWS}/${name}/`;
  for (const file of read.folder.files) if (file.startsWith(folder)) out.copies.push({ path: file, from: file });
}

/** The views an agent's block carries: the key, its file in the template's agent folder, and its ending beside the agent's file. */
const AGENT_VIEWS = [
  { key: 'view', carried: 'view.json', ext: '.view.json' },
  { key: 'gateView', carried: 'gate-view.json', ext: '.gate-view.json' },
] as const;

/** The agent `name`, filled, as its file, and its output schema and its views beside it, into `out`. */
function renderAgentOf(name: string, { spec, words }: ReturnType<typeof partFilled>, read: TemplateRead, out: Rendered) {
  const where = `agents/${name}/agent.yaml`;
  const harness = typeof spec.harness === 'string' ? spec.harness : DEFAULT_HARNESS;
  const block = blockKeys(
    where,
    blocksOf(spec, ['role', 'description', 'instructions', 'skills', 'mcp', 'overridable', 'output', 'view', 'gateView', 'harness']),
    harness,
    read,
    out.refusals,
  );
  const keys: Record<string, string> = block.keys;
  if (typeof spec.harness === 'string') keys.harness = spec.harness;
  const output = carriedOr(spec.output, `agents/${name}/output.schema.json`, read);
  if (output !== undefined) {
    keys.output = `${name}.schema.json`;
    out.files.push({ path: `${WORKFLOWS}/${AGENTS_FOLDER}/${name}.schema.json`, text: output });
  }
  for (const { key, carried, ext } of AGENT_VIEWS) {
    const view = carriedOr(spec[key], `agents/${name}/${carried}`, read);
    if (view === undefined) continue;
    keys[key] = `${name}${ext}`;
    out.files.push({ path: `${WORKFLOWS}/${AGENTS_FOLDER}/${name}${ext}`, text: view });
  }
  const draft: AgentDraft = {
    name,
    role: String(spec.role),
    description: String(spec.description),
    skills: spec.skills === undefined ? null : lineOf(spec.skills),
    mcp: spec.mcp === undefined ? null : lineOf(spec.mcp),
    overridable: spec.overridable === undefined ? null : lineOf(spec.overridable),
    ...(Object.keys(block.passed).length > 0 && { passed: block.passed }),
    keys,
    body: words('instructions') ?? '',
  };
  try {
    out.files.push({ path: `${WORKFLOWS}/${AGENTS_FOLDER}/${name}.md`, text: renderAgent(draft) });
  } catch (err) {
    out.refusals.push(`${where}: ${(err as Error).message}`);
  }
}

/** The names of the folders of `holder` (`workflows`, `agents`) whose document `leaf` the template holds, sorted. */
const namesOf = (read: TemplateRead, holder: string, leaf: string) =>
  read.folder.files
    .filter((file) => file.startsWith(`${holder}/`) && file.endsWith(`/${leaf}`) && file.split('/').length === 3)
    .flatMap((file) => {
      const [, name] = file.split('/');
      return name === undefined ? [] : [name];
    })
    .sort();

/**
 * The factory's rules `rules`, where the template has any, into `RULES.md` of the tree. Refused by name, nothing to write: rules that
 * open with a frontmatter block (`factoryRulesRefusal`), since they only add words to what an agent is told.
 */
function renderRules(rules: string | undefined, out: Rendered) {
  if (!rules?.trim()) return;
  const refused = factoryRulesRefusal(FACTORY_RULES_FILE, rules);
  if (refused) out.refusals.push(`${refused} Mend the template, and apply again.`);
  else out.files.push({ path: FACTORY_RULES_FILE, text: `${rules.trim()}\n` });
}

/**
 * The template `read`, which passes its check, rendered with `settings` into the files of a factory's tree: each workflow's steps, each
 * agent, each skill carried whole (a `skill.yaml` left behind: what it fetches is refused by the check), `factory.json` holding every
 * workflow, the manifest's hires, its revisions policy, its card triggers whose selector renders non-empty, its label values and its
 * programs, the template's access (`roles/`, `rolebindings/`, `clusterrolebindings/`) copied as it is to the same paths at the tree's
 * root, the template's `home/` carried whole into the tree's `home/` (`HOME_FOLDER`), `NEMIA.md` from the manifest's instruction or
 * the template's own, and `RULES.md` from its rules, as `renderRules` writes them. Refused, each by name, nothing to write: what
 * `renderAgent` or `renderRules` refuses, an expression in a document, an agent's instructions, `NEMIA.md` or `RULES.md` that names no
 * setting the manifest declares, and a block of a harness the agent does not run on.
 * @param read The template as read, which passes its check.
 * @param settings The settings' values to render with, by name: the manifest's declared ones are read, the others are the workflows'.
 * @param builtin The builtin workflows (`BUILTIN_WORKFLOW_NAMES`), which the factory lists beside the template's own.
 */
export function renderFactory(read: TemplateRead, settings: Settings, builtin: readonly string[]) {
  const declared = (read.folder.documents.get('nemia.yaml') as { spec?: { settings?: SettingsDeclared } } | null)?.spec?.settings ?? {};
  const fill: Fill = { declared, held: settings };
  const filled = filledParts(read).map((part) => ({ kind: part.kind, name: part.name ?? '', ...partFilled(part, read, fill) }));
  const own = filled.find((part) => part.kind === 'factory');
  const manifest = own?.spec ?? {};
  const hires = Object.fromEntries(Object.entries(isMap(manifest.hires) ? manifest.hires : {}).map(([k, v]) => [k, String(v)]));
  const workflows = namesOf(read, WORKFLOWS, 'WORKFLOW.md');
  const revisions = REVISIONS_POLICIES.find((p) => p === manifest.revisions);
  const writtenSpec = (read.folder.documents.get('nemia.yaml') as { spec?: Spec } | null)?.spec;
  const triggers = renderedTriggers(manifest.triggers, writtenSpec?.triggers);
  const keys = renderedKeys(manifest, writtenSpec, workflows);
  const wiring: Wiring = {
    workflows: [...new Set([...workflows, ...builtin])].sort(),
    hires,
    ...(revisions === undefined ? {} : { revisions }),
    ...triggers.wiring,
    ...keys.wiring,
  };
  const out: Rendered = {
    files: [],
    copies: [],
    wiring,
    refusals: [...triggers.refused, ...keys.refused],
  };
  const programs = renderedPrograms(filled.filter((part) => part.kind === 'program'));
  Object.assign(out.wiring, programs.wiring);
  out.refusals.push(...programs.refused);
  if (workflows.includes(CARRIED_FOLDER))
    out.refusals.push(
      `${WORKFLOWS}/${CARRIED_FOLDER}/WORKFLOW.md: ${CARRIED_FOLDER}/ beside the workflows is the folder of carried files, the template's own ${CARRIED_FOLDER}/ rendered, and no workflow has its name. Rename the workflow's folder, and apply again.`,
    );
  for (const workflow of workflows) renderWorkflow(workflow, read, out);
  for (const part of filled) if (part.kind === 'agent') renderAgentOf(part.name, part, read, out);
  for (const file of read.folder.files) out.copies.push(...copiesOf(file));
  const instruction = own?.words('instruction');
  if (instruction !== undefined) out.files.push({ path: 'NEMIA.md', text: `${instruction.trim()}\n` });
  renderRules(own?.words('rules'), out);
  out.files.push({ path: 'factory.json', text: `${JSON.stringify(out.wiring, null, 2)}\n` });
  return out;
}
