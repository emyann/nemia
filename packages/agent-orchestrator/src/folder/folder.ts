/**
 * A folder of markdown is a workflow: its step files (`stepFiles`, its `WORKFLOW.md` page and a `README.md` left out), the names a
 * step and the folders beside it may take, and `parseFolder`, which reads every step and checks them together.
 */
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import {
  AGENTS_FOLDER,
  CARRIED_FOLDER,
  FRONTMATTER,
  isReadme,
  causePlaced,
  isWorkflowPage,
  refuse,
  SKILLS_FOLDER,
  type FileCause,
  stepField,
  type StepSpec,
  WorkflowError,
} from '../step/step.ts';
import {
  blockKept,
  FRONTMATTER_AT,
  frontmatterOfValues,
  frontmatterValues,
  filePlacesOf,
  readFrontmatter,
  renderFrontmatter,
  type FrontmatterPair,
  type FrontmatterValue,
} from '../frontmatter/frontmatter.ts';
import { memoryQuantityRefusal } from 'agent-runtime/vocabulary';
import { checksOf, checksWritten } from '../check/index.ts';
import {
  declarationsOf,
  listRefusal,
  type LoadFacts,
  oneSettingOf,
  SettingError,
  type SettingsDeclared,
  type SettingsHeld,
  settingsWritten,
} from '../setting/setting.ts';
import { suggestionsOf } from '../suggestion/suggestion.ts';
import { flowOrdered, orderSteps, parseWorkflow, stepModelRefusal, validate, type ModelLists } from '../workflow/index.ts';
import type { PageSetting, PageTake } from '../../contracts/workflow-page-written.contract.ts';
import type { Agents, SkillsFound } from '../agents/agents.ts';
import type { WorkflowNameReason } from '../../contracts/reserved-name.contract.ts';
import type { WorkflowDirRefusal } from '../../contracts/workflow-dir.contract.ts';
import type { WorkflowVersionRefusal } from '../../contracts/workflow-version.contract.ts';
import type { WorkflowPageWrittenOf } from '../../contracts/workflow-page-written.contract.ts';
import type { WorkflowPageRefusalOf, WorkflowPageRefusalReason } from '../../contracts/workflow-page-refusal.contract.ts';

export type { WorkflowThere, VersionRefused } from '../../contracts/workflow-version.contract.ts';

/**
 * Why `name` cannot be a step's name, or `undefined` when it can. A step is its file, `<name>.md`, in its workflow's folder, and other
 * steps name it in `after:`, `consumes:`, `resume:` and `loop:`: so a name is one file's in that folder, not hidden, not the page's or
 * a README's, and one a list can hold. What `writeWorkflow` refuses a step with before it writes; a folder read from disk has its
 * names from its files already.
 * @param name The name asked for, as given: anything, since a writer's draft is not typed.
 */
export function stepNameRefusal(name: unknown) {
  const fix = 'Name it as its file is named, without .md — implement, say.';
  if (typeof name !== 'string' || !name.trim())
    return `A step has no name, and a step is named by its file in the workflow's folder. ${fix}`;
  const as = `\`${name}\` is not a step's name:`;
  if (/[\\/]/.test(name)) return `${as} a step is a file in its workflow's folder, and a slash names a file in another. ${fix}`;
  // oxlint-disable-next-line no-control-regex -- a name holding a control character is refused, so the class must name them
  if (/[\u0000-\u001f\u007f]/.test(name))
    return `${as} it holds a control character — ${JSON.stringify(name)} — which a line of frontmatter cannot. ${fix}`;
  if (name.startsWith('.'))
    return `${as} a name that starts with a dot is a hidden file, which a person listing the folder does not see. ${fix}`;
  if (name !== name.trim())
    return `${as} \`after:\` trims every name it lists, so no step could wait on it. Write it without the spaces around it.`;
  if (name.includes(',')) return `${as} \`after:\` and \`consumes:\` split on every comma, so no step could wait on it. ${fix}`;
  if (/\.md$/i.test(name)) return `${as} it is a file's name, and a step is named without its .md: \`${name.slice(0, -3)}\`.`;
  if (isReadme(`${name}.md`) || isWorkflowPage(`${name}.md`))
    return `${as} ${name}.md is not a step: WORKFLOW.md says what the workflow is for, and a README is people's documentation, never read. ${fix}`;
  if (new TextEncoder().encode(`${name}.md`).length > 255) return `${as} ${name}.md is longer than a file's name may be, 255 bytes. ${fix}`;
  return undefined;
}

/**
 * Where the agents a workflow's steps name are: `agents/`, beside the workflow's folder — `workflows/agents` for `workflows/dev`.
 * @param workflowDir The workflow's folder.
 */
export const agentsDir = (workflowDir: string) => path.join(path.dirname(path.resolve(workflowDir)), AGENTS_FOLDER);

/**
 * Why `dir` is not a workflow because it is the folder of agents, of skills or of carried files, or `undefined` for one with another
 * name.
 * @param dir The folder named as a workflow.
 */
export function agentsFolderRefusal(dir: string) {
  if (path.basename(path.resolve(dir)) === CARRIED_FOLDER) {
    return `${dir} is ${CARRIED_FOLDER}/, the folder of the files the workflows beside it share — a run freezes it beside its workflow's folder, so no workflow has its name. Name a workflow beside it, or give yours another name.`;
  }
  if (path.basename(path.resolve(dir)) === SKILLS_FOLDER) {
    return `${dir} is ${SKILLS_FOLDER}/, the folder of the skills the agents beside it give — each folder in it is a skill, not a step, so no workflow has its name. Name a workflow beside it, or give yours another name.`;
  }
  if (path.basename(path.resolve(dir)) !== AGENTS_FOLDER) return undefined;
  return `${dir} is ${AGENTS_FOLDER}/, the folder of the agents the workflows beside it name — its files are agents, not steps, so no workflow has its name. Name a workflow beside it, or give yours another name.`;
}

