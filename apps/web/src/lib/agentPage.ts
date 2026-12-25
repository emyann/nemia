/**
 * The words and groupings of a factory agent's page (`FactoryAgentPage`): the spec plate, the permissions, the history off the stats'
 * change marks, the skills and servers it gives by where each comes from, and the page's small counts. Pure.
 */
import type { HarnessModels } from 'objects';
import type { AgentListing } from './api/agents.ts';
import type { KeyForm } from './api/builder.ts';
import type { RunView } from './api/judged.ts';
import type { SkillPlace } from './api/skills.ts';
import type { SkillSource } from './api/library.ts';
import { agentOf } from './api/judged.ts';
import { skillList } from './agents.ts';
import { levelOf, type Level, type ScaleWord } from './rank.ts';
import { dateParts } from './runWords.ts';

/** One change the stats marked: the UTC day it was marked on (`YYYY-MM-DD`), what changed and its name. */
export type Mark = { day: string; kind: 'step' | 'agent' | 'skill'; name: string };

/** One row of the spec plate: its label, its value, a note of one short line under the value, and for the effort and the mode its level. */
export type PlateRow = {
  label: string;
  value: string;
  note: string | null;
  level: Level | null;
};

/**
 * The value of the key of `keys` that `key` names, as the file writes it; undefined where none is set or no key is named.
 * @param keys The agent's role keys.
 * @param key The key's name, as the api serves it, or a pattern its name matches; null or undefined where none is named.
 */
const valueOf = (keys: AgentListing['keys'], key: RegExp | string | null | undefined) =>
  Object.entries(keys).find(([name]) => (typeof key === 'string' ? name === key : key?.test(name) === true))?.[1];

/** What the plate says where a key is unset. */
const UNSET = 'Not set';

/** The harness a session runs on: its own, else the one the store runs by default. */
const harnessOf = (keyForm: KeyForm | undefined, harness: string | null | undefined) => harness ?? keyForm?.defaultHarness ?? UNSET;

/**
 * The scale of a session's effort, least first: the levels its model takes, as its harness lists them for it (by its id or a name of
 * it), else those the effort key's words allow the harness; empty while neither is read.
 * @param keyForm The step form's keys; undefined while they load.
 * @param models The models each harness lists; undefined while they load.
 * @param harness The harness it runs on; null or undefined for the default one.
 * @param model Its model, as its file or its record writes it; null or undefined where none is named.
 */
export const effortScaleOf = (
  keyForm: KeyForm | undefined,
  models: HarnessModels | undefined,
  harness: string | null | undefined,
  model: string | null | undefined,
) => {
  const on = harnessOf(keyForm, harness);
  const listed = models?.harnesses.find((h) => h.harness === on)?.models.find((m) => m.id === model || m.aliases.some((a) => a === model));
  const field = keyForm?.keys.find((k) => k.key === 'effort');
  const words = listed?.efforts ?? field?.byHarness?.[on] ?? field?.choices ?? [];
  return words.map((word, i) => ({ word, rank: i + 1 })) satisfies ScaleWord[];
};

/**
 * The scale of what a session's harness fences it to (its permission mode, or its sandbox), by the ranks the api serves; empty where it
 * serves none, or while it is read.
 * @param keyForm The step form's keys; undefined while they load.
 * @param harness The harness it runs on; null or undefined for the default one.
 */
export const fenceScaleOf = (keyForm: KeyForm | undefined, harness: string | null | undefined) => {
  const on = harnessOf(keyForm, harness);
  const scale: readonly ScaleWord[] = keyForm?.harnesses.find((h) => h.harness === on)?.fence ?? [];
  return scale;
};

/**
 * A model's name as the plate says it: the harness's name for it with the version its id ends on (`Opus 5.5` for an id ending
 * `-opus-5-5`), where the name is one word and says no version; the name alone where it says more; the id where the harness lists none.
 * @param id The model's id, as the agent's file writes it.
 * @param name The harness's name for it, where it lists it.
 */
export function modelWords(id: string, name: string | undefined) {
  if (name === undefined) return id;
  const version = /-(\d+)-(\d+)(?:-\d{8})?$/.exec(id);
  return version && /^[A-Za-z]+$/.test(name) ? `${name} ${version[1]}.${version[2]}` : name;
}

/**
 * The plate's Mode row: the mode's word, the meaning the api serves of it, and its level among the ranks of the harness's fence (two
 * names of one mode share a rank); no level where it is unset, or where the api serves no fence for the harness.
 * @param keys The agent's role keys, as its file writes them.
 * @param served What the api serves of the agent's harness: the key its fence is set by and the fence's words, most guarded first;
 *   undefined where it serves nothing of it.
 */
function modeRow(keys: AgentListing['keys'], served: KeyForm['harnesses'][number] | undefined) {
  const mode = valueOf(keys, served?.key);
  const fence = served?.fence ?? [];
  const word = fence.find((w) => w.word === mode);
  return {
    label: 'Mode',
    value: mode ?? UNSET,
    note: word?.meaning ?? null,
    level: mode === undefined ? null : levelOf(fence, mode),
  } satisfies PlateRow;
}

