/**
 * The format read from disk: a workflow folder's steps, the workflows a folder of them has, and what a person's name for a folder points
 * at.
 *
 * `workflow.ts` and the folders it re-exports are the format as data — the keys, their parsing and checking, and a step or an agent
 * written back — and read nothing; this file is what reads a folder and hands its text to them. A store file two levels above the bottom
 * of the tree beneath the verbs: of the store it imports only the agents read (`agents/read.store.ts`) and the skill reads
 * (`skills/read.store.ts`, `test/boundary.test.ts`), and is exported from the package's root, not from `agent-orchestrator/workflow`
 * (`docs/architecture.md`). It keeps `agentUsers`, which reads step files through `workflowsIn`, not agents. It finds no agent or skill
 * itself: a folder is parsed against those the Workflow door found (`loadWorkflowsWith`).
 */
import path from 'node:path';
import { fileReads } from '../file-reads/file-reads.store.ts';
import type { StepHeld } from '../../contracts/program-listen.contract.ts';
import { needsDeclaredIn } from './needs.model.ts';
import { firstPiece } from '../piece/piece.ts';
import {
  AGENTS_FOLDER,
  CARRIED_FOLDER,
  isReadme,
  isWorkflowPage,
  SKILLS_FOLDER,
  WORKFLOWS_FOLDER,
  WorkflowError,
  type StepSpec,
} from '../step/step.ts';
import {
  codexModeLine,
  formerKeyLine,
  formerKeysIn,
  formerFenceIn,
  formerFenceLine,
  overridableLine,
  frontmatterKey,
  harnessPromptLine,
  placeLine,
} from '../former/former.ts';
import {
  agentsDir,
  agentsFolderRefusal,
  folderCause,
  pageFilled,
  pageSettings,
  parseFolder,
  stepFiles,
  workflowPageComposed,
  workflowPageParts,
  workflowPageRefusal,
  workflowPageRefusalMessage,
  workflowDirRefusal,
  type Fills,
  type Found,
} from './folder.ts';
import { WorkflowDir } from './folder.model.ts';
import { fenceKeyOf } from '../harness/harness.ts';
import type { ModelLists } from '../workflow/index.ts';
import type { PageSetting } from '../../contracts/workflow-page-written.contract.ts';
import { entriesOf } from '../skills/read.store.ts';

/**
 * Read a folder of steps and check that they form a workflow rather than a wish, against the agents and skills already `found`: what the
 * Workflow door's files read with, having found them through the Agent and Skill doors (`loadWorkflows`, `workflows.store.ts`). A
 * `WORKFLOW.md` in the folder describes the workflow (`workflowDescription`) and is not a step. The steps come back in the order they run
 * (`orderSteps`), not the folder's, each resolved against the agent it names, and each skill that agent gives found. A step `fills` hires
 * an agent into is resolved against that agent, found the same way (`Fills`).
 * @param dir The workflow's folder.
 * @param found The agents and skills already found, which the steps are resolved against.
 * @param fills What a factory gives the steps: the agent each is hired and its rules; undefined where no factory gives any.
 * @param lists The models each harness lists as the store recorded them, which each step's model is judged against; undefined for none.
 */
export function loadWorkflowsWith(dir: string, found: Found, fills?: Fills, lists?: ModelLists) {
  if (!fileReads.existsSync(dir)) throw new WorkflowError([{ reason: 'FieldValueNotFound', message: `no workflow folder at ${dir}` }]);
  const agents = agentsFolderRefusal(dir);
  if (agents) throw new WorkflowError([folderCause(dir, agents)]);
  const entries = fileReads.readdirSync(dir);
  const files = stepFiles(entries);
  if (!files.length)
    throw new WorkflowError([{ reason: 'FieldValueRequired', message: `${dir} has no .md steps in it${noStepsBecause(dir, entries)}` }]);

  const read = (file: string) => {
    try {
      return fileReads.readFileSync(path.resolve(dir, file), 'utf8');
    } catch {
      return undefined;
    }
  };
  return parseFolder(
    files.map((f) => [path.basename(f, '.md'), fileReads.readFileSync(path.join(dir, f), 'utf8')]),
    read,
    found.agents,
    found.skills,
    fills,
    lists,
    startedPageBeside(dir),
  ) satisfies StepSpec[];
}