/**
 * The code of a refused workflow's name: `Reserved` for a folder kept beside the workflows (`agentsFolderRefusal`), else
 * `FieldValueInvalid`. Pure, and proved by `contracts/reserved-name.contract.ts`.
 * @param name The name refused.
 */
export const workflowNameReason: WorkflowNameReason = (name) =>
  name === AGENTS_FOLDER || name === SKILLS_FOLDER || name === CARRIED_FOLDER ? 'Reserved' : 'FieldValueInvalid';

/**
 * The cause of a folder refused as a workflow's (`agentsFolderRefusal`, `workflowDirRefusal`): `Reserved` at `name` for a folder kept
 * beside the workflows, else `FieldValueInvalid`, about the folder as a whole.
 * @param dir The folder refused.
 * @param message The refusal's words.
 */
export function folderCause(dir: string, message: string) {
  const reason = workflowNameReason(path.basename(path.resolve(dir)));
  return { reason, ...(reason === 'Reserved' && { field: 'name' }), message } satisfies FileCause;
}

/**
 * The refusal of a file that is a link, where a folder's files are meant to be its own: `what` says whose, and what following it would do.
 * `writeWorkflow`'s words for a linked step, and `loadAgents`' for a linked agent.
 * @param file The path of the file that is a link.
 * @param what Whose the file is and what following the link would do, as the rest of a sentence.
 */
export const linkRefusal = (file: string, what: string) =>
  `${file} is a link, and ${what} Replace the link with a file of its own — remove the link and copy what it pointed at into its place, rm <file> && cp <target> <file> — or take it out of the folder.`;

/**
 * Why removing the workflow at `dir` would leave something unable to go on, one sentence per thing that still needs it, each naming the
 * command that frees it: a run that froze no steps at its start and reads them from the folder (`run`), a card queued to start on it
 * (`card`), and a factory that offers its name with nothing else to give under it, with its hires into it (`factory`).
 */
export const stillNeeded = {
  run: (id: string, dir: string) =>
    `run ${id} froze no workflow at its start and reads its steps from ${dir}: nemia delete runs/${id} forgets it.`,
  card: (name: string, dir: string) =>
    `card ${name} is queued to start on ${dir}: nemia inbox queue ${name} --off takes it back, and nemia inbox queue ${name} --workflow <w> then queues it on another.`,
  factory: (factory: string, name: string, hires: readonly string[]) =>
    `factory ${factory} offers ${name}, and none of its repositories has a workflow of that name: ${[
      ...hires.map((hire) => `nemia delete hires/${hire.replace('/', '.')} -n ${factory}`),
      `nemia edit factories/${factory}`,
    ].join(', then ')}.`,
};

/**
 * What a refusal of a write over something there adds: the version it is at, which a write given it changes; nothing for none.
 * @param version The version of what is there, or null where it has none.
 */
export const takenAt = (version: string | null) =>
  version === null ? '' : `: it is at version ${version}, and a write given that version changes it`;

/**
 * Why a write or a removal (`does`) of the workflow folder `dir` given the version `version` it was read at does nothing: the folder is at
 * `now` since (`workflowVersion`), so a step, the WORKFLOW.md or another of its files there changed, and what it holds would go unseen.
 */
export const workflowStale = {
  write: (dir: string, version: string, now: string) =>
    `${dir} has changed since it was read at version ${version}: a step, the WORKFLOW.md or another of its files there was edited, added or removed, and this save would write over it. Nothing was written. Read the folder again (it is at version ${now}), make the change on what it holds now, and save that.`,
  remove: (dir: string, version: string, now: string) =>
    `${dir} has changed since it was read at version ${version}: a step, the WORKFLOW.md or another of its files there was edited, added or removed, and removing it now would remove what was not seen. Nothing was removed. Read the folder again (it is at version ${now}), and remove it as it is now.`,
};

/**
 * Why a new workflow is not written to `dir`, which is there already: a workflow at version `version`, which a write given it changes, or
 * a file that is no workflow (`version` null).
 * @param dir The folder written to.
 * @param version The version of the workflow there, or null for a file that is no workflow.
 */
export const workflowTaken = (dir: string, version: string | null) =>
  version === null
    ? `${dir} is there, and is not a workflow: a workflow is a folder of steps. Name the workflow otherwise.`
    : `${dir} is a workflow already, at version ${version}: a write given that version changes it. Give the new one another name, or write this one with that version.`;

/**
 * Why the workflow at `dir` is not removed while `users` need it (`stillNeeded`): each of them, and that nothing was removed.
 * @param dir The workflow's folder.
 * @param users One sentence for each thing that still needs it, each naming the command that frees it.
 */
export const workflowInUse = (dir: string, users: readonly string[]) => `${dir} is still needed: ${users.join(' ')} Nothing was removed.`;

/**
 * Why a workflow written to `dir` with no steps is refused: a workflow has one at least.
 * @param dir The folder written to.
 */
export const noStepsRefusal = (dir: string) =>
  `no steps to write to ${dir}, and a workflow has at least one. To remove the workflow, remove its folder.`;

/**
 * Why a workflow with two steps named `name` is refused: a step is its file.
 * @param name The name two steps share.
 */