/**
 * The spec plate's rows: Harness, Model, Effort, Mode and Context, each value with a short line under it where the board has one.
 * The harness's note is the line the api serves of it; the model is its name with its version where the harness lists it
 * (`modelWords`), with the exact id as its note; the effort is its word with its level among those the model takes; the mode is the
 * value of the key the api says the harness's fence is set by, with the meaning the api serves of it and its level (`modeRow`).
 * @param keys The agent's role keys, as its file writes them.
 * @param keyForm The step form's keys, which say what each key means; undefined while they load.
 * @param models The models each harness lists; undefined while they load.
 */
export function plateOf(keys: AgentListing['keys'], keyForm: KeyForm | undefined, models: HarnessModels | undefined) {
  const harness = harnessOf(keyForm, keys.harness);
  const listed = models?.harnesses.find((h) => h.harness === harness)?.models.find((m) => m.id === keys.model);
  const served = keyForm?.harnesses.find((h) => h.harness === harness);
  return [
    { label: 'Harness', value: harness, note: served?.note ?? null, level: null },
    {
      label: 'Model',
      value: keys.model === undefined ? UNSET : modelWords(keys.model, listed?.name),
      note: listed?.id ?? keys.model ?? null,
      level: null,
    },
    {
      label: 'Effort',
      value: keys.effort ?? UNSET,
      note: 'How hard it thinks per turn',
      level: keys.effort === undefined ? null : levelOf(effortScaleOf(keyForm, models, harness, keys.model), keys.effort),
    },
    modeRow(keys, served),
    { label: 'Context', value: keys.context ?? UNSET, note: 'Its context window, in tokens', level: null },
  ] satisfies PlateRow[];
}

/** Each permission count: its label, the key of the agent's file it counts, and what the count says on hover. */
const PERMISSIONS = [
  { label: 'Tools', key: /^tools$/, said: 'The tools it is given. None named means every tool.' },
  { label: 'Allowed', key: /^allowed/, said: 'The calls it may make without asking.' },
  { label: 'Denied', key: /^disallowed/, said: 'The calls it may never make.' },
] as const;

/**
 * The three permission counts: the tools it names, those it may use with no ask and those it may not, each with what it counts, said
 * on hover.
 * @param keys The agent's role keys, as its file writes them.
 */
export const permissionsOf = (keys: AgentListing['keys']) =>
  PERMISSIONS.map(({ label, key, said }) => ({
    label,
    count: skillList(valueOf(keys, key) ?? '').length,
    said,
  }));

/**
 * A mark's day as the page says it: day and month, in UTC, the zone the marks are named in (`27 Nov`).
 * @param day The mark's day, `YYYY-MM-DD`.
 */
const dayWords = (day: string) => {
  const { day: d, month } = dateParts(new Date(`${day}T12:00:00Z`), 'UTC');
  return `${d} ${month}`;
};

/** The sentence a change reads as. */
const SAID: Readonly<Record<Mark['kind'], (name: string) => string>> = {
  step: (name) => `The ${name} step was edited`,
  skill: (name) => `Skill ${name} was edited`,
  agent: () => 'Its file was edited',
};

/**
 * The history: one sentence a day for each kind and name the marks say changed, the newest day first.
 * @param marks The stats' change marks of the agent.
 */
