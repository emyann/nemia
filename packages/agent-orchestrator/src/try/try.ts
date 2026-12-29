/**
 * An agent of yours tried on a short brief: a hidden one-step folder team of the store's own, `tries/<agent>/try.md`, started as any
 * folder run is — with no repository, in folders the run makes under `runs/<id>/`, and a budget of a dollar. Its step names the agent and
 * fences it to its folder, never wider than the agent's own (`directoryFence`): `dontAsk`, or the agent's mode where narrower, allowed
 * `Edit(**)` over an agent whose mode writes unasked and otherwise only the agent's own rules inside its folder — so every read outside
 * its folder is denied and nothing it writes lands outside the run. Pure: where the folder is, what its step says, and why an agent cannot
 * be tried; the store writes the folder (`tryFolder`).
 */
import path from 'node:path';
import { fenceListsOf, HARNESSES, isRemoteHarness } from '../harness/harness.ts';
import { renderFrontmatter } from '../frontmatter/frontmatter.ts';
import { fencedPairs, frontmatterKey } from '../former/former.ts';
import { workflowNameReason } from '../folder/folder.ts';
import { AGENTS_FOLDER } from '../step/step.ts';
import { directoryFence } from '../workflow/index.ts';
import { DEFAULT_NAMESPACE } from '../factory/factory.ts';
import { unheldWords, unheldServers } from '../factory/servers/index.ts';
import { namesIn } from '../factory/upgrade/index.ts';

/** The cap on a try, in dollars: what its step's `budget:` says. */
export const TRY_BUDGET = 1;

/**
 * Where every try's folder is: `tries/` in the store `home`, beside `workflows/`.
 * @param home The store's root folder.
 */
export const triesDir = (home: string) => path.join(home, 'tries');

/**
 * The folder the agent `name`'s try is started from.
 * @param name The agent's name.
 * @param home The store's root folder.
 */
export const tryDir = (name: string, home: string) => path.join(triesDir(home), name);

/**
 * Where your agents are, in the store `home`: what a copy into yours copies into, and the one place an agent is tried from.
 * @param home The store's root folder.
 */
export const yourAgentsDir = (home: string) => path.join(home, 'workflows', AGENTS_FOLDER);

/** What the step's frontmatter records the agent's version under: a comment, which the parser skips. */
const VERSION_LINE = '# version ';

/** An agent's keys the try's fence is read from, as its file writes them. */
export type FencedKeys = { permissionMode?: string; allowedTools?: string };

/** The fence a try writes: its permission mode and allow rules. */
export type TryFence = { permissionMode: string; allowedTools: string[] };

/**
 * `text` quoted for a POSIX shell, as a command a person pastes says a path.
 * @param text The text to quote.
 */
const shellQuoted = (text: string) => `'${text.replace(/'/g, `'\\''`)}'`;

/**
 * The fence a try of agent `name`, whose keys are `keys`, writes (`directoryFence`), or why it has none: the agent's mode asks first and
 * every one of its allow rules reaches outside the try's folder, so a step that narrows it to the folder cannot be written.
 * @param name The agent's name, said in the refusal.
 * @param keys The agent's keys that say its fence: its mode and its allow rules.
 */
export function tryFence(name: string, keys: FencedKeys) {
  return (
    directoryFence(keys.permissionMode, keys.allowedTools) ??
    `${name} allows \`${keys.allowedTools}\` in a mode that asks first (\`${keys.permissionMode}\`), and a try runs in a folder of its own, fenced no wider than its agent: none of those rules is inside the folder, and a step cannot allow nothing, so the try would run with them all. To try it, allow it an edit inside its folder — \`Edit(**)\` — or give it a mode that edits unasked, \`acceptEdits\`.`
  );
}

/**
 * The try's step file: the agent, the cap, the agent's version it was written at, and the try's fence `fence` (`tryFence`). Its keys are
 * written as YAML (`renderFrontmatter`), after the version's comment line.
 * @param name The agent's name.
 * @param version The agent's version, written as a comment line.
 * @param fence The try's fence (`tryFence`).
 */
