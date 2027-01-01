/**
 * One reading of an agent, as `nemia get agents` prints it and the api answers it (`AgentReading`): the one with nothing in it, which each
 * reading starts from (`emptyReading`), the one of a file that does not read as an agent, its lines as written so a form can show what to
 * fix (`unreadReading`), and the agents the Agents page lists with the steps each fills (`inFactory`). The client prints what `nemia get
 * agents` reads. Pure: the reading off disk is `roster.store.ts`, and the steps
 * filled `fills.store.ts`.
 */
import path from 'node:path';
import { AGENTS_FOLDER, splitFrontmatter } from '../step/step.ts';
import { codexSandboxNamed, FORMER_KEYS, frontmatterKey, harnessPromptNamed } from '../former/former.ts';
import type { AgentSkill } from '../skills/index.ts';
import { AGENT_KEYS, AGENT_OWN_KEYS, isCardFile, type AgentCardShape, type RoleKey } from '../agents/agents.ts';
import type { AgentSidecar, BesideKey } from '../agents/beside/beside.ts';
import type { Factory } from '../factory/factory.ts';

/** The places an agent is read from: the repository's `workflows/agents`, then your store's, then Nemia's builtin workflows'. */
export type AgentPlace = 'repo' | 'user' | 'builtin';

/** A node that names an agent: the step `step` of the workflow `workflow`, read from `from` — the agent's own place. */
export type AgentUser = { from: AgentPlace; workflow: string; step: string };

/** Where a step an agent fills is read from: either place an agent is, or the tree of a factory made from a template (`factory`). */
export type FillPlace = AgentPlace | 'factory';

/** A step an agent fills: the step `step` of the workflow `workflow`, read from `from`, and whether a factory hired it there. */
export type AgentFill = { from: FillPlace; workflow: string; step: string; hired: boolean };

/** A step filled, and the agent file that fills it, as `path.resolve` spells it. */
export type FilledStep = AgentFill & { file: string };

/**
 * The agents the Agents page lists, the one writer of their `fills` and `factories`: each of `listings` with the steps of `filled` its file
 * fills, and the factories `byFile` names for its file. In a factory, only the agents that fill a step in it; in the default factory, all.
 * @param listings The agents listed, each by its file.
 * @param filled The steps filled, each with the agent file that fills it.
 * @param byFile The factories that name each agent file, by its file.
 * @param factory The factory the page is of, or undefined for the default factory.
 */
export function inFactory<L extends { file: string }>(
  listings: readonly L[],
  filled: readonly FilledStep[],
  byFile: ReadonlyMap<string, readonly string[]>,
  factory?: Factory,
) {
  const tagged = listings.map((listing) => {
    const file = path.resolve(listing.file);
    return {
      ...listing,
      fills: filled.filter((fill) => fill.file === file).map(({ from, workflow, step, hired }) => ({ from, workflow, step, hired })),
      factories: [...(byFile.get(file) ?? [])],
    };
  });
  return factory ? tagged.filter((agent) => agent.fills.length > 0) : tagged;
}

/**
 * One agent as it is read: its file's keys as written, its instructions, the files its keys name beside it as each holds, the
 * skills its `skills:` gives its sessions and its `harnessPrompt:`, each as written, what its card says it can do, the file's text, its
 * version (its revision, the `resourceVersion` a write carries), the nodes that name it, and the file of a person's custom instructions
 * for it. `error` is the parser's refusal of a file that does not read, whose keys are then its lines as written, so a form can show
 * what to fix.
 */
export type AgentReading = {
  name: string;
  from: AgentPlace;
  dir: string;
  file: string;
  /** The job it holds (`role:`), as its file writes it: `Product engineer`. Null when it says none. */
  role: string | null;
  description: string | null;
  keys: Partial<Record<RoleKey, string>>;
  body: string;
  /** The files beside it, each under the key that names it: null where the key names none, or one that is not there. */
  beside: Readonly<Record<BesideKey, AgentSidecar | null>>;
  /**
   * What its card says it can do, generated (`cardSkills`): an A2A skill for each skill its `skills:` gives, read off the skill's SKILL.md,
   * or one made from its description when it gives none. Nobody writes it. Null when there is none — a file that does not read (`error`
   * says why), or a card the package refuses (`cardError`).
   */
  card: AgentSkill[] | null;
  /**
   * Why the agent has no card when it reads — no description, a skill no place has, a SKILL.md with no description — in the package's
   * words.
   */
  cardError: string | null;
  /** The skills its steps are given, as its `skills:` line writes them: `review-a-change, write-a-note`. */
  skills: string | null;
  /**
   * What becomes of the harness's own prompt: `keep`, `no-coding` or `replace`, a former `systemPrompt:` line in the word it is now; null
   * for none, which is `keep`.
   */
  harnessPrompt: string | null;
  /** The MCP servers its sessions load, as its `mcp:` line writes them: `playwright, docs`. Null for an agent that names none. */
  mcp: string | null;
  /** What a step may override of it, as its `overridable:` line writes them: `output, fence`. Null for an agent with no line. */
  overridable: string | null;
  source: string;
  version: string;
  usedBy: AgentUser[];
  error: string | null;
  /** The file of a person's custom instructions for it, in the store read (`customInstructionsFile`); null when they wrote none. */
  custom: string | null;
  /**
   * Where an agent of yours was copied from (`nemia copy agents/<name> --file <file>`): the file, the version it was at then,
   * and whether it is that version
   * now, has changed since or is gone. Null for an agent never copied, and for every agent of a repository.
   */
  copied: AgentCopiedFrom | null;
};

