/**
 * What an upgrade installs, as the person approves it: what runs on the machine, the roles it is given, the MCP servers its sessions
 * load, the keys of Secrets its steps, its checks and its programs are given, the steps it adds, changes or removes, the agents that read
 * new text and the settings it adds. Worked out from the files of the
 * tree before and after, never from an author's words, so an update says only what it asks for beyond what the factory had. Pure.
 */
import { AGENTS_FOLDER, CARRIED_FOLDER, FRONTMATTER, isWorkflowPage } from '../../step/step.ts';
import type { Settings } from '../applied/settings.ts';
import type { TreeFile } from './merge.ts';
import { namesIn } from '../servers/index.ts';
import { programLines, stepUses, useLine } from '../../secret/index.ts';
import { keysOf } from './relied.ts';
import { SETS_SECRETS, setsSecret } from './sets-secrets.ts';

/** What an upgrade installs beyond what the factory had, each a line a person reads; every list empty where it installs nothing. */
export type Installed = {
  readonly runs: readonly string[];
  readonly roles: readonly string[];
  readonly servers: readonly string[];
  /** Each key of a Secret a step or a check is given (`useLine`), or a program (`programLines`). */
  readonly secrets: readonly string[];
  readonly steps: readonly string[];
  readonly reads: readonly string[];
  readonly settings: readonly string[];
};

/** A file of a workflow, by its place in a tree: the workflow, then the file. */
const IN_WORKFLOW = /^workflows\/([^/]+)\/([^/]+)\.md$/;

/** The folders of a tree whose files give access in Nemia, each a role or a binding of one. */
const ACCESS = /^(roles|rolebindings|clusterrolebindings)\/([^/]+)\//;

/** The step keys whose value is a command run on the machine. */
const COMMANDS = ['run', 'check', 'checks'] as const;

/** The text of a file past its frontmatter: what a session of the step or the agent reads. */
const bodyOf = (bytes: Buffer | undefined) => (bytes === undefined ? undefined : bytes.toString('utf8').replace(FRONTMATTER, ''));

/** The commands a step's keys run, as one text to compare: empty where it runs none. */
const commandsOf = (keys: Readonly<Record<string, unknown>>) =>
  COMMANDS.some((key) => keys[key] !== undefined) ? JSON.stringify(COMMANDS.map((key) => keys[key] ?? null)) : '';

/** The servers a tree's steps and agents load, each once. */
function serversIn(files: ReadonlyMap<string, Buffer>) {
  const names = new Set<string>();
  for (const [path, bytes] of files)
    if (IN_WORKFLOW.test(path) && !isWorkflowPage(path.slice(path.lastIndexOf('/') + 1)))
      for (const name of namesIn(keysOf(bytes).mcp)) names.add(name);
  return names;
}

/** A line for each key of a Secret the steps of a tree and their checks are given (`stepUses`), as a person approves it. */
const secretsIn = (files: ReadonlyMap<string, Buffer>) =>
  [...files].flatMap(([path, bytes]) => {
    const [, workflow, leaf] = IN_WORKFLOW.exec(path) ?? [];
    if (workflow === undefined || leaf === undefined || workflow === AGENTS_FOLDER || workflow === CARRIED_FOLDER) return [];
    const step = `${workflow}/${leaf}`;
    return isWorkflowPage(`${leaf}.md`) ? [] : stepUses(step, keysOf(bytes)).map((use) => useLine(step, use));
  });

/** The lines an install says of a tree's files, gathered as its files are read. */
type Found = { runs: string[]; roles: Set<string>; steps: string[]; reads: Set<string> };

/** What the step at `path` of `now` says it installs, `before` the file it was, into `found`. */
function stepFound(path: string, before: Buffer | undefined, bytes: Buffer, hires: Readonly<Record<string, string>>, found: Found) {
  const [, workflow, leaf] = IN_WORKFLOW.exec(path) ?? [];
  if (workflow === undefined || leaf === undefined || workflow === CARRIED_FOLDER || isWorkflowPage(`${leaf}.md`)) return;
  const newText = bodyOf(before) !== bodyOf(bytes);
  if (workflow === AGENTS_FOLDER) {
    if (newText) found.reads.add(leaf);
    return;
  }
  const step = `${workflow}/${leaf}`;
  const keys = keysOf(bytes);
  found.steps.push(`${before === undefined ? 'adds' : 'changes'} ${step}`);
  const command = commandsOf(keys);
  if (command !== '' && command !== commandsOf(keysOf(before))) found.runs.push(`a command of ${step}`);
  const agent = hires[step] ?? (typeof keys.agent === 'string' ? keys.agent : undefined);
  if (agent !== undefined && newText) found.reads.add(agent);
}

