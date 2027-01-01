/**
 * A workflow folder written from its steps (`writeWorkflowAt`, which `writeWorkflow` in `workflows.store.ts` calls), what the board's
 * builder saves, and one of yours removed whole (`removeWorkflowAt`); where a folder's runs look for agents and skills (`placesAroundAt`);
 * and whether a folder holds the workflows the board lists (`isWorkflowsHolderAt`). A store beside `folder.store.ts`, reading through the
 * agents and skills reads: it imports neither the engine nor a verb. A run that froze its folder at `nemia start` is changed by none
 * of it.
 */
import { listedModels } from '../harness/models.store.ts';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { stepField } from '../step/step.ts';
import {
  isReadme,
  isStepText,
  isWorkflowPage,
  WORKFLOW_PAGE,
  WorkflowError,
  type FileCause,
  type StepSpec,
  type StepText,
} from '../step/step.ts';
import { codexModeWritten } from '../former/former.ts';
import { fenceKeyOf } from '../harness/harness.ts';
import { agentDeniesOf, parseWorkflow, renderStep, stepTextKept, type StepDraft } from '../workflow/index.ts';
import { Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import {
  agentsFolderRefusal,
  folderCause,
  hiredLineOut,
  hireOf,
  linkRefusal,
  noStepsRefusal,
  parseFolder,
  stepNameRefusal,
  textIn,
  isMarkdown,
  twiceRefusal,
  workflowInUse,
} from './folder.ts';
import type { Agents } from '../agents/agents.ts';
import type { Places } from '../skills/read.store.ts';
import type { Fills, Found } from './folder.ts';
import { startedPageBeside } from './folder.store.ts';
import { isDirectory } from '../record/record.store.ts';
import { NO_KNOWN, knownHolds, type Known } from './known.store.ts';

/**
 * What `writeWorkflow` did: the folder, its steps as they now read, and its files by name — written, left as they were because they already
 * read so, and removed.
 */
export type WorkflowWritten = { dir: string; steps: StepSpec[]; written: string[]; kept: string[]; removed: string[] };

/** What a write of a workflow is given besides its steps: where it may be, what the store knows, the agents and skills found, its files. */
type WorkflowWriteOptions = {
  anywhere?: boolean;
  places?: Places;
  known?: Known;
  found: Found;
  files?: readonly { path: string; text: string }[];
  whole?: boolean;
  fills?: Fills;
  dryRun?: boolean;
};

/**
 * Refuses a draft with no step, a step whose name is no file's, or a name given twice, each at the step it is about.
 * @param steps The steps the folder is to hold.
 * @param at The folder, which a refusal of no steps names.
 */
function refuseNames(steps: readonly (StepDraft | StepText)[], at: string) {
  const refuse = (why: string | undefined, cause: Omit<FileCause, 'message'>) => {
    if (why) throw new WorkflowError([{ ...cause, message: why }]);
  };
  if (!steps.length) refuse(noStepsRefusal(at), { reason: 'FieldValueRequired' });
  for (const step of steps)
    refuse(stepNameRefusal(step?.name), { reason: 'FieldValueInvalid', field: stepField(String(step?.name ?? ''), 'name') });
  const twice = steps.find((step, i) => steps.findIndex((other) => other.name === step.name) !== i);
  if (twice) refuse(twiceRefusal(twice.name), { reason: 'FieldValueDuplicate', field: stepField(twice.name, 'name') });
}

/**
 * A workflow folder written from its steps: what the board's builder saves, and the inverse of `loadWorkflows`.
 *
 * Judged whole before a byte is written, so a folder refused is the folder it was: where it is (`workflowPlaceRefusal`), each step's name
 * as a file's (`stepNameRefusal`), no name twice, each step rendered (`renderStep`), and then the folder as it would be, parsed in memory
 * as `loadWorkflows` parses one on disk (`parseFolder`), with the schemas its `output:` lines name read from the folder as they are. So
 * every refusal the parser has surfaces here, in its words and naming the step: a key a step does not have, `after:` naming no step, a
 * cycle, a `loop:` that is not a back edge, an `output:` naming a schema that is not in the folder. What `nemia start` refuses beyond the
 * parser — a step named for another's check, `remote: true` off `claude` — is still `nemia start`'s to refuse, as for a folder written by
 * hand. A draft naming its agent writes its own denies alone (`ownLine`): a step's `disallowedTools:` adds to its agent's.
 *
 * Then the `.md` of each step not in the set is removed, before a byte is written: on a filesystem that does not tell case apart —
 * macOS's, Windows's — `Plan.md` and `plan.md` are one file, and a step renamed by case would otherwise be written and then removed under
 * its old name, which is the same file. After that each step's `<name>.md` is written, but for one whose file already reads as the step,
 * which is left as it is, comments and all. A step that changed keeps the text of each key that did not, its quotes, comments and place
 * with it (`stepFilesKept`). A `*.schema.json` is left as it is: a step names one, and the builder
 * writes none — but one the draft carries. The page is written only when `page` is given, to the name the folder's WORKFLOW.md already has.
 *
 * The other files a draft folder carries (`files`, each by its name in the folder: a script its check runs, a schema an `output:` names)
 * are read before the folder's own copies when the folder is judged, so an `output:` is judged against the schema the draft carries, and
 * each is written after the steps, or kept where its bytes are there already. A file of the folder the draft does not carry is left as it
 * is, but where the draft is the folder's `whole` set of them: then each regular file directly in it that is no markdown, is text
 * (`textIn`) and is not carried is removed after the steps, and listed in `removed`, and the folder is judged without it, so an `output:`
 * naming a schema the draft drops is refused. A non-text file — a picture — and a folder inside are left, whole or not. Which names a draft
 * may carry is the door's to judge (`carriedNameRefusal`, `workflows.store.ts`); a carried name that is a link in the folder is refused
 * here, before any of it, as a linked step is.
 *
 * A `.md` in the folder that is a link is refused by name, before any of it: a write follows a link, so a step would be rendered into
 * whatever it points at, outside the folder, and a link is not a file the write removes, so it would be left behind where its step went. A
 * linked WORKFLOW.md is refused only when a `page` is given, since that is when it would be written.
 *
 * A draft on codex by its agent's `harness:` alone that sends its sandbox as `permissionMode` is refused (`codexModeWritten`), as
 * `renderStep` refuses one that says `harness: codex`: it would be written under the former name, which the parser still reads.
 *
 * Where: a workflow in the store's `workflows/` or in that of a repository the store knows, a factory's or the `repo` of `places`
 * (`isWorkflowsHolderAt`), the two places the board lists workflows from. Anywhere else only with `{ anywhere: true }`, since a write
 * removes files, and a path mistyped would remove them from a folder that is not a workflow; `places.repo` names a repository the store
 * does not know. Its steps are resolved against the agents and skills `found` where a run of it would look (`lookupRoots`): in `places`,
 * or else the factory's repository its folder is in and the store (`placesAroundAt`), which the Workflow door finds through the Agent and
 * Skill doors; `known` (`knownIn`) says which repositories and trees the store's factories name, none by default. A run is not changed
 * by any of it: it froze its folder at `nemia start`.
 * @param home The store's root folder.
 * @param dir The workflow folder to write.
 * @param steps The steps the folder is to hold, as the builder drafted them.
 * @param page The text of the folder's WORKFLOW.md to write, or undefined to leave it as it is.
 *
 * With `dryRun` in its last argument every judgement is made and nothing is written or removed, the answer listing what a write would do.
 * A step sent as its text (`StepText`) is written as it is, never rendered.
 */
export function writeWorkflowAt(
  home: string,
  dir: string,
  steps: readonly (StepDraft | StepText)[],
  page: string | undefined,
  { anywhere = false, places, known, found, files = [], whole = false, fills, dryRun = false }: WorkflowWriteOptions,
) {
  const at = path.resolve(dir);
  const refuse = (why: string | undefined) => {
    if (why) throw new WorkflowError([{ reason: 'FieldValueInvalid', message: why }]);
  };
  const reserved = agentsFolderRefusal(at);
  if (reserved !== undefined) throw new WorkflowError([folderCause(at, reserved)]);
  if (!anywhere) refuse(workflowPlaceRefusal(home, at, places?.repo, known));
  if (fs.existsSync(at) && !isDirectory(at))
    refuse(`${at} is a file, and a workflow is a folder of steps. Name a folder — one that is not there yet is made.`);
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(at, { withFileTypes: true });
  } catch {}
  refuse(linkedRefusal(at, entries, page !== undefined, files));
  refuseNames(steps, at);
  const { agents, skills } = found;
  const drafted = codexModeRefusal(
    steps.filter((step): step is StepDraft => !isStepText(step)),
    agents,
  );
  if (drafted) throw new WorkflowError([drafted]);
  const rendered = stepFilesOf(steps, agents, fills);
  const there = (file: string) => {
    try {
      return fs.readFileSync(path.resolve(at, file), 'utf8');
    } catch {
      return undefined;
    }
  };
  const carried = new Map(files.map((file) => [file.path, file.text] as const));
  const dropped = droppedOf(at, entries, carried, whole);
  const read = (file: string) =>
    file === 'WORKFLOW.md' && page !== undefined ? page : (carried.get(file) ?? (dropped.includes(file) ? undefined : there(file)));
  const parse = (texts: StepTexts) => parseFolder(texts, read, agents, skills, fills, listedModels(home), startedPageBeside(at));
  const parsed = parse(rendered);
  const sent = new Set(steps.filter(isStepText).map((step) => step.name));
  const texts = stepFilesKept(rendered, (name) => (sent.has(name) ? undefined : there(`${name}.md`)), parsed, parse);

  const act = (run: () => void) => (dryRun ? undefined : run());
  act(() => fs.mkdirSync(at, { recursive: true }));
  const written: string[] = [];
  const kept: string[] = [];
  const put = (file: string, text: string, same: (now: string) => boolean) => {
    const now = there(file);
    if (now !== undefined && same(now)) return kept.push(file);
    act(() => fs.writeFileSync(path.join(at, file), text));
    return written.push(file);
  };
  const names = new Set(texts.map(([name]) => `${name}.md`));
  const removed = entries
    .filter((e) => e.isFile() && e.name.endsWith('.md') && !isReadme(e.name) && !isWorkflowPage(e.name) && !names.has(e.name))
    .map((e) => e.name);
  act(() => removed.forEach((file) => fs.rmSync(path.join(at, file))));
  for (const [name, text] of texts) {
    const step = parsed.find((s) => s.name === name);
    put(`${name}.md`, text, (now) => {
      if (sent.has(name) || now === text) return now === text;
      try {
        return isDeepStrictEqual(parseWorkflow(name, now, read, agents, skills, hireOf(fills, name), fills?.rules), step);
      } catch {
        return false;
      }
    });
  }
  for (const [file, text] of carried) put(file, text, (now) => now === text);
  if (page !== undefined)
    put(entries.find((e) => e.isFile() && isWorkflowPage(e.name))?.name ?? WORKFLOW_PAGE, page, (there) => there === page);
  act(() => dropped.forEach((file) => fs.rmSync(path.join(at, file))));
  return { dir: at, steps: parsed, written: written.sort(), kept: kept.sort(), removed: [...removed, ...dropped].sort() };
}