/**
 * The reader of the page of a workflow the one in `dir` may start, as the folder beside it holds it: undefined for a name that is no
 * folder's, or one with no page there.
 * @param dir The folder of the workflow that starts.
 */
export const startedPageBeside = (dir: string) => (workflow: string) => {
  if (workflow === '' || workflow.includes('/') || workflow.startsWith('.')) return undefined;
  try {
    return fileReads.readFileSync(path.join(path.dirname(path.resolve(dir)), workflow, 'WORKFLOW.md'), 'utf8');
  } catch {
    return undefined;
  }
};

/**
 * A line for each file of the workflow in `dir` that still writes a key under its former name (`formerKeyLine`): its step files, then each
 * agent a step names, once. What `nemia start` prints after it has started the run, which the former names do not stop. None for a folder
 * that is not there, and a file that cannot be read says nothing here: the load has said why.
 *
 * A file that runs on codex — by its own `harness:` line, or a step's by its agent's — and still names its sandbox as `permissionMode:` is
 * named too (`codexModeLine`): the parser reads the line as `sandbox:`. So is an agent that still says `systemPrompt:`
 * (`harnessPromptLine`), which the parser reads as `harnessPrompt:`, and a step file that still says `workspace: folder` (`placeLine`),
 * which the parser reads as `place: folder`. A frontmatter still in
 * the former line form is not named here: the load refuses it, at its line (`readFrontmatter`).
 * @param dir The workflow's folder.
 */
export function formerKeyLines(dir: string) {
  const steps = stepTexts(dir);
  const agents = [...new Set(steps.flatMap(({ agent }) => agent ?? []))].sort();
  const codexMode = (at: string, text: string, harness: string | undefined) => {
    const word = formerModeOf(text, harness);
    return word === undefined ? [] : [codexModeLine(at, word)];
  };
  return [
    ...steps.flatMap(({ file, text, harness }) => {
      const at = path.join(dir, file);
      return [
        ...formerKeysIn(text).map((former) => formerKeyLine(at, former)),
        ...formerFenceIn(text).map((key) => formerFenceLine(at, key)),
        ...codexMode(at, text, harness),
        ...(frontmatterKey(text, 'workspace') === 'folder' ? [placeLine(at)] : []),
      ];
    }),
    ...agents.flatMap((agent) => {
      const at = agentAt(dir, agent);
      const text = textAt(at);
      const prompt = frontmatterKey(text, 'systemPrompt');
      return [
        ...formerKeysIn(text).map((former) => formerKeyLine(at, former)),
        ...formerFenceIn(text).map((key) => formerFenceLine(at, key)),
        ...codexMode(at, text, frontmatterKey(text, 'harness')),
        ...(prompt === undefined ? [] : [harnessPromptLine(at, prompt)]),
        ...(text && frontmatterKey(text, 'overridable') === undefined ? [overridableLine(at)] : []),
      ];
    }),
  ];
}

/**
 * The word each step of the workflow in `dir` writes its sandbox under as `permissionMode:`, by the step's name: its own line, else, for a
 * step that writes no fence of its own, its agent's beside the folder. The parser reads the line as `sandbox:` (`codexSandboxNamed`), and
 * `nemia start` quotes a refusal of it as the file says it. None for a folder that is not there.
 * @param dir The workflow's folder.
 */