/** The revision each agent stands at, as the definition index numbers it: `of` an agent in a namespace, none for the library's. */
export type AgentRevisions = { of: (kind: 'Agent', namespace: string | undefined, name: string) => number };

/** Where an agent of yours was copied from, the version it was at then, and how that file stands now. */
export type AgentCopiedFrom = { source: string; version: string; now: 'same' | 'changed' | 'gone' };

/** Every agent of both places, in the order the places come, and the places' folders, which `nemia get agents` names when there is none. */
export type AgentsRead = { agents: AgentReading[]; places: Array<{ from: AgentPlace; dir: string }> };

/** One agent's card, in the shape of an A2A Agent Card, and the place it was found in. */
export type CardRead = { from: AgentPlace; card: AgentCardShape };

/**
 * The keys a step has too. The agent's own (`AGENT_OWN_KEYS`: its role, description, skills and harness prompt) are no step's, so a form
 * shows them apart (`RoleKey`).
 */
const ROLE_KEYS = AGENT_KEYS.filter((key): key is RoleKey => !(AGENT_OWN_KEYS as readonly string[]).includes(key));

/**
 * A `skills:` line as written, for a file that does not read — none where it names a card file, a former line the package refuses: a
 * form's save then writes the agent without it, which is the fix its refusal names.
 */
function skillsLineOf(source: string) {
  const line = frontmatterKey(source, 'skills');
  return line === undefined || isCardFile(line) ? null : line;
}

/** A file's harness prompt as written, or its former `systemPrompt:` line in the word it is now; null for neither. */
function harnessPromptOf(source: string) {
  const former = frontmatterKey(source, 'systemPrompt');
  return frontmatterKey(source, 'harnessPrompt') ?? (former === undefined ? null : harnessPromptNamed(former));
}

/**
 * The reading of the agent `name` at `file`, with nothing read into it: its place, its version and the nodes that name it.
 * @param from The place the agent is read from.
 * @param dir The folder of that place.
 * @param file The agent's file.
 * @param name The agent's name.
 * @param version The agent's revision.
 * @param usedBy The nodes that name the agent.
 */
export const emptyReading = (from: AgentPlace, dir: string, file: string, name: string, version: string, usedBy: AgentUser[]) => ({
  name,
  from,
  dir,
  file,
  role: null,
  description: null,
  keys: {},
  body: '',
  beside: { output: null, view: null, gateView: null },
  card: null,
  cardError: null,
  skills: null,
  harnessPrompt: null,
  mcp: null,
  overridable: null,
  source: '',
  version,
  usedBy,
  error: null,
  custom: null,
  copied: null,
});

/**
 * The role keys `source` writes, a former key read as the key it became, and a sandbox under the former key `permissionMode:` read as its
 * `sandbox` (`codexSandboxNamed`) unless `sandbox:` is written beside it.
 */
function keysWritten(file: string, source: string) {
  const formerOf = (key: RoleKey) => Object.keys(FORMER_KEYS).filter((former) => FORMER_KEYS[former] === key);
  const keys = Object.fromEntries(
    ROLE_KEYS.flatMap((key) => {
      const value = [key, ...formerOf(key)].map((named) => frontmatterKey(source, named)).find((v) => v !== undefined);
      return value === undefined ? [] : [[key, value]];
    }),
  ) as Partial<Record<RoleKey, string>>;
  return keys.sandbox === undefined ? codexSandboxNamed(file, keys, keys.harness) : keys;
}

/**
 * The file each key of an agent names beside it, read.
 * @param keys The agent's keys, as parsed or as written.
 * @param sidecarOf Reads the file a key names beside the agent, by its name, undefined where it names none.
 */
export const besideRead = (keys: AgentReading['keys'], sidecarOf: (named: string | undefined) => AgentSidecar | null) => ({
  output: sidecarOf(keys.output),
  view: sidecarOf(keys.view),
  gateView: sidecarOf(keys.gateView),
});

/**
 * The reading of a file that does not read as an agent (`agent`, the package's refusal, or nothing where the load found none): `base` with
 * the lines `source` writes (`keysWritten`), its harness prompt in the word it is now (`harnessPromptNamed`), its instructions as written,
 * and the files its keys name beside it (`sidecarOf`) — so a form shows what to fix, and the refusal says why.
 * @param base The reading of the file with nothing read into it.
 * @param source The file's text.
 * @param agent The package's refusal of the file, or undefined where the load found none.
 * @param sidecarOf Reads the file a key names beside the agent, by its name, undefined where it names none.
 */
export function unreadReading(
  base: AgentReading,
  source: string,
  agent: Error | undefined,
  sidecarOf: (named: string | undefined) => AgentSidecar | null,
) {
  const keys = keysWritten(base.file, source);
  let body = '';
  try {
    body = splitFrontmatter(base.file, source).body;
  } catch {
    body = source;
  }
  return {
    ...base,
    role: frontmatterKey(source, 'role') ?? null,
    description: frontmatterKey(source, 'description') ?? null,
    keys,
    body,
    beside: besideRead(keys, sidecarOf),
    skills: skillsLineOf(source),
    harnessPrompt: harnessPromptOf(source),
    mcp: frontmatterKey(source, 'mcp') ?? null,
    overridable: frontmatterKey(source, 'overridable') ?? null,
    source,
    error: agent ? agent.message : `${AGENTS_FOLDER}/${base.name}.md does not read.`,
  };
}

/**
 * The skills the `skills:` line of the file `text` lists, as written, in its order; none where it has no such line.
 * @param text The text of an agent's or a step's file.
 */
export const skillNamesOf = (text: string) =>
  (frontmatterKey(text, 'skills') ?? '')
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