/**
 * The files a write of the folder `at` removes beside its steps: none but where it is `whole`, then each regular file among its `entries`
 * that is no markdown, is text (`textIn`) and is not `carried`. A non-text file — a picture — and a folder inside are never among them, nor
 * a file that does not read.
 */
function droppedOf(at: string, entries: readonly fs.Dirent[], carried: ReadonlyMap<string, string>, whole: boolean) {
  if (!whole) return [];
  const isText = (name: string) => {
    try {
      return textIn(fs.readFileSync(path.join(at, name))) !== null;
    } catch {
      return false;
    }
  };
  return entries.filter((e) => e.isFile() && !isMarkdown(e.name) && !carried.has(e.name) && isText(e.name)).map((e) => e.name);
}

/**
 * Why a write of the folder `at` follows a link, or undefined where it follows none: a carried file's name, or a `.md` — the
 * WORKFLOW.md only where one is written (`withPage`) — that is a link among its `entries`. A write follows a link, so it would write
 * into whatever it points at, outside the folder, and a link is not a file the write removes, so it would be left behind where its
 * step went.
 */
function linkedRefusal(at: string, entries: readonly fs.Dirent[], withPage: boolean, files: readonly { path: string }[]) {
  const carried = entries.find((e) => e.isSymbolicLink() && files.some((file) => file.path === e.name));
  if (carried)
    return linkRefusal(
      path.join(at, carried.name),
      "a workflow's files are its own. Writing the file the draft carries would follow it and write into whatever it points at, outside the folder.",
    );
  const linked = entries.find(
    (e) => e.isSymbolicLink() && e.name.endsWith('.md') && !isReadme(e.name) && (withPage || !isWorkflowPage(e.name)),
  );
  if (!linked) return undefined;
  return linkRefusal(
    path.join(at, linked.name),
    "a workflow's files are its own. Writing this workflow would follow it and write into whatever it points at, outside the folder, and would not remove it when its step goes.",
  );
}

