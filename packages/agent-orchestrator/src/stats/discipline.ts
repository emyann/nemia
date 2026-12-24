/**
 * The calls a try was refused, as the stats count them: every call each ended attempt of a session was denied, one per call, measured
 * where each ended attempt says its denials (`deniedCallsOf`), read by the stats (`stats.verb.ts`); nothing reads a running attempt's
 * denials. And the skills a try
 * loaded: every skill each ended attempt of a session loaded, one per load, where each ended attempt says (`skillsLoadedOf`).
 * And the skills a try was offered (`skillsOfferedOf`), loaded or not. And the skills a try was due to load: those whose
 * `applies:` names a file its sessions read or wrote in the folder they worked on (`filesTouchedOf`, `skillsDueOf`), counted over the
 * skills the step rendered and the skills of the run's frozen home the try was offered (`dueAppliesOf`).
 * And the rules those skills declare (`SkillRule`): on each try whose denials were measured, a rule is broken when a call the try was
 * denied matches one of its `breaks`, as a `disallowedTools:` rule matches a call (`disallowedBy`), and kept otherwise — "no refused call
 * matched", not "followed" (`rulesOfTry`, `ruleRowsOf`). Pure: `stats.verb.ts` hands the views and each step's frozen skills' rules here,
 * and words each call with the runtime's `denialText`.
 */
import path from 'node:path';
import type { DeniedCall, DeniedCallsOf } from '../../contracts/denials-measured.contract.ts';
import type { DueAppliesOf, SkillApplies } from '../../contracts/due-applies.contract.ts';
import { WORKSPACE } from '../filed/filed.ts';
import type {
  Distinct,
  SeenNames,
  JoinNames,
  LoadedNames,
  OfferedNames,
  TouchedNames,
  DueSkill,
  SkillRow as SkillRowOfContract,
  SkillCounts,
  SkillNames,
  SkillRowFor,
  SkillRowsOf,
  SkillTry,
} from '../../contracts/skill-rows.contract.ts';
import { bareSkillOf, deniedApart, disallowedBy } from '../keys/index.ts';
import { appliesMatch, type SkillRule } from '../skills/index.ts';

/**
 * Every call a task's sessions were denied: each denial of each attempt that ended, in the order of the attempts, one per call — a call
 * denied twice is two; `[]` where every ended attempt says it was denied nothing. Null, not measured, for a task with no view, with no
 * attempt ended, or with an ended attempt whose end does not say its denials (its harness could not say). Typed by its contract.
 * @param view The task's view, its attempts among it, or undefined where there is none.
 */
export const deniedCallsOf: DeniedCallsOf = (view) => {
  const ends = (view?.state.attempts ?? []).filter((a) => a.ended !== null);
  if (!ends.length || !ends.every((a) => a.denials !== undefined)) return null;
  return ends.flatMap((a) => [...(a.denials ?? [])]);
};

/**
 * The calls a task's sessions were refused, in words: the judged ones (`denied`), which the stats count, and `every` one, judged or not,
 * which a skill's rule is broken by all the same. Null where `deniedCallsOf` measured none.
 * @param view The task's view, its attempts among it, or undefined where there is none.
 * @param wordOf A call as a permission rule names it.
 */
export function refusedOf(view: Parameters<DeniedCallsOf>[0], wordOf: (call: DeniedCall) => string) {
  const calls = deniedCallsOf(view);
  return calls && { denied: deniedApart(calls).denied.map(wordOf), every: calls.map(wordOf) };
}

/** What `skillsLoadedOf` reads of a task's view: its attempts, whether each ended, and the skills each loaded, where its end says. */
export type SkillsClock = { state: { attempts: ReadonlyArray<{ ended: unknown; skills?: readonly string[] }> } };

/**
 * Every skill a task's sessions loaded: each skill of each attempt that ended, in the order of the attempts, one per load — a skill loaded
 * twice is two; `[]` where every ended attempt loaded none. A session says a skill by its bare name, and each is answered as `given`,
 * the names the step's `skills:` gave its session, writes the skill of that bare name (`app:y` for a load of `y`), and as loaded where
 * the step gave none. Null, not measured, for a task with no view, with no attempt ended, or with an ended attempt whose end does not
 * say its skills (an older journal, a `lost` end, a harness that cannot say).
 * @param view The task's view, its attempts among it, or undefined where there is none.
 * @param given The skills the step's `skills:` gave its session, as written.
 */
export function skillsLoadedOf(view: SkillsClock | undefined, given: readonly string[]) {
  const ends = (view?.state.attempts ?? []).filter((a) => a.ended !== null && a.ended !== undefined);
  if (!ends.length || !ends.every((a) => a.skills !== undefined)) return null;
  const written = new Map(given.map((name) => [bareSkillOf(name), name]));
  return ends.flatMap((a) => (a.skills ?? []).map((skill) => written.get(skill) ?? skill));
}