export function historyOf(marks: readonly Mark[]) {
  const seen = new Set<string>();
  return [...marks]
    .sort((a, b) => b.day.localeCompare(a.day))
    .flatMap((mark) => {
      const key = `${mark.day}/${mark.kind}/${mark.name}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ key, day: dayWords(mark.day), sentence: SAID[mark.kind](mark.name) }];
    });
}

/**
 * The day its file last changed, as the page says it; null where no mark says it.
 * @param marks The stats' change marks of the agent.
 */
export const editedDayOf = (marks: readonly Mark[]) => {
  const newest = marks.filter((mark) => mark.kind === 'agent').sort((a, b) => b.day.localeCompare(a.day))[0];
  return newest ? dayWords(newest.day) : null;
};

/** What a step's page says of the skills and servers its layers add. */
export type StepGives = {
  step: string;
  added: readonly string[];
  found: readonly { name: string; from: SkillSource | null; foundIn: string | null; description: string | null }[];
  mcp: readonly string[];
};

/** One skill as its tile says it: its name, what it is for, and where it comes from. */
type SkillTile = { name: string; description: string | null; where: string };

/** One group of tiles under its caption, which counts them. */
type TileGroup<T> = { title: string; tiles: T[] };

/** Where a skill comes from, as a tile says it, by the place a start finds it in. */
const WHERE: Readonly<Record<Exclude<SkillSource, 'factory'>, string>> = {
  user: 'From your library',
  repo: 'From the repository',
  builtin: 'Built in',
};

/**
 * Where a skill comes from, as its tile says it: the factory's by its name, the repository's with the folder of skills it is in (`From
 * the repository, apps/site/skills`), your library, Nemia, or nowhere.
 * @param from The place a start finds it in; null where none the board pages has it.
 * @param foundIn The folder the repository has it in, from its root; null where it has none.
 * @param factory The factory the agent is read in.
 */
export function whereOf(from: SkillSource | null, foundIn: string | null, factory: string) {
  if (from === 'factory') return `Factory ${factory}`;
  if (foundIn !== null) {
    const folder = foundIn.split('/').slice(0, -1).join('/');
    return folder === '' ? WHERE.repo : `${WHERE.repo}, ${folder}`;
  }
  return from === null ? 'Not found' : WHERE[from];
}

/**
 * A skill's name as its tile says it: a skill named with its folder (`apps/web:ds-build`) by its own name (`ds-build`), since the tile
 * says the folder where it says where the skill comes from.
 * @param name The skill's name, as its line writes it.
 * @param foundIn The folder the repository has it in; null where it has none.
 */
const tileName = (name: string, foundIn: string | null) => (foundIn === null ? name : name.slice(name.lastIndexOf(':') + 1));

/**
 * The skills it gives by where they come from: those in its file, then those each step it is hired into adds that its file does not
 * give, one group for each step name across workflows, each group's caption counting its tiles.
 * @param given The skills its file gives.
 * @param steps What each step it fills adds, by its page.
 * @param places The factory's skills by place, whose entries say what each is for.
 * @param factory The factory the agent is read in.
 */
export function skillGroupsOf(
  given: readonly AgentListing['given'][number][],
  steps: readonly StepGives[],
  places: readonly SkillPlace[],
  factory: string,
) {
  const listed = places.flatMap((place) => place.skills);
  const inFile = new Set(given.map((skill) => skill.name));
  const groups: TileGroup<SkillTile>[] = [
    {
      title: 'In its file',
      tiles: given.map((skill) => ({
        name: tileName(skill.name, skill.foundIn),
        description: skill.entry?.description ?? null,
        where: whereOf(skill.from, skill.foundIn, factory),
      })),
    },
  ];
  for (const name of new Set(steps.map((step) => step.step))) {
    const added = [...new Set(steps.filter((step) => step.step === name).flatMap((step) => step.added))].filter(
      (skill) => !inFile.has(skill),
    );
    const found = steps.filter((step) => step.step === name).flatMap((step) => step.found);
    groups.push({
      title: `From its ${name} step`,
      tiles: added.map((skill) => {
        const from = found.find((f) => f.name === skill);
        const row = listed.find((s) => s.name === skill);
        const foundIn = from?.foundIn ?? null;
        return {
          name: tileName(skill, foundIn),
          description: row?.entry?.description ?? from?.description ?? null,
          where: whereOf(from?.from ?? row?.from ?? null, foundIn, factory),
        };
      }),
    });
  }
  return groups.filter((group) => group.tiles.length > 0).map((group) => ({ ...group, title: `${group.title} · ${group.tiles.length}` }));
}

/** One MCP server as its tile says it: its name, and where it comes from. */
type ServerTile = { name: string; where: string };

/**
 * The MCP servers it loads, each with where it comes from: those its file names, then those each step adds that its file does not.
 * @param mcp The `mcp:` line of its file; null for none.
 * @param steps What each step it fills adds, by its page.
 */
export function serversOf(mcp: string | null, steps: readonly StepGives[]) {
  const inFile = skillList(mcp ?? '');
  const tiles: ServerTile[] = inFile.map((name) => ({ name, where: 'In its file' }));
  for (const name of new Set(steps.map((step) => step.step))) {
    const added = [...new Set(steps.filter((step) => step.step === name).flatMap((step) => step.mcp))].filter(
      (server) => !tiles.some((tile) => tile.name === server),
    );
    tiles.push(...added.map((server) => ({ name: server, where: `From its ${name} step` })));
  }
  return tiles;
}

/**
 * How many words a body has: its runs of non-space characters.
 * @param body The instructions as written.
 */
export const wordsOf = (body: string) => body.split(/\s+/).filter(Boolean).length;

/**
 * The label selector of the runs of the workflows the agent is in (`workflow in (build,quick)`), named by a node or filled in the factory,
 * so the finished runs read for when its last session ended are of those, never crowded out by the runs of workflows it has no step in;
 * undefined where it is in none.
 * @param agent The nodes that name the agent and the steps it fills.
 */
export const workflowsSelector = (agent: Pick<AgentListing, 'usedBy' | 'fills'>) => {
  const workflows = [...new Set([...agent.usedBy, ...agent.fills].map((node) => node.workflow))].sort();
  return workflows.length === 0 ? undefined : `workflow in (${workflows.join(',')})`;
};

/**
 * When its last session ended, in epoch ms: the latest end of the current session of a step given to the agent in `runs`
 * (`attempts.latest.endedAt`); null where none ended.
 * @param runs The runs to read, finished or not.
 * @param agent The agent's name.
 */
export function lastEndedOf(runs: readonly RunView[], agent: string) {
  const ends = runs.flatMap((run) =>
    run.steps
      .filter((step) => agentOf(step) === agent)
      .flatMap((step) => (step.attempts.latest?.endedAt ? [Date.parse(step.attempts.latest.endedAt)] : [])),
  );
  return ends.length === 0 ? null : Math.max(...ends);
}