export const twiceRefusal = (name: string) => `two steps are named ${name}, and a step is its file, ${name}.md. Rename one of them.`;

/**
 * The files of a folder that are steps: every `.md` but its page (`WORKFLOW.md`) and a README, sorted.
 * @param entries The names the folder holds.
 */
export const stepFiles = (entries: readonly string[]) =>
  entries.filter((f) => f.endsWith('.md') && !isReadme(f) && !isWorkflowPage(f)).sort();

/**
 * What a factory gives one workflow's steps: the agents it hires into them — the factory's name, the workflow's (its folder's name, as a
 * hire names it) and the agent each step is hired, by step — and its rules, the words every step with an agent is told (`rules`), none
 * when it keeps none, and whether the factory works on a repository (`factory.repository`, read in a step's text); true where it is not
 * said.
 */
export type Fills = {
  factory: string;
  workflow: string;
  agents: Readonly<Record<string, string>>;
  rules?: string;
  settings?: Readonly<Record<string, string | number | boolean>>;
  repository?: boolean;
};

/**
 * The agents a workflow's steps may name and the skills they may be given, found where a run of the folder looks: what its steps are
 * parsed against (`parseFolder`), found by the Agent and Skill doors (`agents.found`, `skills.found`), or by their files layers for a
 * synchronous reader (`loadWorkflows`, `workflows.store.ts`).
 */
export type Found = { readonly agents: Agents; readonly skills: SkillsFound };

/**
 * The step `name` rendered as `text`, without its `agent:` line where it names the very agent `fills` hires into it: a draft read with
 * its factory's hires is resolved with the hired agent, and a step whose own file named it too would be refused as hired twice
 * (`attachedAgent`), so the line can only be the hire's. Any other step as it is.
 * @param name The step's name.
 * @param text The step's file, as written.
 * @param fills What a factory gives the workflow's steps, or undefined where none gives any.
 */
export function hiredLineOut(name: string, text: string, fills: Fills | undefined) {
  const hire = hireOf(fills, name);
  if (hire === undefined) return text;
  const end = text.startsWith('---\n') ? text.indexOf('\n---\n', 3) : -1;
  if (end < 0) return text;
  const lines = text.slice(4, end + 1).split('\n');
  const kept = lines.filter((line) => line !== `agent: ${hire.agent}`);
  if (kept.length === lines.length) return text;
  return `---\n${kept.join('\n')}${text.slice(end + 1)}`;
}

/**
 * The hire `fills` makes into the step `step`, or undefined for none.
 * @param fills What a factory gives the workflow's steps, or undefined where none gives any.
 * @param step The step's name.
 */
export function hireOf(fills: Fills | undefined, step: string) {
  if (!fills || !Object.hasOwn(fills.agents, step)) return undefined;
  const agent = fills.agents[step];
  if (agent === undefined) return undefined;
  return { agent, factory: fills.factory, step: `${fills.workflow}/${step}` };
}

/**
 * A folder's steps from the text of their files, `[name, text]` a step, checked as a folder on disk is checked: each step parsed, in the
 * order of its file's name as a folder lists them, then the ways the steps do not form a workflow (`validate`), and in the order they run.
 * Pure: `read` answers for a file beside the steps, and `agents` are those `agent:` may name, as `parseWorkflow`'s are. `fills` are the
 * agents a factory hires into the steps (`Fills`), each handed to its step as `parseWorkflow`'s `hired`, and its rules, handed to every
 * step.
 *
 * What `loadWorkflows` reads a folder with, and what `writeWorkflow` checks one with before a byte of it is written: one reading, so a
 * folder written is refused for what a folder read would be, in the same words.
 * @param files Each step's name and the text of its file.
 * @param read The text of a file beside the steps by its path, or undefined where it cannot be read; none where not given.
 * @param agents The agents `agent:` may name; none where not given.
 * @param skills The skills those agents may be given; none where not given.
 * @param fills The agents a factory hires into the steps, its rules and the values of its settings; none where not given. A step's
 *   setting expressions are written with them when the folder is read (`stepFilled`), against the settings the folder's page declares.
 * @param lists The models each harness lists, as the store recorded them: each step's model, its agent's where it names none, is judged
 *   against its harness's (`stepModelRefusal`); none where not given, and then no model is judged.
 * @param started The page of a workflow this one may start, by its name, as the folder beside this one holds it; none where not given,
 *   and then no node's handing is judged against what the workflow it starts takes.
 */