/** What `skillsOfferedOf` reads of a task's view: the harness arguments it was filed with, the skills it was offered among them. */
export type OfferedClock = { state: { config?: { enabledSkills?: readonly string[] | 'default' } } };

/**
 * Every skill a task's session was offered, as the step writes it: the names its task was filed with (`enabledSkills`: its agent's, its
 * factory home's and each added folder's), each with its plugin's prefix taken off and answered as `given`, the names the step's `skills:`
 * gave its session, writes the skill of that bare name, as `skillsLoadedOf` does; each once. Null, not measured, for a task with no view
 * and for one filed with no closed list (`'default'`, or none): its harness keeps its own set.
 * @param view The task's view, its configuration among it, or undefined where there is none.
 * @param given The skills the step's `skills:` gave its session, as written.
 */
export function skillsOfferedOf(view: OfferedClock | undefined, given: readonly string[]) {
  const listed = view?.state.config?.enabledSkills;
  if (!Array.isArray(listed)) return null;
  const written = new Map(given.map((name) => [bareSkillOf(name), name]));
  return [...new Set(listed.map((name) => bareSkillOf(name)).map((bare) => written.get(bare) ?? bare))];
}

/**
 * The skills a try is counted against by the paths of their work: each skill the step's agent rendered, and each skill of the run's frozen
 * home the try's session was offered that the step renders no copy of; the step's own copy is the one counted where both name a skill.
 * Typed by its contract.
 * @param rendered The globs each skill the step rendered declares, each skill once.
 * @param home The globs each skill of the run's frozen home declares, each skill once.
 * @param offered The skills the try's session was offered, or null where they were not measured.
 */
export const dueAppliesOf: DueAppliesOf = (rendered, home, offered) => {
  const extra = home.filter((h) => offered !== null && offered.includes(h.skill) && !rendered.some((r) => r.skill === h.skill));
  return [...rendered, ...extra];
};

/**
 * What `filesTouchedOf` reads of a task's view: its attempts, whether each ended, and the files each touched, where its end says; and
 * the folder its session started in (`cwd`) and the environment it was filed with, where the filing named its workspace.
 */
export type FilesClock = {
  state: {
    cwd?: string;
    config?: { env?: Readonly<Record<string, string>> };
    attempts: ReadonlyArray<{ ended: unknown; files?: readonly string[] }>;
  };
};

/**
 * Every file a task's sessions read or wrote, each once, in the order first touched over its attempts that ended, each from the folder
 * the session worked on: its workspace (`WF_WORKSPACE`, where the filing set it for a session started in a home), else the folder it
 * started in. A file inside it is relative, one outside it, the home's own among them, is left out. A view with no folder keeps its
 * relative files as they are and leaves out an absolute one. `[]` where they touched none. Null, not measured, where `skillsLoadedOf`
 * would be: no view, no attempt ended, or an ended attempt whose end does not say its files.
 * @param view The task's view, its attempts among it, or undefined where there is none.
 */
export function filesTouchedOf(view: FilesClock | undefined) {
  const ends = (view?.state.attempts ?? []).filter((a) => a.ended !== null && a.ended !== undefined);
  if (!ends.length || !ends.every((a) => a.files !== undefined)) return null;
  const started = view?.state.cwd;
  const worked = view?.state.config?.env?.[WORKSPACE] ?? started;
  const within = (file: string) => {
    if (started === undefined || worked === undefined) return path.isAbsolute(file) ? [] : [file];
    const rel = path.relative(worked, path.resolve(started, file));
    return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? [rel] : [];
  };
  return [...new Set(ends.flatMap((a) => (a.files ?? []).flatMap(within)))];
}

/** One skill that declares the paths of its work (`applies:`), on one try: whether the try touched one of them. */
export type DueFact = DueSkill;

/**
 * Each skill that declares paths (`applies`), in the order given, and whether a file the try touched (`files`) is one of them
 * (`appliesMatch`). Null where the try's files were not measured, so an unmeasured try is never counted as untouched; a skill that
 * declares no path gives none.
 * @param files The files the try touched, or null where they were not measured.
 * @param applies The globs each skill's `applies:` declares.
 */
export function skillsDueOf(files: readonly string[] | null, applies: readonly SkillApplies[]) {
  if (files === null) return null;
  return applies
    .filter(({ globs }) => globs.length)
    .map(({ skill, globs }) => ({ skill, touched: files.some((f) => appliesMatch(f, globs)) }));
}

/** One rule of one skill on one try: whether a call the try was denied broke it. */
export type RuleFact = { skill: string; rule: string; says: string; broken: boolean };