/**
 * The refusal of the first draft of `steps` that sends a sandbox under the former name, `codexModeWritten`'s under the step's own field,
 * or undefined where none does.
 */
function codexModeRefusal(steps: readonly StepDraft[], agents: Agents) {
  for (const step of steps)
    if (step.permissionMode != null && fenceKeyOf(harnessOfDraft(step, agents)) === 'sandbox') {
      const cause = codexModeWritten(step.name, step.permissionMode);
      return { ...cause, field: stepField(step.name, cause.field) };
    }
  return undefined;
}

/** The harness a draft runs on: its own `harness`, else its agent's by its file, else none said. */
function harnessOfDraft(step: StepDraft, agents: Agents) {
  if (step.harness != null) return String(step.harness);
  const agent = typeof step.agent === 'string' ? agents.get(step.agent) : undefined;
  return agent === undefined || agent instanceof WorkflowError ? undefined : agent.keys.harness;
}

/**
 * Draft `step` as its own file holds it: one that names its agent `agent:` by name and sends a `disallowedTools` list — the board sends
 * the resolved one, its agent's denies with the step's own — without the rules that agent's file denies, which the step's line adds to
 * (`deniesWith`), so a save never pins its agent's line into the step again. Any other draft as it is.
 */
function ownLine(step: StepDraft, agents: Agents) {
  const agent = typeof step.agent === 'string' ? agents.get(step.agent) : undefined;
  if (!step.disallowedTools || agent === undefined || agent instanceof WorkflowError) return step;
  const denies = agentDeniesOf(agent);
  return { ...step, disallowedTools: step.disallowedTools.filter((rule) => !denies.includes(rule)) };
}