export const tryText = (name: string, version: string, fence: TryFence) =>
  [
    '---',
    `${VERSION_LINE}${version}`,
    renderFrontmatter(
      fencedPairs([
        ['kind', 'step'],
        ['place', 'folder'],
        ['agent', name],
        ['budget', String(TRY_BUDGET)],
        ['permissionMode', fence.permissionMode],
        ...(fence.allowedTools.length ? [['allowedTools', fence.allowedTools.join(', ')] as const] : []),
      ]),
    ).replace(/\n$/, ''),
    '---',
    'A rehearsal of the brief: work in this folder, and write what you make here.',
    '',
  ].join('\n');

/**
 * Why an agent's try cannot be started from `tries/<name>`, or null. A try's folder is one level under `tries/`, so `tries/` is its root,
 * where a start looks for `agents/` and `skills/` before the store's (`lookupRoots`), and for `carried/`: a folder of such a name is no
 * workflow (`workflowNameReason`), and one agent's try would stand where every other try looks for its agents, skills or carried files.
 * @param name The agent's name.
 * @param home The store's root folder.
 */
function tryNameRefusal(name: string, home: string) {
  if (workflowNameReason(name) !== 'Reserved') return null;
  return `An agent named \`${name}\` cannot be tried: its try's folder would be ${tryDir(name, home)}, where every try looks for its ${name} first, and a folder named \`${name}\` is not a workflow. Rename the agent to try it.`;
}

/**
 * The harnesses a try's fence is written for: a step harness whose fence takes allow rules beside its word (`fenceListsOf`), as the try's
 * `Edit(**)` is. No `harness:` line is the default harness.
 */
const FENCED_HARNESSES: readonly string[] = HARNESSES.filter((harness) => fenceListsOf(harness)?.includes('allowedTools') === true);

/**
 * Why an agent cannot be tried, and the command that makes it one that can when a copy does (the repository's), or null when nothing here
 * refuses it: the one writer of both, so the try's refusal and the agent's page say the same. Read off the agent's file alone — its place,
 * its name and its keys as written — so it holds for a file that does not read too.
 */
export type Untried = { why: string; copy: string | null };

/**
 * The agent `untriedOf` judges: its place, its name, its file, its keys as written, its `mcp:` line as written, the result schema's file
 * beside it, and its file's text, whose `overridable:` line says whether a try may narrow its fence.
 */
export type TriedAgent = {
  from: 'repo' | 'user' | 'builtin';
  name: string;
  file: string;
  keys: { harness?: string; remote?: string } & FencedKeys;
  mcp?: string | null;
  schemaFile: string | null;
  source?: string;
};

/** Why the agent `name` cannot be tried: it names servers (`missing`) the factory its try runs in, your own, does not hold. */
const serversUntried = (name: string, missing: readonly string[]) =>
  `${unheldWords(
    DEFAULT_NAMESPACE,
    missing.map((server) => ({ step: name, server })),
  )} A try runs in your own factory, ${DEFAULT_NAMESPACE}.`;

/**
 * Why the agent `name`, whose `overridable:` line is written `line` and leaves out `fence`, cannot be tried: a try is a step of its own,
 * and the narrowing to its folder is a step's override of the agent's fence, which the line does not offer (`offerRefusal`).
 */
const offerUntried = (name: string, line: string) =>
  `${name} offers its steps \`overridable: ${line}\`, without \`fence\`, and a try is a step of its own that narrows the agent's fence to the try's folder — so nothing it reads or writes reaches outside the run — which is a step overriding the fence. Add \`fence\` to the line to try it: a step's fence only ever narrows its agent's, never widens it.`;

/**
 * Why the agent cannot be tried (`Untried`) in the store `home`, or null: an agent of the repository's or a builtin, a reserved name, a
 * harness or a mode a try cannot fence, a bridged session, an MCP server it names (`mcp`) that the default factory, which it runs in, does
 * not hold, or an
 * `overridable:` line that does not offer the fence the try narrows.
 * @param agent The agent asked about: where it is from, its file and its keys.
 * @param home The store's root folder.
 * @param held The MCP servers the default factory holds (`serversHeldBy`).
 */