/** One rule of one skill over a set of tries: how many of those whose denials were measured kept it, and how many broke it. */
export type RuleRow = { skill: string; rule: string; says: string; kept: number; broken: number };

/**
 * Each rule each skill declares (`declared`, by skill), kept or broken by the calls a try was refused, judged or not, in the order
 * declared. Null where the try's denials were not measured (`denied` null), so an unmeasured try is never counted as kept; `[]` with no
 * rule declared.
 * @param denied Every call the try was refused, or null where they were not measured.
 * @param declared The rules each skill declares, by skill.
 */
export function rulesOfTry(denied: readonly string[] | null, declared: ReadonlyMap<string, readonly SkillRule[]>) {
  if (denied === null) return null;
  return [...declared].flatMap(([skill, rules]) =>
    rules.map((r) => {
      const broken = denied.some((call) => disallowedBy(call, r.breaks) !== undefined);
      return { skill, rule: r.id, says: r.says, broken };
    }),
  );
}

const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Each skill's rule over `tries` (`RuleRow`): most broken first, then by skill and rule. None where no try measured a rule.
 * @param tries The tries, each with the rules it kept or broke, null where none was measured.
 */
export function ruleRowsOf(tries: ReadonlyArray<{ rules: readonly RuleFact[] | null }>) {
  const rows = new Map<string, RuleRow>();
  for (const fact of tries.flatMap((t) => t.rules ?? [])) {
    const key = JSON.stringify([fact.skill, fact.rule]);
    const row = rows.get(key) ?? { skill: fact.skill, rule: fact.rule, says: fact.says, kept: 0, broken: 0 };
    rows.set(key, { ...row, kept: row.kept + (fact.broken ? 0 : 1), broken: row.broken + (fact.broken ? 1 : 0) });
  }
  return [...rows.values()].sort((a, b) => b.broken - a.broken || byName(a.skill, b.skill) || byName(a.rule, b.rule));
}

/**
 * One skill over a set of tries (`SkillRowOfContract`): its loads (`count`), the tries that loaded it at least once (`tries`), the tries it
 * was offered (`offered`, null where none measured the skills offered), and, over the tries whose files were measured, those that touched a
 * path it declares (`touched`) and those of them that loaded it (`loadedWhenTouched`), each null where it declares none on a measured try.
 */
export type SkillRow = SkillRowOfContract;

/**
 * Each skill `tries` were offered, loaded or due to load (`SkillRow`), in the order the tries first name them (`inLoadOrder`
 * orders them). A skill offered and never loaded has
 * a row of its own, with no load, so an unused skill is seen; a try whose offered skills were not measured is never counted as one that was
 * not offered a skill. Typed by its contract.
 * @param tries The tries, each with the skills it was offered, the skills it loaded and the skills it was due to load, each
 * null where not measured.
 */
export const skillRowsOf: SkillRowsOf = (tries) => {
  const names = distinct(skillNamesOf(tries));
  return names.map((skill) => skillRowFor(tries, skill));
};

/**
 * The skills `tries` mention, with repeats: those each was offered, those it loaded and those whose paths it touched. Typed by its
 * contract.
 * @param tries The tries, each with the skills it was offered, loaded and was due to load.
 * @public Read by tsverify, which proves its contract.
 */
export const skillNamesOf: SkillNames = (tries) => joinNames(seenNamesOf(tries), touchedNamesOf(tries));

/**
 * The skills `tries` were offered, then those they loaded, with repeats. Typed by its contract.
 * @param tries The tries, each with the skills it was offered, loaded and was due to load.
 * @public Read by tsverify, which proves its contract.
 */
export const seenNamesOf: SeenNames = (tries) => joinNames(offeredNamesOf(tries), loadedNamesOf(tries));

/**
 * Two lists of names, one after the other. Typed by its contract.
 * @param first The names that come first.
 * @param second The names that come after them.
 * @public Read by tsverify, which proves its contract.
 */
export const joinNames: JoinNames = (first, second) => [...first, ...second];

/**
 * The skills `tries` were offered, with repeats. Typed by its contract.
 * @param tries The tries, each with the skills it was offered, loaded and was due to load.
 * @public Read by tsverify, which proves its contract.
 */
export const offeredNamesOf: OfferedNames = (tries) => {
  let names: string[] = [];
  for (const t of tries) names = [...names, ...(t.offered ?? [])];
  return names;
};

/**
 * The skills `tries` loaded, with repeats. Typed by its contract.
 * @param tries The tries, each with the skills it was offered, loaded and was due to load.
 * @public Read by tsverify, which proves its contract.
 */
export const loadedNamesOf: LoadedNames = (tries) => {
  let names: string[] = [];
  for (const t of tries) names = [...names, ...(t.skills ?? [])];
  return names;
};