/**
 * Each step of a draft as the file a write of it writes, by the step's name: rendered (`renderStep`) with its own denies alone
 * (`ownLine`), and without the `agent:` line of the agent its factory hires into it (`hiredLineOut`). One rendering for the write
 * (`writeWorkflowAt`) and for the folder a proposal's apply would leave (`workflowStepsWritten`, `current.verb.ts`). Refused,
 * `WorkflowError`, as `renderStep` refuses a step. Writes nothing.
 * @param steps The steps the folder is to hold, as drafted.
 * @param agents The agents a step may name, found where a run of the folder would look.
 * @param fills What a factory gives the workflow's steps, or undefined where none gives any.
 */
export function stepFilesOf(steps: readonly (StepDraft | StepText)[], agents: Agents, fills: Fills | undefined) {
  const files: Array<readonly [string, string]> = [];
  const causes: FileCause[] = [];
  for (const step of steps) {
    if (isStepText(step)) {
      files.push([step.name, step.text]);
      continue;
    }
    try {
      files.push([step.name, hiredLineOut(step.name, renderStep(ownLine(step, agents)), fills)]);
    } catch (err) {
      if (!(err instanceof WorkflowError)) throw err;
      causes.push(...err.causes.map((cause) => ({ ...cause, field: stepField(step.name, cause.field) })));
    }
  }
  const [first, ...rest] = causes;
  if (first !== undefined) throw new WorkflowError([first, ...rest]);
  return files;
}

