/**
 * The agents of the three places (the repository's, yours and Nemia's builtin), read through the Agent and Skill doors (`AgentDoor`,
 * `SkillDoor`), as `nemia get agents` prints them and the api answers them: the places (`agentPlaces`), where an agent's skills are
 * found (`agentSkillsFound`), one agent by name (`findAgent`), one agent read (`agentRead`), every agent of the places (`listAgents`,
 * `agentsRead`), and one agent's card in the shape of an A2A Agent Card (`agentCardRead`). Each but the places is a program, run where the
 * store's root is given (`StoreRoot`, the api's `inRequest`) or over the doors' memory; yours are read in the store `home` it is given.
 * What a reading holds and how it is printed is `roster.ts`'s.
 */
import path from 'node:path';
import { Effect, Result } from 'effect';
import { fileReads } from '../file-reads/file-reads.store.ts';
import { AGENTS_FOLDER, WorkflowError } from '../step/step.ts';
import { agentUsers, BUILTIN_WORKFLOWS } from '../folder/folder.store.ts';
import { customInstructionsFile, readCopyRecord, sourceVersion } from '../agents/read.store.ts';
import { cardSkills } from '../skills/read.store.ts';
import type { AgentSkill } from '../skills/index.ts';
import { agentCard, type Agent, type SkillsFound } from '../agents/agents.ts';
import { AgentDoor } from '../agents/agent-door.store.ts';
import { SkillDoor } from '../skills/skill-door.store.ts';
import { fromThrow } from '../door/door.store.ts';
import type { Refusal } from '../refusal/refusal.ts';
import { AgentName } from '../agents/agents.model.ts';
import type { AgentSidecar } from '../agents/beside/beside.ts';
import {
  besideRead,
  emptyReading,
  unreadReading,
  type AgentCopiedFrom,
  type AgentRevisions,
  type AgentPlace,
  type AgentReading,
  type AgentsRead,
  type CardRead,
} from './roster.ts';

/**
 * Where agents are read: the repository `repo`, none where there is none (an install with no factory named), and the store `home` that
 * holds yours. A reading's `version` is the agent's revision in `namespace`, none for the library's, as `revisions` number it: the
 * definition index's table, read once by the caller (a store reads no index).
 */
export type Readings = { repo: string | undefined; home: string; namespace?: string | undefined; revisions: AgentRevisions };

/** An agent read through the Agent door, or the door's refusal of it in its own words: a file that does not read, a name that is none. */
type Read = Agent | Refusal;

/** The agent `name` of the folder `dir`, as the Agent door reads it, its refusal kept as the value. */
const doorRead = (name: string, dir: string) =>
  Effect.flatMap(AgentDoor, (door) =>
    Effect.map(Effect.result(door.agents.read(AgentName.read(name), { dir })), (read) =>
      Result.isSuccess(read) ? read.success : read.failure,
    ),
  );

/** The names the folder `dir` holds, as the Agent door lists them. */
const namesIn = (dir: string) => Effect.flatMap(AgentDoor, (door) => door.agents.list(dir));

/** The version of the agent `name` of `dir`, its skills counted where `skills` found them; null where the folder has no such agent. */
const versionOf = (name: string, dir: string, skills: SkillsFound) =>
  Effect.flatMap(AgentDoor, (door) =>
    Effect.map(door.agents.there(AgentName.read(name), { dir, skills }), (there) => (there.kind === 'held' ? there.version : null)),
  );

/**
 * Where the skills of the agents in `dir` (`<workflows>/agents`) are found, as a start finds them for a workflow beside it, through the
 * Skill door: that root first, then the repository's skills, then the store's. What a card (`cardSkills`) and an agent's version are read
 * with outside a start, so the card names the skills a run would be given and its version moves with them. With no repository, the root
 * and then the store's.
 */
export const agentSkillsFound = Effect.fn('agentSkillsFound')(function* (dir: string, repo: string | undefined, home: string) {
  const door = yield* SkillDoor;
  const places = repo === undefined ? { home } : { repo: path.resolve(repo), home };
  return yield* door.skills.found({ dir: path.join(path.dirname(path.resolve(dir)), '_'), places });
});

/**
 * Where an agent may be, in order: the repository's `workflows/agents`, then the store `home`'s, yours, then Nemia's builtin workflows'.
 * The board's places (`sourcesOf`, apps/api); yours alone where there is no repository.
 * @param repo The repository's folder, or undefined where there is none.
 * @param home The store's folder.
 */
const agentPlaces = (repo: string | undefined, home: string) =>
  [
    ...(repo === undefined ? [] : [{ from: 'repo' as const, dir: path.join(path.resolve(repo), 'workflows', AGENTS_FOLDER) }]),
    { from: 'user', dir: path.join(home, 'workflows', AGENTS_FOLDER) },
    { from: 'builtin', dir: path.join(BUILTIN_WORKFLOWS, AGENTS_FOLDER) },
  ] satisfies Array<{ from: AgentPlace; dir: string }>;