/** What the file at `path` of the tree `is` says it installs, `before` the file it was, into `found`: nothing where it did not change. */
function fileFound(
  path: string,
  before: Buffer | undefined,
  is: ReadonlyMap<string, Buffer>,
  hires: Readonly<Record<string, string>>,
  found: Found,
) {
  const bytes = is.get(path);
  if (bytes === undefined || before?.equals(bytes) === true) return;
  if (path.startsWith(`workflows/${CARRIED_FOLDER}/`)) found.runs.push(`carried file ${path.slice(`workflows/${CARRIED_FOLDER}/`.length)}`);
  const access = ACCESS.exec(path);
  if (access !== null) found.roles.add(`${access[1]?.replace(/s$/, '')} ${access[2]}${setsSecret(path, is) ? SETS_SECRETS : ''}`);
  stepFound(path, before, bytes, hires, found);
}

/** The steps of `was` that `is` has not, each as it is removed. */
const removedSteps = (was: ReadonlyMap<string, Buffer>, is: ReadonlyMap<string, Buffer>) =>
  [...was.keys()].flatMap((path) => {
    const [, workflow, leaf] = IN_WORKFLOW.exec(path) ?? [];
    if (workflow === undefined || leaf === undefined || is.has(path) || workflow === AGENTS_FOLDER || workflow === CARRIED_FOLDER)
      return [];
    return isWorkflowPage(`${leaf}.md`) ? [] : [`removes ${workflow}/${leaf}`];
  });

/**
 * What the tree `now` installs that `base` did not have, as the person approves it before it is written.
 * @param base The files the factory's base holds; none for a factory that had no base.
 * @param now The files of the render it is to take.
 * @param hires The agent hired into each step of `now`, by `<workflow>/<step>`.
 * @param settings The factory's settings before, and those it renders with now.
 * @param programs The programs the factory's wiring names before, and those the render's names, each by name with its spec as text.
 */
export function installedBy(
  base: readonly TreeFile[],
  now: readonly TreeFile[],
  hires: Readonly<Record<string, string>>,
  settings: { before: Settings; now: Settings },
  programs: { before: ReadonlyMap<string, string>; now: ReadonlyMap<string, string> },
) {
  const was = new Map(base.map(({ path, bytes }) => [path, bytes]));
  const is = new Map(now.map(({ path, bytes }) => [path, bytes]));
  const found: Found = { runs: [], roles: new Set(), steps: [], reads: new Set() };
  for (const path of is.keys()) fileFound(path, was.get(path), is, hires, found);
  for (const [name, spec] of programs.now) if (programs.before.get(name) !== spec) found.runs.push(`the program ${name}`);
  const servers = serversIn(was);
  const secrets = [...secretsIn(was), ...programLines(programs.before)];
  return {
    runs: found.runs,
    roles: [...found.roles],
    servers: [...serversIn(is)].filter((name) => !servers.has(name)),
    secrets: [...secretsIn(is), ...programLines(programs.now)].filter((line) => !secrets.includes(line)),
    steps: [...found.steps, ...removedSteps(was, is)].sort(),
    reads: [...found.reads].sort(),
    settings: Object.keys(settings.now)
      .filter((key) => !(key in settings.before))
      .map((key) => `${key}=${String(settings.now[key])}`),
  } satisfies Installed;
}

/**
 * Whether `installed` hands a stranger's code something: it runs a command on the machine, or gives a step, a check or a program a key of a
 * Secret.
 * @param installed What an install, an upgrade or an add-on brings; undefined for nothing.
 */
export const runsOrGiven = (installed: Installed | undefined) =>
  installed !== undefined && installed.runs.length + installed.secrets.length > 0;

/**
 * Whether `installed` lets something set the values of the factory's Secrets: a role that does, or a binding of one.
 * @param installed What an install, an upgrade or an add-on brings; undefined for nothing.
 */
export const givesSecretsWrite = (installed: Installed | undefined) =>
  installed?.roles.some((line) => line.endsWith(SETS_SECRETS)) === true;

/**
 * Whether `installed` says nothing: an upgrade that installs nothing new.
 * @param installed What an upgrade installs.
 */
export const installsNothing = (installed: Installed) => Object.values(installed).every((lines) => lines.length === 0);