/** Each step's name and the text of its file. */
type StepTexts = ReadonlyArray<readonly [name: string, text: string]>;

/**
 * Each step's file as a write leaves it: `rendered` with the text of each key the write does not change as the folder's file, `there`, has
 * it (`stepTextKept`), taken only where it reads back as the step `parsed` from `rendered`, so no spelling kept changes what was asked.
 */
function stepFilesKept(
  rendered: StepTexts,
  there: (name: string) => string | undefined,
  parsed: readonly StepSpec[],
  parse: (texts: StepTexts) => readonly StepSpec[],
) {
  const kept = rendered.map(([name, text]) => [name, stepTextKept(name, there(name), text)] as const);
  if (kept.every(([, text], i) => text === rendered[i]?.[1])) return rendered;
  const stepOf = (steps: readonly StepSpec[], name: string) => steps.find((step) => step.name === name);
  try {
    const read = parse(kept);
    return rendered.map((file, i) => (isDeepStrictEqual(stepOf(read, file[0]), stepOf(parsed, file[0])) ? (kept[i] ?? file) : file));
  } catch (err) {
    if (err instanceof WorkflowError) return rendered;
    throw err;
  }
}

/** What `removeWorkflowAt` did: the folder removed, and the files it held, by their path in it, sorted. */
export type WorkflowRemoved = { dir: string; removed: string[] };

/**
 * A workflow of yours removed whole: the folder `dir`, directly under `<home>/workflows/` of the store `home` or under the `workflows/`
 * of a tree the store knows (`known`, a factory's own copy of its template), and every file in it.
 *
 * Refused, and nothing removed: the folder of agents or of skills (`agentsFolderRefusal`), a folder anywhere but directly under yours or a
 * known tree's — a repository's workflow is not removed here (`Invalid`); a folder that is a link, since removing it would leave
 * whatever it points at (`Invalid`); a folder not there, or a file of that name (`NotFound`); and a folder something still needs, `users`
 * being one sentence each naming the command that frees it, which the caller gathers (`Conflict`).
 * @param home The store's root folder.
 * @param dir The workflow folder to remove.
 * @param users One sentence for each thing that still needs the workflow; none where not given.
 * @param known What the store knows of its factories' repositories and trees (`knownIn`); none by default.
 */
