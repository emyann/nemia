/**
 * What the Agent objects (`handlers.ts`) are made from: an agent as listed, with what it is given and why it is untried, and one of yours
 * written through the package's `writeAgent` (`saved`).
 *
 * A step is a node of a workflow, and an agent is one thing a node may have attached (`agent:`): what the node's work is told first and
 * runs with. So an agent lists the nodes that name it, and an edit of one changes each of them — in what a later `nemia start` freezes, and
 * nothing else: a run froze its folder and the agents its steps name when it started.
 *
 * The repository's agents are read-only here, as its workflows are: the api writes nothing into a checkout.
 */
import { Effect, Schema } from 'effect';
import {
  AGENTS_WRITE,
  agentSkillsFound,
  type AgentBeside,
  type AgentFill,
  type AgentReading,
  serversHeldBy,
  StoreRoot,
  untriedOf,
  type Untried,
} from 'agent-orchestrator';
import { DEFAULT_NAMESPACE } from 'objects';
import { agentNameRefusal, type AgentDraft } from 'agent-orchestrator/workflow';
import type { Served } from '../layer.ts';
import { givenSkills, type GivenSkill } from '../skills/skills.ts';

/**
 * One agent as the board lists it: the package's reading of it (`AgentReading`, as `nemia get agents` reads it) but the file of a person's
 * custom instructions, which the board does not show, and two facts of the board's own:
 *
 * - `given`: each skill its `skills:` gives, in its order — where a start finds it, your library, the repository, or none; its card entry
 *   or why it has none; and what it costs a turn (skills.ts). Empty for none, and for a file that does not read.
 * - `untried`: why it cannot be tried from the board, and the command that copies it to yours when that is the fix, in the store the api
 *   reads (`untriedOf`, which the try's route refuses on); null when nothing does. The page draws it in place of the Try it button.
 */
export type AgentListing = Omit<AgentReading, 'custom'> & { given: GivenSkill[]; untried: Untried | null };

/**
 * An agent as the Agents page lists it: its listing, the steps it fills in the factory the request names (`fills`), and the names of
 * the factories it fills a step in, sorted (`factories`): the default factory is none of them. Both are the package's (`inFactory`).
 */
export type LibraryAgent = AgentListing & { fills: AgentFill[]; factories: string[] };

/**
 * The package's reading of an agent as the board lists it: its custom instructions' file left out, what it is given — its skills found
 * through the Skill door as a start on `repo` finds them — and why it is untried. An agent of a factory's tree `tree` finds the tree's
 * skills first, as a start in that factory does, and gives each as the factory's.
 */
export const listingOf = Effect.fnUntraced(function* (
  { custom: _custom, ...read }: AgentReading,
  repo: string | undefined,
  home: string,
  tree?: string,
) {
  const given =
    read.error === null && read.skills
      ? givenSkills(read.skills.split(', '), yield* agentSkillsFound(read.dir, repo, home), repo, home, tree)
      : [];
  const held = yield* Effect.orElseSucceed(Effect.provideService(serversHeldBy(DEFAULT_NAMESPACE), StoreRoot, home), () => []);
  const untried = untriedOf({ ...read, schemaFile: read.beside.output?.file ?? null }, home, held);
  return { ...read, given, untried } satisfies AgentListing;
});

const AgentName = Schema.String.check(Schema.makeFilter((name: string) => agentNameRefusal(name) === undefined));

/** A file beside the agent, as a write sends it. */
const Beside = Schema.optionalKey(Schema.NullOr(Schema.Struct({ file: Schema.String, text: Schema.String })));

/** The keys of a draft after its name, in the order they are refused: a key's value is the package's to judge, in its words. */
const DRAFT_FIELDS = {
  card: Schema.optionalKey(Schema.Never),
  cardText: Schema.optionalKey(Schema.Never),
  skillsText: Schema.optionalKey(Schema.Never),
  role: Schema.optionalKey(Schema.NullOr(Schema.String)),
  description: Schema.optionalKey(Schema.NullOr(Schema.String)),
  skills: Schema.optionalKey(Schema.NullOr(Schema.String)),
  systemPrompt: Schema.optionalKey(Schema.Never),
  harnessPrompt: Schema.optionalKey(Schema.NullOr(Schema.String)),
  mcp: Schema.optionalKey(Schema.NullOr(Schema.String)),
  overridable: Schema.optionalKey(Schema.NullOr(Schema.String)),
  keys: Schema.optionalKey(Schema.Record(Schema.String, Schema.NullOr(Schema.String))),
  body: Schema.optionalKey(Schema.String),
  beside: Schema.optionalKey(Schema.Struct({ output: Beside, view: Beside, gateView: Beside })),
};
const POST_BODY = Schema.Struct({ name: AgentName, ...DRAFT_FIELDS });
/** A draft's fields as a write sends them: the agent's lines, its keys, its instructions and the files beside it. */
export type AgentDraftBody = Omit<typeof POST_BODY.Type, 'name'>;

/**
 * A draft off a decoded body, each line trimmed, and one with nothing in it unset; `overridable` left out where the body leaves it out, so
 * the agent's file keeps its line.
 * @param body The decoded body of the write.
 * @param name The agent's name, from the route.
 */
export function agentDraftOf(body: AgentDraftBody, name: string) {
  const line = (value: string | null | undefined) => (value?.trim() ? value.trim() : null);
  return {
    draft: {
      name,
      role: line(body.role),
      description: line(body.description),
      skills: line(body.skills),
      harnessPrompt: line(body.harnessPrompt),
      mcp: line(body.mcp),
      ...(body.overridable !== undefined && { overridable: line(body.overridable) }),
      keys: Object.fromEntries(Object.entries(body.keys ?? {}).map(([key, value]) => [key, line(value)])),
      body: body.body ?? '',
    },
    beside: body.beside ?? {},
  };
}

/**
 * An agent of yours written through the general `nemia apply` (`AGENTS_WRITE`): its draft and the files beside it, at the `version` it was
 * read at, none for a new one, and the `name` it is renamed from. Throws what the package refuses, which the one map answers by its kind,
 * and any other error. With `dryRun` every check is made and nothing is written, and the answer is what the write would leave.
 * @param s The request's services, its caller and the place it is answered in.
 */
export async function saved(
  s: Served,
  { draft, beside, version, name, dryRun }: { draft: AgentDraft; beside: AgentBeside; version?: string; name?: string; dryRun?: boolean },
) {
  const input = {
    from: 'user',
    repo: s.repo,
    draft,
    beside,
    ...(version !== undefined && { version }),
    ...(name !== undefined && { name }),
    ...(dryRun === true && { dryRun }),
  };
  return s.inRequest(AGENTS_WRITE.handler(input));
}