export function parseFolder(
  files: ReadonlyArray<readonly [name: string, text: string]>,
  read?: (file: string) => string | undefined,
  agents?: Agents,
  skills?: SkillsFound,
  fills?: Fills,
  lists?: ModelLists,
  started?: (workflow: string) => string | undefined,
) {
  const byFile = [...files].sort(([a], [b]) => (`${a}.md` < `${b}.md` ? -1 : `${a}.md` > `${b}.md` ? 1 : 0));
  const declared = pageSettings(read?.('WORKFLOW.md'));
  const steps: StepSpec[] = [];
  const causes: FileCause[] = [];
  const places = byFile.map(([name, text]) => ({ name, ...filePlacesOf(name, text) }));
  const spots = places.flatMap(({ name, keys }) => keys.map(({ key, line, column }) => ({ field: stepField(name, key), line, column })));
  const words = places.flatMap(({ name, words }) => words.map(({ key, ...word }) => ({ ...word, field: stepField(name, key) })));
  const placed = (found: readonly FileCause[]) => found.map((cause) => causePlaced(cause, spots, words)) as FileCause[];
  for (const [name, text] of byFile) {
    try {
      const step = parseWorkflow(
        name,
        stepFilled(name, text, declared, fills?.settings, { repository: fills?.repository ?? true }),
        read,
        agents,
        skills,
        hireOf(fills, name),
        fills?.rules,
      );
      const refused = stepModelRefusal(step, lists);
      if (refused !== undefined) refuse(refused);
      steps.push(step);
    } catch (err) {
      if (!(err instanceof WorkflowError)) throw err;
      causes.push(...err.causes.map((cause) => ({ ...cause, field: stepField(name, cause.field) })));
    }
  }
  const [first, ...rest] = placed(causes);
  if (first !== undefined) throw new WorkflowError([first, ...rest]);
  const page = pageHanding(read?.('WORKFLOW.md'));
  pageSuggestions(read?.('WORKFLOW.md') ?? '');
  try {
    validate(
      steps,
      { takes: page.takes.map(({ name, optional }) => ({ name, optional })), handsBack: page.handsBack },
      started === undefined
        ? undefined
        : (workflow) => {
            const text = started(workflow);
            return text === undefined ? undefined : pageHanding(text).takes.map(({ name, optional }) => ({ name, optional }));
          },
    );
  } catch (err) {
    if (!(err instanceof WorkflowError)) throw err;
    const [one, ...more] = placed(err.causes);
    throw new WorkflowError([one ?? err.causes[0], ...more]);
  }
  return orderSteps(flowOrdered(steps)) satisfies StepSpec[];
}

/**
 * What a workflow's page says of the handing: what a run takes (`takes:`, a map from the thing's name to its `description` and whether
 * it is `optional`) and what it hands back (`handsBack:`, a list of names). A declaration that does not read is refused, naming the key
 * to mend.
 * @param page The text of the folder's WORKFLOW.md, or undefined where it has none.
 */
export function pageHanding(page: string | undefined) {
  if (page === undefined) return { takes: [] as PageTake[], handsBack: [] as string[] };
  const { takes, handsBack } = workflowPageParts(page);
  return { takes: takesOf(takes), handsBack: handsBackOf(handsBack) };
}

/**
 * What a workflow's page suggests starts it (`suggests:`), none where it says nothing; one that does not read is refused, naming it.
 * @param page The text of the folder's WORKFLOW.md, empty where it has none.
 */
export function pageSuggestions(page: string) {
  const others: Readonly<Record<string, unknown>> = workflowPageParts(page).others;
  return suggestionsOf(others.suggests);
}

/** The things a page's `takes:` names, each with its `description:` and `optional:`; a declaration that does not read is refused. */
function takesOf(takes: unknown) {
  if (takes === undefined) return [];
  if (takes === null || typeof takes !== 'object' || Array.isArray(takes)) {
    refuse({
      reason: 'FieldValueInvalid',
      field: 'page.takes',
      message:
        "WORKFLOW.md's `takes:` is a map from each thing's name to its `description:` and `optional:`: write `takes:` then, indented, `<name>:` and its lines.",
    });
  }
  return Object.entries(takes).map(([name, value]) => {
    const given = value === null ? {} : value;
    if (typeof given !== 'object' || Array.isArray(given)) {
      refuse({
        reason: 'FieldValueInvalid',
        field: `page.takes.${name}`,
        message: `WORKFLOW.md's \`takes: ${name}\` is a map of \`description:\` and \`optional:\`: write them indented under ${name}, or leave it blank.`,
      });
    }
    const { description = '', optional = false } = given as { description?: unknown; optional?: unknown };
    if (typeof description !== 'string' || typeof optional !== 'boolean') {
      refuse({
        reason: 'FieldValueInvalid',
        field: `page.takes.${name}`,
        message: `WORKFLOW.md's \`takes: ${name}\` says \`description:\` in words and \`optional:\` as true or false: mend the line.`,
      });
    }
    return { name, description, optional } satisfies PageTake;
  });
}

/** The names a page's `handsBack:` lists; a declaration that does not read is refused. */
function handsBackOf(handsBack: unknown) {
  if (handsBack === undefined) return [];
  if (!Array.isArray(handsBack) || handsBack.some((x) => typeof x !== 'string')) {
    refuse({
      reason: 'FieldValueInvalid',
      field: 'page.handsBack',
      message:
        "WORKFLOW.md's `handsBack:` is a list of the names of things its nodes produce: write `handsBack: [<name>, …]`, or delete the line.",
    });
  }
  return handsBack as string[];
}

/** Where a workflow's settings are declared, as a refusal names it. */
const PAGE_SETTINGS = "WORKFLOW.md's settings:";

/**
 * The settings a workflow's page declares, none where it has no page or none declared. A declaration that does not read is refused,
 * at the setting to mend (`page.settings.<name>`), or at `page.settings` where it is no map.
 * @param page The text of the folder's WORKFLOW.md, or undefined where it has none.
 */
export function pageSettings(page: string | undefined) {
  if (page === undefined) return {} as SettingsDeclared;
  const given = workflowPageParts(page).settings;
  const read = declarationsOf(given, PAGE_SETTINGS);
  if (read.error !== undefined) {
    const field = read.setting === undefined ? 'page.settings' : `page.settings.${read.setting}`;
    refuse({ reason: 'FieldValueInvalid', field, message: read.error });
  }
  return read.declared;
}

/** Whether a step key that renders blank is no line at all: a blank `checkMemory:`, `memoryRequest:`, `relabel:` or `mcp:`. */
const blankAsked = (key: string, value: unknown) =>
  (key === 'checkMemory' || key === 'memoryRequest' || key === 'relabel' || key === 'mcp') &&
  (Array.isArray(value) ? value.map(String).join(', ') : String(value)).replaceAll(',', '').trim() === '';