/**
 * Every agent of the three places, in the order the places come, each read now through the Agent door. An agent that does not read carries
 * the door's refusal.
 */
export const listAgents = Effect.fn('listAgents')(function* (repo: string | undefined, home: string) {
  const out: Array<{ from: AgentPlace; dir: string; name: string; agent: Read }> = [];
  for (const { from, dir } of agentPlaces(repo, home))
    for (const name of [...(yield* namesIn(dir))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)))
      out.push({ from, dir, name, agent: yield* doorRead(name, dir) });
  return out;
});

/**
 * One agent by name, from `from` when it is given and otherwise the first place that has it, yours in the store `home`. Refused, naming the
 * fix, when no place has it, when both do and nothing says which, or when the file is there and does not read — that last in the door's
 * own words.
 */
const findAgent = Effect.fn('findAgent')(function* (name: string, repo: string | undefined, home: string, from?: AgentPlace) {
  const all = agentPlaces(repo, home);
  const found: Array<{ from: AgentPlace; dir: string; agent: Read }> = [];
  const held: string[] = [];
  for (const place of all) {
    const names = yield* namesIn(place.dir);
    if (fileReads.existsSync(place.dir)) held.push(`${place.dir} (${[...names].sort().join(', ') || 'no agents'})`);
    if ((from === undefined || place.from === from) && names.includes(name))
      found.push({ ...place, agent: yield* doorRead(name, place.dir) });
  }
  const [one] = found;
  if (one === undefined)
    return yield* Effect.fail(
      new WorkflowError([
        {
          reason: 'FieldValueNotFound',
          message: `no agent named ${name}${from ? ` in ${from}` : ''}. Looked in ${
            held.length ? held.join(' and ') : all.map((p) => p.dir).join(' and ')
          }. nemia get agents lists them.`,
        },
      ]),
    );
  if (found.length > 1 && from === undefined) found.splice(0, found.length, ...found.filter((p) => p.from !== 'builtin'));
  if (found.length > 1)
    return yield* Effect.fail(
      new WorkflowError([
        {
          reason: 'FieldValueDuplicate',
          message: `${name} is an agent in both places — ${found.map((p) => p.dir).join(' and ')}. Say which: ${found.map((p) => `--from ${p.from}`).join(' or ')}.`,
        },
      ]),
    );
  if (one.agent instanceof Error) return yield* Effect.fail(one.agent);
  return { from: one.from, dir: one.dir, agent: one.agent };
});

const linked = (at: string) => Boolean(fileReads.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink());

/**
 * The file of the person's custom instructions for `name` in the store `home`, or null when they wrote none.
 * @param home The store's folder.
 * @param name The agent's name.
 */
export function customOf(home: string, name: string) {
  const file = customInstructionsFile(home, name);
  return fileReads.lstatSync(file, { throwIfNoEntry: false }) ? file : null;
}

/** Where the agent `name` of yours in the store `home` was copied from, and how that file stands now; null for one never copied. */
function copiedOf(home: string, name: string) {
  const record = readCopyRecord(home, name);
  if (record === null) return null;
  const now = sourceVersion(record.source, home);
  return {
    source: record.source,
    version: record.version,
    now: now === null ? 'gone' : now === record.version ? 'same' : 'changed',
  } satisfies AgentCopiedFrom | null;
}

/**
 * One agent of `dir`, read through the Agent door, its skills found as a start on `repo` finds them, or null when `dir` has no agent of
 * that name. A file that is a link is answered with the door's refusal only: read here it would be whatever it points at, outside the
 * folder. A file that does not read is answered with its lines as written (`unreadReading`), so what is wrong can be put right in a form.
 * An agent the door holds with no file to read (its memory) is answered from what the door read, its `source` empty.
 */
export const agentRead = Effect.fn('agentRead')(function* (
  from: AgentPlace,
  dir: string,
  name: string,
  { repo, home, namespace, revisions }: Readings,
) {
  const found = yield* agentSkillsFound(dir, repo, home);
  if ((yield* versionOf(name, dir, found)) === null) return null;
  const version = String(revisions.of('Agent', namespace, name));
  const file = path.join(dir, `${name}.md`);
  const usedBy = agentUsers(path.dirname(dir), name).map((user) => {
    const [workflow, step] = user.split('/') as [string, string];
    return { from, workflow, step };
  });
  const agent = yield* doorRead(name, dir);
  const empty: AgentReading = {
    ...emptyReading(from, dir, file, name, version, usedBy),
    custom: customOf(home, name),
    copied: from === 'user' ? copiedOf(home, name) : null,
  };
  if (linked(file)) return { ...empty, error: agent instanceof Error ? agent.message : `${AGENTS_FOLDER}/${name}.md is a link.` };
  let source: string | undefined;
  try {
    source = fileReads.readFileSync(file, 'utf8');
  } catch (err) {
    if (agent instanceof Error) return { ...empty, error: (err as Error).message };
  }
  const sidecarOf = (named: string | undefined) => {
    if (named === undefined || path.isAbsolute(named) || /[\\/]/.test(named) || linked(path.join(dir, named))) return null;
    try {
      return { file: named, text: fileReads.readFileSync(path.join(dir, named), 'utf8') };
    } catch {
      return null;
    }
  };
  if (agent instanceof Error) return unreadReading(empty, source ?? '', agent, sidecarOf);
  return agentReadingOf(empty, agent, source ?? '', sidecarOf, found);
});