export function formerModesWritten(dir: string) {
  return Object.fromEntries(
    stepTexts(dir).flatMap(({ file, text, agent, harness }) => {
      const fenced = frontmatterKey(text, 'permissionMode') !== undefined || frontmatterKey(text, 'sandbox') !== undefined;
      const agentText = agent === undefined ? '' : textAt(agentAt(dir, agent));
      const word = fenced ? formerModeOf(text, harness) : formerModeOf(agentText, frontmatterKey(agentText, 'harness'));
      return word === undefined ? [] : [[path.basename(file, '.md'), word]];
    }),
  );
}

/** A file's text, or nothing for one that cannot be read: the load has said why. */
const textAt = (at: string) => {
  try {
    return fileReads.readFileSync(at, 'utf8');
  } catch {
    return '';
  }
};

/** Where the agent `agent` a step of the workflow in `dir` names is written. */
const agentAt = (dir: string, agent: string) => path.join(agentsDir(dir), `${agent}.md`);

/** The word a file on `harness` names its sandbox under as `permissionMode:`, the former name of `sandbox:` there; else undefined. */
const formerModeOf = (text: string, harness: string | undefined) =>
  fenceKeyOf(harness) === 'sandbox' ? frontmatterKey(text, 'permissionMode', true) : undefined;

/**
 * Each step file of the workflow in `dir` with its text, the agent it names and the harness it runs on: its own `harness:`, else its
 * agent's. None for a folder that is not there.
 */
function stepTexts(dir: string) {
  return stepFiles(entriesOf(dir)).map((file) => {
    const text = textAt(path.join(dir, file));
    const agent = frontmatterKey(text, 'agent');
    const harness =
      frontmatterKey(text, 'harness') ?? (agent === undefined ? undefined : frontmatterKey(textAt(agentAt(dir, agent)), 'harness'));
    return { file, text, agent, harness };
  });
}

/**
 * Why a folder has no steps, when the folder can say: a README, which is not one, or folders of steps beside each
 * other — `<repo>/workflows/`, which holds a repository's workflows, rather than one of them.
 */
function noStepsBecause(dir: string, entries: readonly string[]) {
  const page = entries.find((e) => isReadme(e) || isWorkflowPage(e));
  if (page) return ` — ${page} is not a step. Write the first step beside it: implement.md, say.`;
  const workflows = workflowsIn(dir, entries);
  const [first] = workflows;
  return first !== undefined
    ? ` — it holds workflows, each a folder of steps: ${workflows.join(', ')}. Name one of them: ${path.join(dir, first)}.`
    : '';
}

/**
 * The folders in `dir` that hold steps, sorted: the workflows a folder of workflows has. None for a folder that is not there.
 * @param dir The folder of workflows.
 * @param entries The names in `dir` where the caller listed them already; listed here where not given.
 */
export function workflowsIn(dir: string, entries?: readonly string[]) {
  return (entries ?? entriesOf(dir))
    .filter(
      (name) => ![AGENTS_FOLDER, SKILLS_FOLDER, CARRIED_FOLDER].includes(name) && stepFiles(entriesOf(path.join(dir, name))).length > 0,
    )
    .sort();
}

/**
 * The folder of the builtin workflows (`workflows/` of the package), a workflow root of its own: each one a folder
 * in it, with the agents and skills they name in `agents/` and `skills/` beside them, where a workflow's agents and skills are looked
 * for first (`lookupRoots`). A bare name no other place holds is found here, last (`workflowFolder`).
 */
export const BUILTIN_WORKFLOWS = path.join(import.meta.dirname, '..', '..', WORKFLOWS_FOLDER);

/** The names of the builtin workflows, sorted: on the list of every new factory (`nemia factory add`, a template's render). */
export const BUILTIN_WORKFLOW_NAMES: readonly string[] = workflowsIn(BUILTIN_WORKFLOWS);