/** `value`, a frontmatter value, with each expression in each of its strings written. */
function valueFilled(
  value: FrontmatterValue,
  declared: SettingsDeclared,
  held: SettingsHeld | undefined,
  facts: LoadFacts | undefined,
  // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
): FrontmatterValue {
  if (typeof value === 'string') return settingsWritten(value, declared, held, PAGE_SETTINGS, facts);
  if (Array.isArray(value)) return value.map((item) => valueFilled(item as FrontmatterValue, declared, held, facts));
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, valueFilled(inner, declared, held, facts)]));
}

/** The keys whose value is an amount of memory. */
const MEMORY_KEYS: ReadonlySet<string> = new Set(['memory', 'memoryRequest', 'checkMemory']);

/**
 * Refuses, by the setting's name, a memory amount written wholly as one setting that fills to no quantity: past here the amount is text,
 * and no reader could say which setting to mend.
 * @param key The key whose value it is.
 * @param value The value as written.
 * @param written The value with its expression written.
 */
function memoryNamed(key: string, value: FrontmatterValue, written: FrontmatterValue) {
  const name = MEMORY_KEYS.has(key) && typeof value === 'string' ? oneSettingOf(value) : undefined;
  if (name === undefined || typeof written !== 'string') return;
  const why = memoryQuantityRefusal(written);
  if (why === undefined) return;
  throw new SettingError(
    `the setting ${name} is ${JSON.stringify(written)}, and \`${key}:\` reads it as an amount of memory: ${why} Set it to a Kubernetes quantity, 256Mi say, with \`nemia edit factories/<factory>\` (under spec.settings), or remove it there to take the default.`,
    { reason: 'FieldValueInvalid', field: `settings.${name}` },
  );
}

/** Whether a frontmatter value is a map. */
const isMapped = (value: FrontmatterValue): value is { readonly [key: string]: FrontmatterValue } =>
  typeof value !== 'string' && !Array.isArray(value);

/**
 * The `checks:` of a step, `value` as written and `written` with its expressions written: a check whose `memoryRequest:` came out blank
 * names none, as a step's does, and one that came out no quantity is refused (`memoryNamed`).
 */
const checksAsked = (value: FrontmatterValue, written: FrontmatterValue) => {
  if (!Array.isArray(value) || !Array.isArray(written)) return written;
  return written.map((check: FrontmatterValue, i) => {
    const own = value[i] as FrontmatterValue;
    if (!isMapped(check) || !isMapped(own) || check.memoryRequest === undefined || own.memoryRequest === undefined) return check;
    const { memoryRequest, ...rest } = check;
    if (blankAsked('memoryRequest', memoryRequest)) return rest;
    memoryNamed('memoryRequest', own.memoryRequest, memoryRequest);
    return check;
  });
};

/**
 * The step file `name`, `text` with each setting expression written: the frontmatter filled value by value and written again as a
 * factory's writer writes a step's block (a blank `checkMemory:`, `memoryRequest:`, `relabel:` or `mcp:` left out, and a check's blank
 * `memoryRequest:`; a memory amount that is one setting and no quantity refused by the setting's name; `checks:` as the loader
 * resolves them, one turned off by an expression taken out), and a frontmatter holding no expression kept as written; the body filled as
 * text. A setting the page does not declare, of another type than the factory's value, or unset is refused naming the file.
 * @param name The step's name.
 * @param text The step's file, as written.
 * @param declared The settings the workflow's page declares.
 * @param held The values the factory holds; none where it holds none.
 * @param facts What the load knows (`factory.repository`); undefined leaves that expression as written.
 */
export function stepFilled(name: string, text: string, declared: SettingsDeclared, held: SettingsHeld | undefined, facts?: LoadFacts) {
  try {
    const found = FRONTMATTER_AT.exec(text);
    const head = found?.[0] ?? '';
    const body = settingsWritten(text.slice(head.length), declared, held, PAGE_SETTINGS, facts);
    const block = (found?.[3] ?? '').replace(/\r\n/g, '\n');
    if (!found || !block.includes('${{')) return `${head}${body}`;
    const file = `${name}.md`;
    const pairs = readFrontmatter(file, block).entries.flatMap(({ key, value }) => {
      const written = valueFilled(value, declared, held, facts);
      if (blankAsked(key, written)) return [];
      memoryNamed(key, value, written);
      const kept = key === 'checks' ? checksKept(path.posix.basename(file, '.md'), checksAsked(value, written)) : written;
      return [[key, kept] satisfies FrontmatterPair];
    });
    return `---\n${renderFrontmatter(pairs)}---\n${body}`;
  } catch (err) {
    if (err instanceof SettingError)
      refuse({
        reason: err.reason ?? 'FieldValueInvalid',
        ...(err.field === undefined ? {} : { field: err.field }),
        message: `${name}.md: ${err.message}`,
      });
    throw err;
  }
}

/**
 * What of the step file `name` a load fills with settings (`stepFilled`): each value of its frontmatter, and its body. A comment of its
 * frontmatter is none of it. A frontmatter that does not read is refused as the loader refuses it.
 * @param name The step's name.
 * @param text The step's file, as written.
 */
export function stepFills(name: string, text: string) {
  const found = FRONTMATTER_AT.exec(text);
  if (!found) return [text] satisfies FrontmatterValue[] as FrontmatterValue[];
  const values = readFrontmatter(`${name}.md`, (found[3] ?? '').replace(/\r\n/g, '\n')).entries.map(({ value }) => value);
  return [...values, text.slice(found[0].length)] satisfies FrontmatterValue[];
}