/**
 * An agent's reading, its fields worked out from the agent as parsed.
 * @param empty The reading with only what the place says (`emptyReading`).
 * @param agent The agent as parsed.
 * @param source The agent's file as it reads.
 * @param sidecarOf The file a key names beside the agent, with what it holds, or null.
 * @param found The skills a card is made from.
 */
function agentReadingOf(
  empty: AgentReading,
  agent: Agent,
  source: string,
  sidecarOf: (named: string | undefined) => AgentSidecar | null,
  found: SkillsFound,
) {
  let card: AgentSkill[] | null = null;
  let cardError: string | null = null;
  try {
    card = cardSkills(agent, found);
  } catch (err) {
    cardError = (err as Error).message;
  }
  return {
    ...empty,
    role: agent.role ?? null,
    description: agent.description ?? null,
    keys: agent.keys,
    body: agent.body,
    beside: besideRead(agent.keys, sidecarOf),
    card,
    cardError,
    skills: agent.skills?.join(', ') ?? null,
    harnessPrompt: agent.harnessPrompt ?? null,
    mcp: agent.mcp?.join(', ') ?? null,
    overridable: agent.overridable?.join(', ') ?? null,
    source,
  } satisfies AgentReading;
}

/**
 * The reading of an agent of yours as a write would leave it, worked out from what a dry write answered, with nothing read from the file
 * the write would make.
 * @param dir The folder of agents the agent would be written in.
 * @param name The agent's name.
 * @param written What the write would leave: the agent as parsed, whose `read` finds the files sent beside it before the folder's, its
 *   file's text, the version it was sent at.
 * @param readings Where it is read from: the repository, the store's root.
 */
export const agentPreviewed = Effect.fn('agentPreviewed')(function* (
  dir: string,
  name: string,
  written: { agent: Agent; text: string; version: string },
  { repo, home }: { repo: string | undefined; home: string },
) {
  const found = yield* agentSkillsFound(dir, repo, home);
  const usedBy = agentUsers(path.dirname(dir), name).map((user) => {
    const [workflow, step] = user.split('/') as [string, string];
    return { from: 'user' as const, workflow, step };
  });
  const empty: AgentReading = {
    ...emptyReading('user', dir, path.join(dir, `${name}.md`), name, written.version, usedBy),
    custom: customOf(home, name),
    copied: copiedOf(home, name),
  };
  const sidecarOf = (named: string | undefined) => {
    if (named === undefined || path.isAbsolute(named) || /[\\/]/.test(named) || linked(path.join(dir, named))) return null;
    const text = written.agent.read(named);
    return text === undefined ? null : { file: named, text };
  };
  return agentReadingOf(empty, written.agent, written.text, sidecarOf, found);
});

/**
 * Every agent of the three places, the repository's, yours, then the builtin's, each by name and read now through the Agent door; and the
 * places' folders.
 */
export const agentsRead = Effect.fn('agentsRead')(function* ({ repo, home, namespace, revisions }: Readings) {
  const places = agentPlaces(repo, home);
  const agents: AgentReading[] = [];
  for (const { from, dir } of places)
    for (const name of yield* namesIn(dir)) {
      const read = yield* agentRead(from, dir, name, { repo, home, namespace, revisions });
      if (read !== null) agents.push(read);
    }
  return { agents, places } satisfies AgentsRead;
});

/**
 * The agent `name`'s card, from `from` when it is given and otherwise the first place that has it: refused as `findAgent` refuses, and as
 * the package refuses a card it cannot make (`cardSkills`).
 */
export const agentCardRead = Effect.fn('agentCardRead')(function* (
  name: string,
  { repo, home, from, namespace, revisions }: Readings & { from?: AgentPlace },
) {
  const found = yield* findAgent(name, repo, home, from);
  const skills = yield* agentSkillsFound(found.dir, repo, home);
  const version = String(revisions.of('Agent', namespace, name));
  const card = yield* fromThrow(() => cardSkills(found.agent, skills));
  return { from: found.from, card: agentCard(found.agent, version, card) } satisfies CardRead;
});