/** The steps of the builtin workflows, each by its workflow and its name. */
export const BUILTIN_STEPS = BUILTIN_WORKFLOW_NAMES.flatMap((workflow) =>
  stepFiles(entriesOf(path.join(BUILTIN_WORKFLOWS, workflow))).map((file) => ({ workflow, name: path.basename(file, '.md') })),
) satisfies readonly StepHeld[];

const isFolder = (at: string) => Boolean(fileReads.statSync(at, { throwIfNoEntry: false })?.isDirectory());

/**
 * The folder `dir` as the Workflow door's id (`WorkflowDir`), or refused as a `WorkflowError` in `workflowDirRefusal`'s words: where a
 * folder is resolved, the one place besides a stored record a `WorkflowDir` comes from.
 * @param dir The workflow folder's path.
 */
export function workflowDirAt(dir: string) {
  const refused = workflowDirRefusal(dir);
  if (refused !== null) throw new WorkflowError([folderCause(dir, refused)]);
  return WorkflowDir.read(dir);
}

/**
 * The workflow folder a person names: a path, relative to where it is written — the directory `nemia start` is typed in, the plan folder a
 * card is in — or, when no folder is there and it is a bare name, the workflow of that name in `tree`, the tree of a factory made from a
 * template, then in the repository, then in yours (`<home>/workflows`), then among the builtin workflows (`BUILTIN_WORKFLOWS`):
 * `dev` is `<tree>/workflows/dev`, else `<repo>/workflows/dev`. The path is looked at first, so a folder a person points at is never
 * shadowed by one of the tree's, the repository's or Nemia's.
 *
 * Answered as a `WorkflowDir`, absolute and resolved (`workflowDirAt`). Refused when none is a folder, naming where it looked and the
 * workflows the repository has. Whether the folder is a workflow is `loadWorkflows`' (`workflows/workflows.store.ts`) to say.
 * @param given The path or bare name the person wrote.
 * @param from The directory a relative path is resolved from.
 * @param repo The repository whose `workflows/` a bare name is looked up in; undefined where the factory works on none.
 * @param tree The tree of a factory made from a template, looked in before the repository; undefined where there is none.
 * @param home The store's root, whose `workflows/` is the person's library, looked in after the repository; undefined to look in none.
 */
export function workflowFolder(given: string, from: string, repo: string | undefined, tree?: string, home?: string) {
  const at = path.resolve(from, given);
  if (isFolder(at)) return workflowDirAt(at) satisfies WorkflowDir as WorkflowDir;
  const bare = !/[\\/]/.test(given) && given !== '.' && given !== '..';
  const agentsRefused =
    bare && given === AGENTS_FOLDER
      ? agentsFolderRefusal(path.join(repo === undefined ? BUILTIN_WORKFLOWS : path.join(repo, WORKFLOWS_FOLDER), given))
      : undefined;
  if (agentsRefused !== undefined) throw new WorkflowError([folderCause(given, agentsRefused)]);
  if (bare && tree !== undefined && isFolder(path.join(tree, 'workflows', given)))
    return workflowDirAt(path.resolve(tree, 'workflows', given)) satisfies WorkflowDir as WorkflowDir;
  const workflows = repo === undefined ? undefined : path.join(repo, 'workflows');
  const roots = [workflows, home === undefined ? undefined : path.join(home, 'workflows'), BUILTIN_WORKFLOWS].filter(
    (root) => root !== undefined,
  );
  const where = bare ? roots.find((root) => isFolder(path.join(root, given))) : undefined;
  if (where !== undefined) return workflowDirAt(path.resolve(where, given)) satisfies WorkflowDir as WorkflowDir;
  throw new WorkflowError([{ reason: 'FieldValueNotFound', message: noFolderRefusal(at, bare ? given : undefined, workflows) }]);
}

/**
 * What `workflowFolder` refuses with: where it looked and what could be named instead, the repository's workflows and the builtin ones.
 * @param at The path looked at first.
 * @param name The bare name looked for, or undefined where a path was given.
 * @param workflows The repository's `workflows/`, or undefined where the factory works on none.
 */