export function untriedOf(agent: TriedAgent, home: string, held: readonly string[]) {
  if (agent.from !== 'user') {
    const into = yourAgentsDir(home);
    const files = [agent.file, ...(agent.schemaFile ? [path.join(path.dirname(agent.file), agent.schemaFile)] : [])];
    return {
      why: "Only an agent of yours can be tried — a try runs with no repository, in a folder of its own, and finds no agent of the repository's or Nemia's own. Copy it to yours to try it.",
      copy: `mkdir -p ${shellQuoted(into)} && cp ${files.map(shellQuoted).join(' ')} ${shellQuoted(`${into}/`)}`,
    };
  }
  const reserved = tryNameRefusal(agent.name, home);
  if (reserved) return { why: reserved, copy: null };
  const harness = agent.keys.harness;
  if (isRemoteHarness(harness)) {
    return {
      why: `${agent.name} is a remote agent (\`harness: ${harness}\`), which another party runs: a try is fenced by Claude Code's permission mode and capped at $${TRY_BUDGET}, and neither reaches it. Only an agent on Claude Code is tried here.`,
      copy: null,
    };
  }
  if (harness !== undefined && !FENCED_HARNESSES.includes(harness)) {
    return {
      why: `${agent.name} runs on \`${harness}\`, and a try is fenced by Claude Code's permission mode — \`dontAsk\` with \`Edit(**)\`, in a folder of its own — which ${harness} does not take. Only an agent on Claude Code is tried here: no \`harness:\` line, or \`claude\`.`,
      copy: null,
    };
  }
  if (agent.keys.remote === 'true') {
    return {
      why: `${agent.name} says \`remote: true\`, which bridges its sessions to claude.ai, where anyone signed in to the account can drive them, and a try is a session fenced in a folder of its own, for nobody to drive. Delete \`remote: true\` to try it.`,
      copy: null,
    };
  }
  const missing = unheldServers(namesIn(agent.mcp?.replace(/^\[|\]$/g, '')), held);
  if (missing.length > 0) return { why: serversUntried(agent.name, missing), copy: null };
  const offered = agent.source === undefined ? undefined : frontmatterKey(agent.source, 'overridable');
  if (offered !== undefined && !offered.split(',').some((word) => word.trim() === 'fence'))
    return { why: offerUntried(agent.name, offered), copy: null };
  const fence = tryFence(agent.name, agent.keys);
  return typeof fence === 'string' ? { why: fence, copy: null } : null;
}

/**
 * The command a person runs to copy the skill folder `dir` into the skills folder `into`, as `into/<name>/`. `cp -r dir into/` makes `into`
 * itself the copy when `into` is not there yet — a repository with a `.claude/` and no `skills/` would get `skills/SKILL.md` — so it makes
 * `into` first; and each path is quoted, for a home with a space in it.
 * @param dir The skill's folder.
 * @param into The skills folder it is copied into.
 */
export const skillCopyCommand = (dir: string, into: string) =>
  `mkdir -p ${shellQuoted(into)} && cp -r ${shellQuoted(dir)} ${shellQuoted(`${into}/`)}`;

/**
 * Why the agent `name` cannot be tried while it gives skills only the repository has (`theirs`, each its folder), which a try that runs
 * with no repository does not find, with the command that copies each into your library (`library`); null for none.
 * @param name The agent's name.
 * @param theirs The skills only the repository has, each its name and folder.
 * @param library Your library's skills folder, which the copies go into.
 */
export function repoSkillsRefusal(name: string, theirs: ReadonlyArray<{ name: string; dir: string }>, library: string) {
  if (!theirs.length) return null;
  const copies = theirs.map((skill) => `\`${skillCopyCommand(skill.dir, library)}\``).join(', ');
  return `${name} gives ${theirs.map((skill) => `\`${skill.name}\``).join(', ')}, which only the repository has, and a try runs with no repository. Copy ${theirs.length === 1 ? 'it' : 'them'} into your library to try it: ${copies}.`;
}