/** The `checks:` of the step `name` as the loader resolves them, written back. */
const checksKept = (name: string, checks: FrontmatterValue) => checksWritten(checksOf(name, undefined, JSON.stringify(checks)) ?? []);

/**
 * The page `text` with each setting expression written, for the part of it a reader takes whole (its `needs:`). Undeclared and mistyped
 * are refused as a step's are.
 * @param text The page's text.
 * @param held The values the factory holds; none where it holds none.
 */
export function pageFilled(text: string, held: SettingsHeld | undefined) {
  try {
    return settingsWritten(text, pageSettings(text), held, PAGE_SETTINGS);
  } catch (err) {
    if (err instanceof SettingError)
      refuse({
        reason: err.reason ?? 'FieldValueInvalid',
        ...(err.field === undefined ? {} : { field: err.field }),
        message: `WORKFLOW.md: ${err.message}`,
      });
    throw err;
  }
}

/**
 * Why `dir` cannot be a workflow's folder as the Workflow door is addressed by it (`WorkflowDir`), or null where it can: absolute and
 * normalized as `path.resolve` leaves it, so one folder has one id, not the root, and not the folder of agents or of skills beside the
 * workflows (`agentsFolderRefusal`). Pure, and proved by `contracts/workflow-dir.contract.ts`.
 * @param dir The folder's path.
 */
export const workflowDirRefusal: WorkflowDirRefusal = (dir) => {
  const fix = 'Name the folder as `workflowFolder` resolves it: an absolute path, as path.resolve leaves it.';
  if (!dir.startsWith('/')) return `${JSON.stringify(dir)} is not a workflow's folder: it is not absolute. ${fix}`;
  if (
    dir.includes('//') ||
    dir.includes('/./') ||
    dir.includes('/../') ||
    dir.endsWith('/.') ||
    dir.endsWith('/..') ||
    (dir.length > 1 && dir.endsWith('/'))
  )
    return `${JSON.stringify(dir)} is not a workflow's folder: resolving it would change it. ${fix}`;
  if (dir === '/') return `/ is not a workflow's folder: a workflow is a folder with a name. ${fix}`;
  if (
    dir === AGENTS_FOLDER ||
    dir.endsWith('/' + AGENTS_FOLDER) ||
    dir === SKILLS_FOLDER ||
    dir.endsWith('/' + SKILLS_FOLDER) ||
    dir === CARRIED_FOLDER ||
    dir.endsWith('/' + CARRIED_FOLDER)
  )
    return `${dir} is the folder of the agents, the skills or the carried files beside the workflows, not a workflow. Name a workflow beside it.`;
  return null;
};

/**
 * Why a write or a removal (`does`) of the workflow folder `dir`, given the version `given` it was read at, does nothing, judged against
 * what is there now (`there`), or null where it goes on: a new write over nothing goes; a write given a version where nothing is now is
 * `NotFound`; a write over a file, or over a folder with no version, `AlreadyExists` (`workflowTaken`); a removal of a folder with no
 * version `Invalid`; and an act given a version the folder is no longer at a `Conflict` (`workflowStale`). A removal where no folder is
 * goes on, to the remover's own refusal. Pure, and proved by `contracts/workflow-version.contract.ts`.
 * @param dir The workflow's folder.
 * @param does What is asked of it: a write or a removal.
 * @param there What is at the folder now: nothing, a file, or a folder at its version.
 * @param given The version the folder was read at, or undefined where none was given.
 */
export const workflowVersionRefusal: WorkflowVersionRefusal = (dir, does, there, given) => {
  if (there.kind === 'none') {
    if (does === 'write' && given !== undefined)
      return {
        kind: 'NotFound',
        message: `${dir} is not there: it was removed since it was read. Write it with no version to make it again.`,
      };
    return null;
  }
  if (there.kind === 'file') return does === 'write' ? { kind: 'AlreadyExists', message: workflowTaken(dir, null) } : null;
  if (given === undefined) {
    if (does === 'write') return { kind: 'AlreadyExists', message: workflowTaken(dir, there.version) };
    return {
      kind: 'Invalid',
      message: `${dir} is at version ${there.version}, and a removal is checked against the version it was read at, so a folder changed since is not removed unseen. Give that version to remove it.`,
    };
  }
  if (given !== there.version) return { kind: 'Conflict', message: workflowStale[does](dir, given, there.version) };
  return null;
};

/**
 * Whether a file's name is markdown, in any case, as the page (`isWorkflowPage`) and a draft's carried names (`carriedNameRefusal`) are
 * judged: a Workflow's spec carries markdown as its steps and its page, never among the folder's other files, and a whole write never
 * removes it.
 * @param name The file's name.
 */
export const isMarkdown = (name: string) => name.toLowerCase().endsWith('.md');

/**
 * A file's bytes as text a person can read, or null where they are not text (a NUL, or not UTF-8). A Workflow's spec carries the text
 * files of its folder (`spec.files`), and a write given them leaves every other file alone.
 * @param bytes The file's bytes.
 */