function noFolderRefusal(at: string, name: string | undefined, workflows: string | undefined) {
  const theirs = workflows === undefined ? [] : workflowsIn(workflows);
  const builtin = ` The builtin workflows are: ${BUILTIN_WORKFLOW_NAMES.join(', ')}.`;
  const looked = name !== undefined && workflows !== undefined ? `, nor a workflow named ${name} in ${workflows}` : '';
  const instead = theirs.length
    ? `The repository's workflows are: ${theirs.join(', ')} — name one, or give the path to a workflow folder.`
    : `Give the path to a workflow folder${workflows === undefined ? '' : `, or the name of a folder of steps under ${workflows}`}.`;
  return `no workflow folder at ${at}${looked}. ${instead}${builtin}`;
}

/**
 * Every step, in every workflow in `workflowsDir`, that names the agent `name` (`agent:`), as `<workflow>/<step>`, sorted. Each step file
 * is read as the parser reads its `agent:` line, so a folder that does not load counts as much as one that does: a step that names the
 * agent is broken by its going, whether or not something else is broken beside it.
 * @param workflowsDir The folder of workflows to look through.
 * @param name The agent's name.
 */
export function agentUsers(workflowsDir: string, name: string) {
  const users: string[] = [];
  for (const workflow of workflowsIn(workflowsDir)) {
    const dir = path.join(workflowsDir, workflow);
    for (const file of stepFiles(fileReads.readdirSync(dir))) {
      let text: string;
      try {
        text = fileReads.readFileSync(path.join(dir, file), 'utf8');
      } catch {
        continue;
      }
      if (frontmatterKey(text, 'agent') === name) users.push(`${workflow}/${path.basename(file, '.md')}`);
    }
  }
  return users.sort();
}

/**
 * What a workflow is for, in its author's words: the one line of its page's frontmatter (`description:`). Null when the folder has no
 * page, or its page says none. Never throws: a page that cannot be read describes nothing, and `workflowPageRefused` says why.
 * @param dir The workflow's folder.
 */
export function workflowDescription(dir: string) {
  const text = workflowPageText(dir);
  return text === null ? null : workflowPageParts(text).description;
}

/**
 * A workflow's body: the markdown of its page below the frontmatter, written for a reader choosing a workflow. Null when the folder has no
 * page or its page has no body. Never throws.
 * @param dir The workflow's folder.
 */
export function workflowBody(dir: string) {
  const text = workflowPageText(dir);
  return text === null ? null : workflowPageParts(text).body;
}

/**
 * The settings the page of the folder `dir` declares (`settings:`), by name: none where the folder has no page, the page declares none
 * or its declarations do not read. Never throws: a folder whose settings cannot be read serves none, and the load says why.
 * @param dir The workflow's folder.
 */
export function workflowSettings(dir: string) {
  try {
    return pageSettings(workflowPageText(dir) ?? undefined);
  } catch (err) {
    if (!(err instanceof WorkflowError)) throw err;
    return {};
  }
}

/** The text of the page `WORKFLOW.md` of the folder `dir`, any case, frontmatter and all, without a leading byte order mark; or null. */
function workflowPageText(dir: string) {
  try {
    const page = fileReads.readdirSync(dir).filter(isWorkflowPage).sort()[0];
    if (!page) return null;
    return fileReads.readFileSync(path.join(dir, page), 'utf8').replace(/^\u{FEFF}/u, '');
  } catch {
    return null;
  }
}

/**
 * Why the folder `dir` cannot start a run for want of its page — none, no description, or one over more than one line
 * (`workflowPageRefusal`) — worded with the fix; undefined where its page holds.
 * @param dir The workflow's folder.
 */
