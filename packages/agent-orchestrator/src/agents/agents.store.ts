/**
 * The agent files: the render of each step's agent for Claude Code (`agentFilesOf`), kept once in the frozen store (`agentFilesAt`),
 * the version of each skill it rendered (`renderedSkillVersions`), the rules each declares (`renderedSkillRules`) and the paths of its work
 * (`renderedSkillApplies`); and what the board's Agents page writes — an agent and the files beside it (`writeAgent`, `removeAgent`,
 * refused as `NotFound`, `Conflict` or `Invalid`). What a folder holds is `agents.ts`'s; this writes and reads it, and the agents of the
 * two places the board lists them from are read in `roster.store.ts`.
 *
 * Beneath the verbs, beside `record.store.ts`: it imports neither the engine nor a
 * verb, and no pure file imports it (`test/boundary.test.ts`). A run is changed by none of the writes: it froze its agents at
 * `nemia start`.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { workflowFilesOf } from '../frozen/files.store.ts';
import { frozenDir } from '../store-files/paths.store.ts';
import type { Run } from '../record/record.ts';
import {
  AGENTS_FOLDER,
  DEPENDENCY_PLUGIN,
  GIVEN_FOLDER,
  GIVEN_PLUGIN,
  splitFrontmatter,
  WorkflowError,
  type FileCause,
  type StepSpec,
} from '../step/step.ts';
import {
  agentNameReason,
  agentNameRefusal,
  parseAgent,
  renderAgent,
  type Agent,
  type AgentDraft,
  type SkillsFound,
  noCodingStyle,
  NO_CODING_STYLE,
  namesPlugin,
  pluginManifest,
  pluginOf,
  PROMPT_FILE,
  renderedPrompt,
  rendersAgent,
  definitionVersionRefusal,
  type DefinitionThere,
} from './agents.ts';
import type { VersionRefused } from '../folder/folder.ts';
import { frontmatterKey, passedIn } from '../former/former.ts';
import { bareSkillOf } from '../keys/index.ts';
import { linkRefusal } from '../folder/folder.ts';
import { agentUsers } from '../folder/folder.store.ts';
import { agentVersion } from './read.store.ts';
import { copySkillFiles, preloads, readSkillRules, skillsFor, skillVersion } from '../skills/read.store.ts';
import type { SkillApplies } from '../../contracts/due-applies.contract.ts';
import { appliesOf, withoutAllowedTools, type SkillRule } from '../skills/index.ts';
import { isWorkflowsHolderAt } from '../folder/write.store.ts';
import { NO_KNOWN, type Known } from '../folder/known.store.ts';
import { isDirectory } from '../record/record.store.ts';
import { AlreadyExists, Conflict, NotFound } from '../refusal/refusal.ts';
import { BESIDE, besideName, viewsJudged, type AgentBeside, type AgentSidecar } from './beside/beside.ts';
import { frozenSkillText } from '../store-files/frozen-files.store.ts';

/**
 * The manifest `manifest` written into the plugin folder `plugin`, where a harness reads a plugin's name from.
 * @param plugin The plugin's folder.
 * @param manifest The manifest's text.
 */
export function writePluginManifest(plugin: string, manifest: string) {
  fs.mkdirSync(path.join(plugin, '.claude-plugin'), { recursive: true });
  fs.writeFileSync(path.join(plugin, '.claude-plugin', 'plugin.json'), manifest);
}

/**
 * The skill folder `from` copied as files into `to` (`copySkillFiles`), its SKILL.md without its `allowed-tools` (`withoutAllowedTools`):
 * a skill copied into a session's plugin grants it no tool, whatever its source, and the source folder is never written.
 * @param name What a refusal calls the skill.
 * @param from The skill's folder.
 * @param to The folder in the plugin it is copied into.
 */
function copiedWithoutAllows(name: string, from: string, to: string) {
  copySkillFiles(from, to);
  const file = path.join(to, 'SKILL.md');
  const text = fs.readFileSync(file, 'utf8');
  const plain = withoutAllowedTools(`${name}/SKILL.md`, text);
  if (plain !== text) fs.writeFileSync(file, plain);
}

/**
 * The files of the run's plugins of skills, as a folder to keep (`FrozenDoor`): the plugin of the skills the run's repository's
 * dependencies ship, its manifest naming `DEPENDENCY_PLUGIN` and `skills/<name>/` as files (`copySkillFiles`), and in its `given/`
 * folder the plugin of the skills the factory gives the run that no offered folder holds (`GIVEN_PLUGIN`), laid out the same. A dependency
 * skill refused, two dependencies holding its name or a link that leaves, is left out. Answers no files where there is nothing to copy.
 * @param found The dependency skills by name, each the folder it is or the refusal of its name.
 * @param given The skills the factory gives the run, by name, each its folder.
 */