/**
 * The skills whose paths `tries` touched, with repeats. Typed by its contract.
 * @param tries The tries, each with the skills it was offered, loaded and was due to load.
 * @public Read by tsverify, which proves its contract.
 */
export const touchedNamesOf: TouchedNames = (tries) => {
  let names: string[] = [];
  for (const t of tries) names = [...names, ...(t.due ?? []).flatMap((d) => (d.touched ? [d.skill] : []))];
  return names;
};

/**
 * The names given, each once, in the order they first come.
 * @param names The names, with repeats.
 * @public Read by tsverify, which proves its contract.
 */
export const distinct: Distinct = (names) => [...new Set(names)];

/**
 * One skill's row over `tries` (`SkillRow`). Typed by its contract.
 * @param tries The tries, each with the skills it was offered, loaded and was due to load.
 * @param skill The skill the row is of.
 * @public Read by tsverify, which proves its contract.
 */
export const skillRowFor: SkillRowFor = (tries, skill) => {
  const counts = skillCounts(tries, skill);
  return {
    skill,
    count: counts.count,
    tries: counts.tries,
    offered: counts.offered,
    touched: counts.touched,
    loadedWhenTouched: counts.loadedWhenTouched,
  };
};

/**
 * One skill's loads, the tries that loaded it, the tries it was offered, and what the tries' files touched of its paths. Typed by its
 * contract.
 * @param tries The tries, each with the skills it was offered, loaded and was due to load.
 * @param skill The skill the counts are of.
 * @public Read by tsverify, which proves its contract.
 */
export const skillCounts: SkillCounts = (tries, skill) => {
  const loaded = (t: SkillTry) => Boolean(t.skills?.includes(skill));
  const declared = tries.filter((t) => t.due?.some((d) => d.skill === skill));
  const touched = declared.filter((t) => t.due?.some((d) => d.skill === skill && d.touched));
  return {
    count: tries.flatMap((t) => t.skills ?? []).filter((name) => name === skill).length,
    tries: tries.filter(loaded).length,
    offered: tries.some((t) => t.offered !== null) ? tries.filter((t) => t.offered?.includes(skill)).length : null,
    touched: declared.length ? touched.length : null,
    loadedWhenTouched: declared.length ? touched.filter(loaded).length : null,
  };
};

/**
 * Skill rows, most loads first, then by name (`skillRowsOf` leaves them in the order its tries first name them).
 * @param rows The rows to order.
 */
export const inLoadOrder = <Row extends { skill: string; count: number }>(rows: readonly Row[]) =>
  [...rows].sort((a, b) => b.count - a.count || byName(a.skill, b.skill));

/** One refused call over a set of tries: how many times it was refused, in how many runs, and its most frequent commands. */
export type DenialRow = {
  call: string;
  count: number;
  runs: number;
  commands: Array<{ command: string; count: number; runs: number }>;
};

/** How many commands of a call a denial row keeps. */
const COMMANDS_KEPT = 3;

/**
 * Each call `tries` were refused (`DenialRow`), most refused first, then by call: how many times, in how many distinct runs, and the
 * `COMMANDS_KEPT` most frequent commands refused under it (redacted by the runtime), most first, then by text, each with its
 * count and runs.
 * @param tries The tries: each the run it is of, the calls it was refused and each call's command where the runtime kept one,
 * null where not measured.
 */
export function denialRowsOf(
  tries: ReadonlyArray<{
    run: string;
    denied: readonly string[] | null;
    deniedCommands: ReadonlyArray<{ call: string; command: string }> | null;
  }>,
) {
  const tally = (of: ReadonlyArray<{ name: string; run: string }>) => {
    const by = new Map<string, { count: number; runs: Set<string> }>();
    for (const { name, run } of of) {
      const was = by.get(name) ?? { count: 0, runs: new Set<string>() };
      by.set(name, { count: was.count + 1, runs: was.runs.add(run) });
    }
    return [...by]
      .map(([name, { count, runs }]) => ({ name, count, runs: runs.size }))
      .sort((a, b) => b.count - a.count || byName(a.name, b.name));
  };
  const calls = tally(tries.flatMap((t) => (t.denied ?? []).map((name) => ({ name, run: t.run }))));
  return calls.map(({ name, count, runs }) => ({
    call: name,
    count,
    runs,
    commands: tally(
      tries.flatMap((t) => (t.deniedCommands ?? []).filter((d) => d.call === name).map((d) => ({ name: d.command, run: t.run }))),
    )
      .slice(0, COMMANDS_KEPT)
      .map(({ name: command, count: n, runs: r }) => ({ command, count: n, runs: r })),
  })) satisfies DenialRow[];
}