export function textIn(bytes: Uint8Array) {
  if (bytes.includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * A workflow's page read into its parts: the frontmatter's `description` and `needs` as written (not yet checked), its other keys,
 * and its body.
 * @public
 */
export type WorkflowPageParts = {
  readonly description: string | null;
  readonly needs: unknown;
  readonly settings: unknown;
  readonly takes: unknown;
  readonly handsBack: unknown;
  readonly body: string | null;
  readonly others: Readonly<Record<string, unknown>>;
  readonly error?: string;
};

/**
 * The parts of a workflow's page, `WORKFLOW.md`'s `text`: the frontmatter's `description:` (null where it is not text or is blank),
 * its `needs:` as written, its other keys, and the markdown below it, null where blank. A page with no frontmatter is a body alone. A
 * frontmatter that does not read says why in `error`, and the page is then a body alone. Pure.
 * @param text The page's text, frontmatter and all.
 */
export function workflowPageParts(text: string) {
  text = text.replace(/^\u{FEFF}/u, '').replace(/\r\n/g, '\n');
  const m = FRONTMATTER.exec(text);
  const rest = m ? text.slice(m[0].length) : text;
  const body = rest.trim() === '' ? null : rest;
  if (!m) {
    return {
      description: null,
      needs: undefined,
      settings: undefined,
      takes: undefined,
      handsBack: undefined,
      body,
      others: {},
    } satisfies WorkflowPageParts;
  }
  let values: unknown;
  try {
    values = frontmatterValues(m[1] ?? '');
  } catch (err) {
    return {
      description: null,
      needs: undefined,
      settings: undefined,
      takes: undefined,
      handsBack: undefined,
      body,
      others: {},
      error: err instanceof Error ? err.message : String(err),
    } satisfies WorkflowPageParts;
  }
  const { description, needs, settings, takes, handsBack, ...others } =
    values !== null && typeof values === 'object' && !Array.isArray(values) ? (values as Record<string, unknown>) : {};
  const line = typeof description === 'string' ? description.replace(/\n+$/, '') : '';
  return { description: line.trim() === '' ? null : line, needs, settings, takes, handsBack, body, others } satisfies WorkflowPageParts;
}

/**
 * The page a write of a workflow writes (`workflow-page-written`): each part it gives as given, each it leaves out the disk's, and nothing
 * where every part it gives says what the disk says already.
 * @param disk The page's parts on disk.
 * @param given The parts the write gives, each left out to keep the disk's.
 * @param same For each list given, whether it is the disk's.
 * @public
 */
export const workflowPageWritten: WorkflowPageWrittenOf = (disk, given, same) => {
  const descriptionKept = given.description === undefined || given.description === disk.description;
  const bodyKept = given.body === undefined || given.body === disk.body;
  const needsKept = given.needs === undefined || same.needs;
  const takesKept = given.takes === undefined || same.takes;
  const handsBackKept = given.handsBack === undefined || same.handsBack;
  const settingsKept = given.settings === undefined || same.settings;
  if (descriptionKept && bodyKept && needsKept && takesKept && handsBackKept && settingsKept) return undefined;
  return {
    description: given.description === undefined ? disk.description : given.description,
    needs: given.needs === undefined ? disk.needs : given.needs,
    takes: given.takes === undefined ? disk.takes : given.takes,
    handsBack: given.handsBack === undefined ? disk.handsBack : given.handsBack,
    settings: given.settings === undefined ? disk.settings : given.settings,
    body: given.body === undefined ? disk.body : given.body,
  };
};

/** The types a setting may declare, as the page says them. */
const SETTING_KINDS: readonly unknown[] = ['string', 'number', 'boolean'];

/**
 * The settings a page's `settings:` declares as a list by name, in the page's order, each with the parts a spec carries (type, what it is
 * for, default, the values it lists, group). Only a declaration that reads is listed: a map with a type of string, number or boolean and a
 * default, where it has one, of that kind of value, and a list of values, where it has one, that reads (`listRefusal`). One that does not
 * read is left out, the page's own loader refusing it (`status.error`), so the spec served for such a folder is still a Workflow's.
 * @param settings The page's `settings:` as its frontmatter reads it (`workflowPageParts`), or undefined.
 */
export function pageSettingsListed(settings: unknown) {
  if (settings === null || typeof settings !== 'object' || Array.isArray(settings)) return [] as PageSetting[];
  return Object.entries(settings as Record<string, unknown>).flatMap(([name, value]) => {
    const one = value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
    const scalar = ['string', 'number', 'boolean'].includes(typeof one.default);
    if (!SETTING_KINDS.includes(one.type) || (one.default !== undefined && !scalar) || listRefusal(name, one) !== undefined) return [];
    return [
      {
        name,
        type: one.type as PageSetting['type'],
        description: typeof one.description === 'string' ? one.description : '',
        ...(one.default !== undefined && { default: one.default as string | number | boolean }),
        ...(one.oneOf !== undefined && { oneOf: one.oneOf as NonNullable<PageSetting['oneOf']> }),
        ...(typeof one.group === 'string' && { group: one.group }),
      } satisfies PageSetting,
    ];
  });
}

/**
 * The keys a page's parts are written as, its other keys apart: each part that says something, and `settings` as the page has it where
 * the write leaves it so, a declaration that does not read among them, else the settings `written` lists.
 */
function pageKeys(written: NonNullable<ReturnType<WorkflowPageWrittenOf>>, settings: unknown) {
  const keys: Record<string, unknown> = {};
  if (written.description !== null) keys.description = written.description;
  if (written.needs.length > 0) keys.needs = written.needs;
  if (written.takes.length > 0) {
    keys.takes = Object.fromEntries(
      written.takes.map((t) => [
        t.name,
        { ...(t.description === '' ? {} : { description: t.description }), ...(t.optional ? { optional: true } : {}) },
      ]),
    );
  }
  if (written.handsBack.length > 0) keys.handsBack = written.handsBack;
  if (settings !== undefined) keys.settings = settings;
  else if (written.settings.length > 0) {
    keys.settings = Object.fromEntries(
      written.settings.map(({ name, type, description, default: given, oneOf, group }) => [
        name,
        {
          type,
          description,
          ...(given !== undefined && { default: given }),
          ...(oneOf !== undefined && { oneOf }),
          ...(group !== undefined && { group }),
        },
      ]),
    );
  }
  return keys;
}

/**
 * The text of the page a write writes over `onDisk`, the page the folder has (`workflowPageWritten`): the description, the needs and the
 * frontmatter's other keys above the body. A key whose value the write does not change keeps its text, its quotes, comments and place with
 * it (`pageBlockKept`). Undefined where the write changes nothing, so a Workflow read and proposed back leaves its page byte for byte.
 * Pure: one rule for a write (`workflowPageOf`) and for the spec a proposal will hold once written (`mergedSpec`).
 * @param onDisk The page the folder has now, frontmatter and all; empty where it has none.
 * @param given The parts to write, each left out to keep the page's own.
 */
export function workflowPageComposed(
  onDisk: string,
  given: {
    readonly description?: string | null;
    readonly needs?: readonly unknown[];
    readonly takes?: readonly PageTake[];
    readonly handsBack?: readonly string[];
    readonly settings?: readonly PageSetting[];
    readonly body?: string | null;
  },
) {
  const parts = workflowPageParts(onDisk);
  const diskSettings = pageSettingsListed(parts.settings);
  const diskNeeds = Array.isArray(parts.needs) ? parts.needs : [];
  const disk = pageHanding(onDisk);
  const same = {
    needs: given.needs !== undefined && isDeepStrictEqual(given.needs, diskNeeds),
    takes: given.takes !== undefined && isDeepStrictEqual(given.takes, disk.takes),
    handsBack: given.handsBack !== undefined && isDeepStrictEqual(given.handsBack, disk.handsBack),
    settings: given.settings !== undefined && isDeepStrictEqual(given.settings, diskSettings),
  };
  const written = workflowPageWritten(
    {
      description: parts.description,
      needs: diskNeeds as never,
      takes: disk.takes,
      handsBack: disk.handsBack,
      settings: diskSettings,
      body: parts.body,
    },
    { ...given, needs: given.needs as never },
    same,
  );
  if (written === undefined) return undefined;
  const changed = new Set<string>(
    (['needs', 'takes', 'handsBack', 'settings'] as const).filter((key) => given[key] !== undefined && !same[key]),
  );
  if (given.description !== undefined && given.description !== parts.description) changed.add('description');
  const keys = { ...pageKeys(written, changed.has('settings') ? undefined : parts.settings), ...parts.others };
  const block = pageBlockKept(onDisk, keys, (key) => !changed.has(key));
  const head = block === '' ? '' : `---\n${block}---\n`;
  return head + (written.body ?? '');
}

/**
 * The frontmatter a write of a page leaves: the page's own with the keys not `kept` written from `keys` (`blockKept`), or `keys` written
 * whole where the page has none that reads, or where the text kept would not read back as what the write asks for, as an anchor taken out
 * with its key and named in another.
 */
function pageBlockKept(onDisk: string, keys: Readonly<Record<string, unknown>>, kept: (key: string) => boolean) {
  const whole = Object.keys(keys).length > 0 ? frontmatterOfValues(keys) : '';
  const block = FRONTMATTER.exec(onDisk.replace(/^\u{FEFF}/u, '').replace(/\r\n/g, '\n'))?.[1];
  const text = block === undefined ? undefined : blockKept(block, whole, kept);
  if (block === undefined || text === undefined) return whole;
  const valuesOf = (read: string) => Object.entries((frontmatterValues(read) ?? {}) as Record<string, unknown>);
  try {
    const asked = Object.fromEntries([
      ...valuesOf(block).filter(([key]) => kept(key)),
      ...Object.entries(keys).filter(([key]) => !kept(key)),
    ]);
    return isDeepStrictEqual(Object.fromEntries(valuesOf(text)), asked) ? text : whole;
  } catch {
    return whole;
  }
}

/**
 * Why a folder's page is refused, or undefined where it holds (`workflow-page-refusal`): no page, no description, or a description over
 * more than one line. Pure.
 * @param page Whether the folder has a page, and its description as its frontmatter writes it.
 * @public
 */
export const workflowPageRefusal: WorkflowPageRefusalOf = (page) => {
  if (!page.found) return { reason: 'no-page' };
  if (page.description === null) return { reason: 'no-description' };
  if (page.description.includes('\n')) return { reason: 'description-lines' };
  return undefined;
};

/**
 * What a refused page says to do, by its reason: the file to write or the line to mend, and for a folder a factory rendered, the upgrade.
 * @param dir The workflow's folder.
 * @param reason Why its page is refused.
 */
export function workflowPageRefusalMessage(dir: string, reason: WorkflowPageRefusalReason) {
  const fix = 'Write it as a frontmatter with one line, `description: <what this workflow is for>`, above an optional body.';
  if (reason === 'no-page')
    return `${dir} has no WORKFLOW.md, the page that says what the workflow is for, so no run starts from it. Write ${dir}/WORKFLOW.md: ${fix} A folder rendered by a factory's template gets its page from the template's upgrade: \`nemia factory upgrade <factory> --to <version>\`.`;
  if (reason === 'no-description')
    return `${dir}/WORKFLOW.md says no description, so no run starts from it. Add the line to its frontmatter: \`description: <what this workflow is for>\`.`;
  return `${dir}/WORKFLOW.md's description runs over more than one line, so no run starts from it. Say it in one line, \`description: <what this workflow is for>\`; the longer text goes in the body below the frontmatter.`;
}