export function dependencyFilesOf(found: ReadonlyMap<string, string | WorkflowError>, given: ReadonlyMap<string, string> = new Map()) {
  const names = [...found].filter((entry): entry is [string, string] => typeof entry[1] === 'string');
  if (!names.length && !given.size) return undefined;
  const plugin = (dir: string, name: string, description: string) =>
    writePluginManifest(dir, JSON.stringify({ name, version: '0.0.0', description }, null, 2) + '\n');
  return renderedFiles((root) => {
    if (names.length) {
      plugin(root, DEPENDENCY_PLUGIN, "The skills the run's repository's dependencies ship.");
      for (const [name, dir] of names) copiedWithoutAllows(name, dir, path.join(root, 'skills', name));
    }
    if (given.size) {
      const at = path.join(root, GIVEN_FOLDER);
      plugin(at, GIVEN_PLUGIN, 'The skills the factory gives the run.');
      for (const [name, dir] of given) copiedWithoutAllows(name, dir, path.join(at, 'skills', name));
    }
  });
}

/**
 * The files of a folder `render` writes into a scratch folder, read as a folder to keep (`workflowFilesOf`); the scratch folder is removed.
 * @param render Writes the folder's files into the scratch folder it is given.
 */
function renderedFiles(render: (dir: string) => void) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'nemia-render-'));
  try {
    render(scratch);
    return workflowFilesOf(scratch);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

/**
 * The step's rendered folder `hex` names on the record: `frozen/<hex>` of the digest the run holds for it (`Run.agentFiles`); undefined
 * where the record holds none for the step (a step whose agent is not rendered, or a record not yet converted).
 * @param home The store's root.
 * @param run The run, by its `agentFiles`.
 * @param step The step's name.
 */
export const agentFilesAt = (home: string, run: Pick<Run, 'agentFiles'>, step: string) => {
  const hex = run.agentFiles?.[step];
  return hex === undefined ? undefined : frozenDir(home, hex);
};

/**
 * Whether a step's rendered folder `dir` is there as its flags name it (`renderedFlags`): the folder, and the plugin in it where the flags
 * name one (`namesPlugin`). A folder rendered under another plugin name, as one `nemia start` wrote before the plugin was renamed, is not:
 * its flags would name a plugin that is not there.
 * @param dir The step's rendered folder.
 * @param step The step, whose flags name the plugin looked for.
 */
export const renderedIn = (dir: string | undefined, step: StepSpec) =>
  dir !== undefined &&
  isDirectory(dir) &&
  (!namesPlugin(step) || (step.agent !== undefined && isDirectory(path.join(dir, pluginOf(step.agent.name)))));

/**
 * The files of the step's rendered agent, as a folder to keep (`FrozenDoor`): its prompt, its skills copied whole from where the load
 * found them (`skills`), each under its bare name (`bareSkillOf`), as the prompt names it, and its style. Rendered at `nemia start`, and
 * again whenever the run takes the revisions of its kinds (`renderAgain`): at its first filing while it has filed nothing, on `nemia
 * refresh`, and, where its factory follows revisions, when a filing is due and the files have moved (`followPass`); the new content is
 * kept under a new digest and the record's moved to it, the old folder left as it was. So in a pinned factory an edit of an agent or a
 * skill after a run has filed reaches it no more than an edit of its workflow does. A skill is copied as its files, never a link, and one
 * holding a link that is not followed is refused (`copySkillFiles`): the folder is the step's own. Answers no files where the step's agent
 * is not rendered (`rendersAgent`).
 * @param step The step, rendered where its agent is.
 * @param skills The skills the load found, by name, and where it looked for them.
 */
export function agentFilesOf(step: StepSpec, skills: SkillsFound) {
  const agent = step.agent;
  if (agent === undefined || !rendersAgent(step)) return undefined;
  return renderedFiles((dir) => {
    const plugin = path.join(dir, pluginOf(agent.name));
    const told = (agent.skills ?? []).map((name) => {
      const from = skills.at.get(name);
      if (typeof from !== 'string')
        throw new Error(
          `${step.name}: the skill ${name} of ${agent.name} is not where the load found it${from ? ` — ${from.message}` : ''}.`,
        );
      const bare = bareSkillOf(name);
      copiedWithoutAllows(name, from, path.join(plugin, 'skills', bare));
      return preloads(from)
        ? { name: bare, whole: splitFrontmatter(`${name}/SKILL.md`, fs.readFileSync(path.join(from, 'SKILL.md'), 'utf8')).body }
        : { name: bare };
    });
    if (namesPlugin(step)) writePluginManifest(plugin, pluginManifest(agent.name));
    if (agent.harnessPrompt === 'no-coding') {
      fs.mkdirSync(path.join(plugin, 'output-styles'), { recursive: true });
      fs.writeFileSync(path.join(plugin, 'output-styles', `${NO_CODING_STYLE}.md`), noCodingStyle(agent.name));
    }
    fs.writeFileSync(path.join(dir, PROMPT_FILE), renderedPrompt(step, told));
  });
}

/** The most skill folders the process remembers a version of. */
const RENDERED_VERSIONS_ENTRIES = 4096;

const versionsRemembered = new Map<string, string>();

/**
 * A rendered skill's version (`skillVersion`), remembered by its path in the run's frozen folder. A frozen folder is named by the digest of
 * its content and written read-only, so what is under a path never changes and the memo never goes stale; the least recently read is let go
 * past `RENDERED_VERSIONS_ENTRIES`. A skill whose copy is not there is not remembered.
 * @param dir The skill's folder inside a frozen step folder.
 */
const versionRemembered = (dir: string) => {
  const known = versionsRemembered.get(dir);
  if (known !== undefined) {
    versionsRemembered.delete(dir);
    versionsRemembered.set(dir, known);
    return known;
  }
  const version = skillVersion(dir);
  if (version === null) return null;
  versionsRemembered.set(dir, version);
  for (const old of [...versionsRemembered.keys()].slice(0, Math.max(0, versionsRemembered.size - RENDERED_VERSIONS_ENTRIES))) {
    versionsRemembered.delete(old);
  }
  return version;
};

/**
 * The version (`skillVersion`) of each skill `nemia start` rendered for a step of `run` (`agentFilesOf`), by the name its line writes,
 * read off its copy, filed under its bare name, in the step's folder (`agentFilesAt`): a skill whose copy is not there — a step whose
 * agent is not rendered, a folder gone — is left out.
 * @param home The store's root.
 * @param run The run, by its id.
 * @param step The step whose rendered skills are read.
 */
export function renderedSkillVersions(home: string, run: Pick<Run, 'agentFiles'>, step: StepSpec) {
  const agent = step.agent;
  if (!agent?.skills) return new Map() satisfies Map<string, string> as Map<string, string>;
  const at = agentFilesAt(home, run, step.name);
  if (at === undefined) return new Map() satisfies Map<string, string> as Map<string, string>;
  const skills = path.join(at, pluginOf(agent.name), 'skills');
  return new Map(
    agent.skills.flatMap((name) => {
      const version = versionRemembered(path.join(skills, bareSkillOf(name)));
      return version === null ? [] : [[name, version] as const];
    }),
  ) satisfies Map<string, string>;
}

/**
 * The rules (`readSkillRules`) each skill `nemia start` rendered for a step of `run` declares, by the name the skill's line writes, read
 * off its copy in the step's folder (`agentFilesAt`): a skill whose copy is not there, that declares none, or whose `rules.json` does not
 * read is left out.
 * @param home The store's root.
 * @param run The run, by its id.
 * @param step The step whose rendered skills are read.
 */
export function renderedSkillRules(home: string, run: Pick<Run, 'agentFiles'>, step: StepSpec) {
  const agent = step.agent;
  if (!agent?.skills) return new Map() satisfies Map<string, SkillRule[]> as Map<string, SkillRule[]>;
  const at = agentFilesAt(home, run, step.name);
  if (at === undefined) return new Map() satisfies Map<string, SkillRule[]> as Map<string, SkillRule[]>;
  const skills = path.join(at, pluginOf(agent.name), 'skills');
  return new Map(
    agent.skills.flatMap((name) => {
      try {
        const rules = readSkillRules(path.join(skills, bareSkillOf(name)));
        return rules.length ? [[name, rules] as const] : [];
      } catch (err) {
        if (err instanceof WorkflowError) return [];
        throw err;
      }
    }),
  ) satisfies Map<string, SkillRule[]> as Map<string, SkillRule[]>;
}

/**
 * The paths of the work (`appliesOf`) each skill `nemia start` rendered for a step of `run` declares, in the order the agent's `skills:`
 * gives them, by the name the skill's line writes, read off its copy's SKILL.md in the step's folder (`agentFilesAt`): a skill whose
 * copy is not there, or that declares none, is left out.
 * @param home The store's root.
 * @param run The run, by its id.
 * @param step The step whose rendered skills are read.
 */
export function renderedSkillApplies(home: string, run: Pick<Run, 'agentFiles'>, step: StepSpec) {
  const agent = step.agent;
  if (!agent?.skills) return [] satisfies SkillApplies[] as SkillApplies[];
  const hex = run.agentFiles?.[step.name];
  if (hex === undefined) return [] satisfies SkillApplies[] as SkillApplies[];
  const kept = [{ hex, folder: path.join(pluginOf(agent.name), 'skills') }];
  return agent.skills.flatMap((skill) => {
    const text = frozenSkillText(home, kept, bareSkillOf(skill));
    const globs = text === undefined ? [] : appliesOf(text);
    return globs.length ? [{ skill, globs }] : [];
  }) satisfies SkillApplies[];
}

/**
 * A write or a removal of an agent refused, in the package's words: `words` thrown as `NotFound` for an agent that is not there, as
 * `AlreadyExists` for a name another agent has, as `Conflict` for one changed since it was read or one steps still name — `users` says
 * which, as `<workflow>/<step>` — and as a `WorkflowError`, an `Invalid`, for the rest: `as` says the
 * cause's code and the field to mend. Nothing is thrown for no words.
 */
function refuse(
  name: string,
  words: string | undefined,
  as: typeof NotFound | typeof AlreadyExists | typeof Conflict | Pick<FileCause, 'reason' | 'field'>,
  users?: readonly string[],
) {
  if (!words) return;
  if (as === NotFound) throw new NotFound({ message: words, details: { kind: 'Agent', name } });
  if (as === AlreadyExists) throw new AlreadyExists({ message: words, details: { kind: 'Agent', name } });
  if (as === Conflict) throw new Conflict({ message: words, details: { kind: 'Agent', name, ...(users && { users: [...users] }) } });
  if ('reason' in as) throw new WorkflowError([{ ...as, message: words }]);
}

/** Refuse `name` where it is no agent's (`agentNameRefusal`), at `name`, by its code (`agentNameReason`). */
function refuseName(name: string) {
  const words = agentNameRefusal(name);
  if (words !== undefined) throw new WorkflowError([{ reason: agentNameReason(name), field: 'name', message: words }]);
}

/**
 * What `writeAgent` did: the agent as it now reads and its file's text, its version, and its files by name — written, and removed; under
 * `dryRun`, what it would.
 */
export type AgentWritten = { dir: string; agent: Agent; text: string; version: string; written: string[]; removed: string[] };

/**
 * Why no agent may be written to or removed from `dir`, or `undefined`: an agent is a file in `agents/` beside the workflows the board
 * lists — the store's (`<store>/workflows/agents`) or a repository's the store knows (`<repo>/workflows/agents`, for a factory's repo or
 * the `repo` the caller names). Anywhere else only with `{ anywhere: true }`.
 */
function agentPlaceRefusal(home: string, dir: string, anywhere: boolean, repo?: string, known = NO_KNOWN) {
  if (path.basename(dir) !== AGENTS_FOLDER) {
    return `${dir} is not a folder of agents: the agents the workflows name are in the ${AGENTS_FOLDER}/ beside them. Name <workflows>/${AGENTS_FOLDER}.`;
  }
  if (anywhere || isWorkflowsHolderAt(home, path.dirname(dir), known, repo)) return undefined;
  return `${dir} is not the store's ${AGENTS_FOLDER}/ (${path.join(path.resolve(home, 'workflows'), AGENTS_FOLDER)}) nor a repository's the store knows (<repo>/workflows/${AGENTS_FOLDER}, for a factory's repo), the two places the board lists agents from. Write it to one of the two, give its repository to a factory (nemia apply -f volume.yaml -n <factory> (spec.path the repository, spec.readOnly false)), or pass { anywhere: true } to write ${dir} all the same.`;
}

/** Whether two paths are one file on disk: a rename by case, where the filesystem does not tell case apart. */
function sameFile(a: string, b: string) {
  const [x, y] = [fs.statSync(a, { throwIfNoEntry: false }), fs.statSync(b, { throwIfNoEntry: false })];
  return Boolean(x && y && x.ino === y.ino && x.dev === y.dev);
}

const inUse = (name: string, users: readonly string[], does: string) =>
  `${AGENTS_FOLDER}/${name}.md is named by ${users.length === 1 ? 'a step' : `${users.length} steps`} beside it — ${users.join(', ')} — and ${does} would leave ${users.length === 1 ? 'it' : 'each'} naming an agent that is not there, which the workflow refuses to load. Give ${users.length === 1 ? 'that step' : 'those steps'} another agent, or remove the \`agent:\` line, first.`;

/**
 * The steps of `repo`'s workflows that are given the store's agent `name`, as `<workflow>/<step>` — none unless `at` is the store's folder
 * of agents and the repository has no agent of that name of its own, in `workflows/agents/` or `.claude/agents/`, which its workflows find
 * first (`lookupRoots`). The one repository the caller names: the store does not know which others give their workflows its agents.
 */
function repoUsers(home: string, at: string, name: string, repo: string | undefined) {
  if (repo === undefined || at !== path.join(path.resolve(home), 'workflows', AGENTS_FOLDER)) return [];
  const own = [path.join(repo, 'workflows', AGENTS_FOLDER), path.join(repo, '.claude', AGENTS_FOLDER)];
  if (own.some((dir) => path.resolve(dir) === at || fs.existsSync(path.join(dir, `${name}.md`)))) return [];
  return agentUsers(path.join(repo, 'workflows'), name);
}

/** `inUse`, for the steps of a repository's workflows that are given the store's agent (`repoUsers`). */
const inUseByRepo = (name: string, users: readonly string[], repo: string, does: string) =>
  `${AGENTS_FOLDER}/${name}.md is named by ${users.length === 1 ? 'a step' : `${users.length} steps`} of the repository ${repo} — ${users.join(', ')} — which has no ${name} of its own, so its workflows are given this one, and ${does} would leave ${users.length === 1 ? 'it' : 'each'} naming an agent that is not there, which the workflow refuses to load. Give ${users.length === 1 ? 'that step' : 'those steps'} another agent or remove the \`agent:\` line, or copy this agent into ${path.join(repo, 'workflows', AGENTS_FOLDER)}/ (git shows it as a change to commit), first.`;

/** Refused, `Conflict`, while a step of `repo`'s workflows is given the store's agent `name` (`repoUsers`), and `does` would break it. */
function refuseRepoUsers(home: string, at: string, name: string, repo: string | undefined, does: string) {
  if (repo === undefined) return;
  const theirs = repoUsers(home, at, name, repo);
  if (theirs.length) refuse(name, inUseByRepo(name, theirs, repo, does), Conflict, theirs);
}

/** The version of the agent `name` as it reads just after it was written, `version`; `NotFound` where it no longer reads. */
function readBack(name: string, version: string | null) {
  if (version !== null) return version;
  throw new NotFound({
    message: `${AGENTS_FOLDER}/${name}.md does not read back after it was written: something removed it meanwhile. Read the agents again, and write it once more.`,
    details: { kind: 'Agent', name },
  });
}

/** A version judged refused (`definitionVersionRefusal`), thrown as the refusal of its kind; nothing for none. */
function refuseVersion(name: string, refused: VersionRefused | null) {
  if (refused !== null)
    refuse(
      name,
      refused.message,
      refused.kind === 'NotFound'
        ? NotFound
        : refused.kind === 'AlreadyExists'
          ? AlreadyExists
          : refused.kind === 'Conflict'
            ? Conflict
            : { reason: 'FieldValueRequired', field: 'version' },
    );
}

/** What is at the agent `name` of `at` now, as the version judgement reads it: its version, or nothing. */
const thereOf = (version: string | null) => (version === null ? { kind: 'none' } : { kind: 'held', version }) satisfies DefinitionThere;

/**
 * `draft` with the `overridable:` line the file at `at` has, read at `version` (none for a new agent), where the draft does not say the
 * line (`AgentDraft.overridable` absent): a page that does not know the line saves the agent without widening what its steps may override.
 * `null` in the draft takes it out. The same for the variables and flags its harness's block passes through (`AgentDraft.passed`), which
 * a page that does not know them must not drop by saving.
 */
function keptOffer(draft: AgentDraft, version: string | null, at: string) {
  if (version === null || !fs.existsSync(at)) return draft;
  const text = fs.readFileSync(at, 'utf8');
  const offer = draft.overridable === undefined ? frontmatterKey(text, 'overridable') : undefined;
  const passed = draft.passed === undefined ? passedIn(text) : undefined;
  return { ...draft, ...(offer !== undefined && { overridable: offer }), ...(passed !== undefined && { passed }) };
}

/** What a write of an agent is given besides the agent: the version it was read at, where it is allowed, and what the store knows. */
type WriteOptions = {
  version: string | null;
  from?: string;
  beside?: AgentBeside;
  anywhere?: boolean;
  repo?: string;
  known?: Known;
  dryRun?: boolean;
};

/** One sidecar file a write sends, with the frontmatter key that names it in the agent's file. */
type Given = (typeof BESIDE)[number] & { sidecar: AgentSidecar | null; named: string | undefined };

/**
 * The other agents of the folder that name `file` beside them, under any of their keys.
 * @param at The folder of agents.
 * @param own The names that are the agent's own: its name, and the one it is renamed from.
 * @param file The file's name.
 */
function besideUsers(at: string, own: readonly string[], file: string) {
  const names = (fs.existsSync(at) ? fs.readdirSync(at) : []).filter((f) => f.endsWith('.md')).map((f) => path.basename(f, '.md'));
  return names.filter((name) => {
    const text = own.includes(name) ? undefined : heldText(at, `${name}.md`);
    return text !== undefined && BESIDE.some(({ key }) => frontmatterKey(text, key) === file);
  });
}

/**
 * Refuses a sidecar sent with a text that is not the only one its file would hold: an earlier key sends the file with another, or another
 * agent names it too and its text would change.
 * @param one The kind of sidecar, with the one sent.
 * @param earlier The kinds before it, each with the one sent.
 * @param at The folder of agents written in.
 * @param own The agent's name, and the one it is renamed from.
 */
function refuseShared({ key, what, suggest, sidecar }: Given, earlier: readonly Given[], at: string, own: readonly [string, string]) {
  if (!sidecar) return;
  const [name] = own;
  const as = { reason: 'FieldValueDuplicate', field: `${key}.file` } as const;
  if (earlier.some((one) => one.sidecar?.file === sidecar.file && one.sidecar.text !== sidecar.text))
    refuse(name, `${sidecar.file} is sent twice with two texts, and a file holds one: name the ${what} ${suggest(name)}, say.`, as);
  const others = heldText(at, sidecar.file) === sidecar.text ? [] : besideUsers(at, own, sidecar.file);
  if (others.length)
    refuse(
      name,
      `${sidecar.file} is named by ${others.join(', ')} too, and changing it here would change ${others.length === 1 ? 'that agent' : 'those agents'}. Name one of this agent's own: ${suggest(name)}, say.`,
      as,
    );
}

/**
 * Refuses each sidecar a write sends that is no name of the kind, that the agent's file does not name, that is a link, or whose text is not
 * the agent's alone to change (`refuseShared`).
 * @param given Each kind of sidecar, with the one sent.
 * @param at The folder of agents written in.
 * @param name The agent written.
 * @param old The name it is renamed from, or its own.
 */
function refuseSidecars(given: readonly Given[], at: string, name: string, old: string) {
  const linked = (target: string) => Boolean(fs.lstatSync(target, { throwIfNoEntry: false })?.isSymbolicLink());
  for (const [nth, one] of given.entries()) {
    const { key, what, suggest, sidecar, named: mine } = one;
    if (!sidecar) continue;
    const field = `${key}.file`;
    if (!besideName(sidecar.file))
      refuse(
        name,
        `\`${sidecar.file}\` is not a ${what}'s name: it is a .json file beside the agent, named with no folder — ${suggest(name)}, say.`,
        { reason: 'FieldValueInvalid', field },
      );
    if (sidecar.file !== mine)
      refuse(
        name,
        `the ${what} is ${sidecar.file}, and ${AGENTS_FOLDER}/${name}.md ${mine === undefined ? 'names none' : `names ${mine}`}: a ${what} travels with the agent whose \`${key}:\` names it. Set \`${key}: ${sidecar.file}\`, or send none.`,
        { reason: 'FieldValueInvalid', field },
      );
    if (linked(path.join(at, sidecar.file)))
      refuse(
        name,
        linkRefusal(
          path.join(at, sidecar.file),
          `a ${what} is its agent's own: a write follows a link, and would write into whatever it points at, outside the folder.`,
        ),
        { reason: 'FieldValueInvalid', field },
      );
    refuseShared(one, given.slice(0, nth), at, [name, old]);
  }
}

/**
 * Every judgement of a write of an agent, made before a byte is written: the folder, the names, the agent's file as it would be, and the
 * agent it parses as. `writeAgent` is the one that writes.
 * @param home The store's root.
 * @param dir The folder of agents.
 * @param draft The agent as the person wrote it.
 * @param options What the write is given besides the agent.
 */
function agentWriteJudged(
  home: string,
  dir: string,
  draft: AgentDraft,
  { version, from, beside, anywhere = false, repo, known, ...rest }: WriteOptions,
) {
  const at = path.resolve(dir);
  const name = draft?.name;
  if (Object.hasOwn(rest, 'card'))
    refuse(name, '`card` is not written with an agent: its card is generated from its skills. Send the agent without it.', {
      reason: 'FieldValueNotSupported',
      field: 'card',
    });
  refuse(name, agentPlaceRefusal(home, at, anywhere, repo, known), { reason: 'FieldValueInvalid', field: 'dir' });
  refuseName(name);
  const old = from ?? name;
  if (from !== undefined) refuseName(from);
  if (from !== undefined && version === null)
    refuse(name, `a new agent is not renamed from another: to rename ${AGENTS_FOLDER}/${from}.md, give the version it was read at.`, {
      reason: 'FieldValueRequired',
      field: 'version',
    });
  const file = (n: string) => path.join(at, `${n}.md`);
  const linked = (target: string) => Boolean(fs.lstatSync(target, { throwIfNoEntry: false })?.isSymbolicLink());
  const linkWhy = "an agent's file is its own: a write follows a link, and would write into whatever it points at, outside the folder.";
  for (const target of new Set([file(name), file(old)]))
    if (linked(target)) refuse(name, linkRefusal(target, linkWhy), { reason: 'FieldValueInvalid', field: 'name' });
  const renamed = old !== name;
  const versionOf = (n: string) => agentVersion(at, n, skillsAt(home, at, repo));
  const judged = version === null ? name : old;
  refuseVersion(judged, definitionVersionRefusal('agent', judged, 'write', thereOf(versionOf(judged)), version ?? undefined));
  if (renamed) {
    if (fs.existsSync(file(name)) && !sameFile(file(name), file(old)))
      refuse(
        name,
        `${AGENTS_FOLDER}/${name}.md is there already, and renaming ${old} to it would write over it. Give ${old} another name.`,
        AlreadyExists,
      );
    const users = agentUsers(path.dirname(at), old);
    if (users.length) refuse(old, inUse(old, users, `renaming it to ${name}`), Conflict, users);
    refuseRepoUsers(home, at, old, repo, `renaming it to ${name}`);
  }
  const text = renderAgent(keptOffer(draft, version, file(old)));
  const given = BESIDE.map((kind) => ({ ...kind, sidecar: beside?.[kind.key] ?? null, named: frontmatterKey(text, kind.key) }));
  refuseSidecars(given, at, name, old);
  const sending = [...new Map(given.flatMap(({ sidecar }) => (sidecar ? [[sidecar.file, sidecar] as const] : []))).values()];
  const read = (f: string) => {
    const sent = sending.find((s) => s.file === f);
    if (sent) return sent.text;
    try {
      return fs.readFileSync(path.resolve(at, f), 'utf8');
    } catch {
      return undefined;
    }
  };
  const agent = parseAgent(name, text, read);
  viewsJudged(agent);
  return { at, name, old, text, agent, sending, file, versionOf };
}

/**
 * The files a write of an agent would touch, by name: the sidecars whose text differs from the folder's, and the agent's own file, written,
 * and the file a rename leaves, removed.
 * @param at The folder of agents.
 * @param name The agent written.
 * @param old The name it is renamed from, or its own.
 * @param sending The sidecars sent.
 */
function agentFilesWould(at: string, name: string, old: string, sending: readonly AgentSidecar[]) {
  const written = sending.filter((s) => heldText(at, s.file) !== s.text).map((s) => s.file);
  return { written: [...written, `${name}.md`], removed: old === name ? [] : [`${old}.md`] };
}

const heldText = (at: string, f: string) => {
  try {
    return fs.readFileSync(path.join(at, f), 'utf8');
  } catch {
    return undefined;
  }
};

/**
 * The files of a judged write of an agent written, each sidecar put back as it was where a later write fails.
 * @param judged What `agentWriteJudged` answered.
 */
function agentFilesWritten({ at, name, old, text, sending, file }: ReturnType<typeof agentWriteJudged>) {
  fs.mkdirSync(at, { recursive: true });
  const written: string[] = [];
  const removed: string[] = [];
  const renamed = old !== name;
  const before = sending.map((sidecar) => ({ sidecar, was: heldText(at, sidecar.file) }));
  try {
    for (const { sidecar, was } of before) {
      if (was === sidecar.text) continue;
      fs.writeFileSync(path.join(at, sidecar.file), sidecar.text);
      written.push(sidecar.file);
    }
    if (renamed && sameFile(file(name), file(old))) {
      fs.rmSync(file(old));
      removed.push(`${old}.md`);
    }
    fs.writeFileSync(file(name), text);
    written.push(`${name}.md`);
  } catch (err) {
    for (const { sidecar, was } of before) {
      if (!written.includes(sidecar.file)) continue;
      if (was === undefined) fs.rmSync(path.join(at, sidecar.file), { force: true });
      else fs.writeFileSync(path.join(at, sidecar.file), was);
    }
    throw err;
  }
  if (renamed && !removed.length) {
    fs.rmSync(file(old));
    removed.push(`${old}.md`);
  }
  return { written, removed };
}

/**
 * An agent written from a draft (`renderAgent`): what the board's Agents page saves, and the inverse of `loadAgents` for one agent. `dir`
 * is a folder of agents, `<workflows>/agents`, and a run is not changed by any of it: a run froze its folder, and the agents its steps
 * name, at `nemia start`, so a write changes what a later `nemia start` freezes and nothing else.
 *
 * `version` is the agent's as it was read (`agentVersion`), or `null` for a new agent; `from` names the agent the draft was read from, when
 * it is renamed. Judged whole before a byte is written, each refusal by name: the place (`agentPlaceRefusal`), each name as a file's
 * (`agentNameRefusal`), a link where a file would be written or removed, a new agent whose name is taken, an agent not there or changed
 * since `version` was read, a rename onto another agent or of one steps still name — saying which — and then the file as it would be,
 * rendered and parsed as `loadAgents` parses one, so every key and value the parser refuses is refused here, in its words, and each view it
 * names judged against its own schema (`viewsJudged`), whether the write sent either or the folder holds it. A `card` option
 * is refused: the card is generated from the agent's skills, and a card file sent would be dropped unsaid. With `repo`, the version is read
 * with the skills a start on `repo` finds (`agentSkillsFound`), as the board lists it; without, with those beside the folder.
 *
 * `beside` holds the files the agent's `output:`, `view:` and `gateView:` name (`AgentBeside`), each written beside it with it: a
 * `.json` file's name with no folder, the one that key names, not a link, and not a file another agent names unless it is sent as it is
 * held. Without one, the file that key names is read from the folder as it is. A key whose line is taken off, or pointed at another file,
 * leaves the file it named where it is, so a field cleared by mistake costs no one the schema they wrote; removing the agent takes its
 * files with it (`removeAgent`).
 *
 * Renamed by case where the filesystem does not tell case apart, the file it is renamed from is removed before the one it is renamed to
 * is written, as in `writeWorkflow`.
 * A write that fails puts each file beside the agent back as it was, so an agent not written leaves nothing of itself behind.
 * @param home The store's root, whose place the folder must be in and whose skills the version counts.
 * @param dir The folder of agents the agent is written in.
 * @param draft The agent as the person wrote it, rendered to its file.
 * @param options What the write is given besides the agent (`WriteOptions`): with `dryRun` every judgement above is made and no file is
 * touched, the answer holding the files it would write and remove, and the version it was sent at.
 */
export function writeAgent(home: string, dir: string, draft: AgentDraft, options: WriteOptions) {
  const judged = agentWriteJudged(home, dir, draft, options);
  const { at, name, old, text, agent, sending, versionOf } = judged;
  if (options.dryRun === true) return { dir: at, agent, text, version: options.version ?? '', ...agentFilesWould(at, name, old, sending) };
  const files = agentFilesWritten(judged);
  return { dir: at, agent, text, version: readBack(name, versionOf(name)), ...files };
}

/**
 * An agent removed: its file, and each file it names beside it (`BESIDE`) unless another agent names that one too. Refused, by name, as a
 * write is — the place, the name, a link, an agent not there or changed since `version` was read — and while any step of any workflow
 * beside it still names it, saying which: removed, each of those workflows would stop loading. An agent of the store is refused too while a
 * step of `repo`'s workflows is given it, the repository having none of that name (`repoUsers`); other repositories are not read, since the
 * store does not know them, and one that named the agent refuses to load its workflow until given another.
 * @param home The store's root, whose place the folder must be in.
 * @param dir The folder of agents the agent is removed from.
 * @param name The agent's name.
 */
export function removeAgent(
  home: string,
  dir: string,
  name: string,
  { version, anywhere = false, repo, known }: { version: string | null; anywhere?: boolean; repo?: string; known?: Known },
) {
  const at = path.resolve(dir);
  refuse(name, agentPlaceRefusal(home, at, anywhere, repo, known), { reason: 'FieldValueInvalid', field: 'dir' });
  refuseName(name);
  const file = path.join(at, `${name}.md`);
  if (fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink())
    refuse(name, linkRefusal(file, "an agent's file is its own, and this one is not a file in the folder. Remove the link by hand."), {
      reason: 'FieldValueInvalid',
      field: 'name',
    });
  const now = agentVersion(at, name, skillsAt(home, at, repo));
  if (now === null) refuse(name, `${AGENTS_FOLDER}/${name}.md is not there: it was removed already.`, NotFound);
  refuseVersion(name, definitionVersionRefusal('agent', name, 'remove', thereOf(now), version ?? undefined));
  const users = agentUsers(path.dirname(at), name);
  if (users.length) refuse(name, inUse(name, users, 'removing it'), Conflict, users);
  refuseRepoUsers(home, at, name, repo, 'removing it');
  const read = (f: string) => {
    try {
      return fs.readFileSync(path.join(at, f), 'utf8');
    } catch {
      return undefined;
    }
  };
  const mine = BESIDE.map(({ key }) => frontmatterKey(read(`${name}.md`) ?? '', key));
  fs.rmSync(file);
  const removed = [`${name}.md`];
  for (const named of mine) {
    if (named === undefined || !besideName(named)) continue;
    const shared = fs
      .readdirSync(at)
      .some((f) => f.endsWith('.md') && BESIDE.some(({ key }) => frontmatterKey(read(f) ?? '', key) === named));
    const sidecarAt = path.join(at, named);
    if (!shared && fs.lstatSync(sidecarAt, { throwIfNoEntry: false })?.isFile()) {
      fs.rmSync(sidecarAt);
      removed.push(named);
    }
  }
  return { dir: at, removed };
}

/**
 * The skills a write's or a removal's version is read with: found as `repo`'s start finds them, as the board's listing reads the version
 * the write carries back, or beside the folder alone with no `repo`. Read one way and checked another, an agent whose skill is in the
 * repository's `.claude/skills/` would be refused as changed since it was read on every save.
 */
const skillsAt = (home: string, at: string, repo: string | undefined) =>
  repo === undefined ? undefined : skillsFor(path.join(path.dirname(path.resolve(at)), '_'), { repo: path.resolve(repo), home });