export function removeWorkflowAt(home: string, dir: string, users: readonly string[] = [], known: Known = NO_KNOWN) {
  const at = path.resolve(dir);
  const yours = path.resolve(home, 'workflows');
  const folderRefused = agentsFolderRefusal(at);
  const about = { kind: 'Workflow', name: path.basename(at) } as const;
  if (folderRefused) throw new Invalid({ message: folderRefused, details: { ...about, causes: [{ reason: 'Reserved', field: 'name' }] } });
  const holder = path.dirname(at);
  const inTree = path.basename(holder) === 'workflows' && known.trees.has(path.dirname(holder));
  if (holder !== yours && !inTree)
    throw new Invalid({
      message: `${at} is not a workflow of yours (${path.join(yours, '<name>')}) nor of a factory's tree: only those are removed here, and a repository's workflow is removed from its checkout, as a change to commit. Nothing was removed.`,
      details: {
        ...about,
        causes: [
          {
            reason:
              path.basename(holder) === 'workflows' && known.repos.has(path.dirname(holder))
                ? 'ChangeInRepository'
                : 'FieldValueNotSupported',
          },
        ],
      },
    });
  const stat = fs.lstatSync(at, { throwIfNoEntry: false });
  if (stat?.isSymbolicLink())
    throw new Invalid({
      message: linkRefusal(at, 'removing it would remove the link and leave the folder it points at. Nothing was removed.'),
      details: { ...about, causes: [{ reason: 'FieldValueInvalid', field: 'name' }] },
    });
  if (!stat?.isDirectory())
    throw new NotFound({
      message: stat
        ? `${at} is a file, not a workflow folder: nothing of yours is removed under that name.`
        : `${at} is not there: it was removed already.`,
      details: { ...about, causes: [{ reason: stat ? 'FieldValueInvalid' : 'FieldValueNotFound', field: 'name' }] },
    });
  if (users.length) throw new Conflict({ message: workflowInUse(at, users), details: { ...about, users: [...users] } });
  const removed = fs
    .readdirSync(at, { recursive: true, encoding: 'utf8' })
    .filter((file) => !fs.lstatSync(path.join(at, file)).isDirectory())
    .sort();
  fs.rmSync(at, { recursive: true });
  return { dir: at, removed };
}

/**
 * Why `writeWorkflow` does not write `at` unless told it may write anywhere, or `undefined` for a folder it writes: a workflow in the
 * store's `workflows/`, or in a repository's the store knows — `<repo>/workflows/<name>`, for a `repo` of a factory or the one the caller
 * names. The folder itself, not one below it, nor the `workflows/` that holds it: those are the folders the board lists as workflows.
 */
function workflowPlaceRefusal(home: string, at: string, repo?: string, known = NO_KNOWN) {
  const holder = path.dirname(at);
  const store = path.resolve(home, 'workflows');
  if (isWorkflowsHolderAt(home, holder, known, repo)) return undefined;
  return `${at} is not a workflow in the store's workflows/ (${path.join(store, '<name>')}) nor in a repository's the store knows (<repo>/workflows/<name>, for a factory's repo), and writing a workflow removes the files of the steps it no longer has. Write it to a folder in one of the two, give its repository to a factory (nemia apply -f volume.yaml -n <factory> (spec.path the repository, spec.readOnly false)), or pass { anywhere: true } to write ${at} all the same.`;
}

/**
 * Whether `dir` holds the workflows the board lists: the store's `workflows/`, or the `workflows/` of a repository the store knows — a
 * factory's, or `repo` when the caller names one, as the api names its own — or of the tree of a factory made from a template.
 * @param home The store's root folder.
 * @param dir The folder to judge.
 * @param known What the store knows of its factories' repositories and trees (`knownIn`).
 * @param repo A repository the caller names besides, or undefined for none.
 */
export function isWorkflowsHolderAt(home: string, dir: string, known: Known, repo?: string) {
  const at = path.resolve(dir);
  if (at === path.resolve(home, 'workflows')) return true;
  if (path.basename(at) !== 'workflows') return false;
  return knownHolds(known, path.dirname(at), repo);
}

/**
 * Where a workflow folder's runs would look for its agents and skills beside its own (`Places`): the repository or factory's tree it is in
 * — `<repo>/workflows/<name>`, for a repository a factory names — and the store. A folder of the store's is only the store's.
 * @param home The store's root folder.
 * @param workflowDir The workflow's folder.
 * @param known What the store knows of its factories' repositories and trees (`knownIn`).
 */
export function placesAroundAt(home: string, workflowDir: string, known: Known) {
  const repo = path.dirname(path.dirname(path.resolve(workflowDir)));
  return { ...(knownHolds(known, repo) ? { repo } : {}), home };
}