export function workflowPageRefused(dir: string) {
  const text = workflowPageText(dir);
  const refused = workflowPageRefusal({ found: text !== null, description: text === null ? null : workflowPageParts(text).description });
  return refused === undefined ? undefined : workflowPageRefusalMessage(dir, refused.reason);
}

/** How many pages' needs a process keeps: more than the workflows its factories and its waiting runs' frozen copies hold between them. */
const NEEDS_KEPT = 200;

/** The needs each page declares as last read, by the settings and the text they were read from, the page asked for longest ago first. */
const NEEDS_READ = new Map<string, ReturnType<typeof needsDeclaredIn>>();

/**
 * The needs the page `text` declares, filled with `settings`: a page asked for again is not parsed again, since every pass asks for the
 * page of each run that waits to start. Throws what `pageFilled` refuses, and keeps nothing of it.
 */
const needsOfPage = (text: string, settings: Readonly<Record<string, string | number | boolean>> | undefined) => {
  const key = `${JSON.stringify(settings ?? null)}\n${text}`;
  const read = NEEDS_READ.get(key) ?? needsDeclaredIn(pageFilled(text, settings));
  NEEDS_READ.delete(key);
  NEEDS_READ.set(key, read);
  for (const oldest of NEEDS_READ.keys()) {
    if (NEEDS_READ.size <= NEEDS_KEPT) break;
    NEEDS_READ.delete(oldest);
  }
  return read;
};

/**
 * The machine needs the workflow of the folder `dir` declares, read off its page's frontmatter (`needs:`, each a `Need`: its name, what
 * it is, the shell command whose exit 0 says it is in place, its fixes and the place need it `fills`), and why they could not be read
 * (`error`, naming the file and what to mend), none then. None for a folder with no page, one with no frontmatter, and one whose
 * frontmatter names no needs. Never throws: a run whose needs cannot be read waits on none of them, and the readiness read says why.
 * @param dir The workflow's folder.
 * @param settings The values of the factory's settings, which the page's `needs:` are written with (a default where it holds none).
 */
export function workflowNeedsRead(dir: string, settings?: Readonly<Record<string, string | number | boolean>>) {
  const text = workflowPageText(dir);
  if (text === null) return { needs: [] };
  let read: ReturnType<typeof needsOfPage>;
  try {
    read = needsOfPage(text, settings);
  } catch (err) {
    if (!(err instanceof WorkflowError)) throw err;
    return { needs: [], error: err.message };
  }
  const { needs, why } = read;
  if (why === undefined) return { needs };
  return {
    needs: [],
    error: `${path.join(dir, 'WORKFLOW.md')}'s frontmatter declares no needs that read (${firstPiece(why, '\n')}): mend its \`needs:\` list — each a name, a message and a check.`,
  };
}

/**
 * The machine needs the workflow of the folder `dir` declares in its page's frontmatter (`workflowNeedsRead`), none where none read.
 * @param dir The workflow's folder.
 */
export const workflowNeeds = (dir: string) => workflowNeedsRead(dir).needs;

/**
 * The page a Workflow's `spec` writes into the folder `dir`, whichever writer writes it — the api's `PUT` and a proposal's apply alike:
 * each of its `description`, `needs`, `takes`, `handsBack`, `settings` and `body` as given, each left out kept (`workflowPageComposed`).
 * Undefined where it changes nothing, the page left as it is.
 * @param dir The workflow's folder, whose page on disk the parts left out are kept from.
 * @param spec The Workflow's spec, of which its `description`, `needs`, `takes`, `handsBack`, `settings` and `body` are read.
 */
export const workflowPageOf = (
  dir: string,
  spec: {
    readonly description?: string | null;
    readonly needs?: readonly unknown[];
    readonly takes?: readonly { readonly name: string; readonly description: string; readonly optional: boolean }[];
    readonly handsBack?: readonly string[];
    readonly settings?: readonly PageSetting[];
    readonly body?: string | null;
  },
) => workflowPageComposed(workflowPageText(dir) ?? '', spec);
