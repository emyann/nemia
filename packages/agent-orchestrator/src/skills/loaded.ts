/**
 * The skills a run's sessions loaded, as the run's pages and its decision list them: one row per skill a try loaded, by the Skill tool or
 * by a read of its SKILL.md (`loadedRowsOf`); where a skill's file is held among the places a run reads skills from
 * (`skillOriginOf`); and the skills the run's brief names that no session loaded (`namesIn`, `unloadedNamedOf`, `unloadedSaid`). Pure:
 * `loaded.verb.ts` finds the folders on disk. The three functions that decide are typed by `contracts/skills-loaded.contract.ts`.
 */
import path from 'node:path';
import type { LoadedRowsOf, SkillOriginOf, UnloadedNamedOf } from '../../contracts/skills-loaded.contract.ts';

/** The file a skill's folder holds that names it. */
const SKILL_FILE = 'SKILL.md';

/**
 * The skills a run's tries loaded, one row for each skill each try loaded: by the Skill tool where it did, else by a read of its SKILL.md.
 * Typed by its contract.
 * @param tries What each try's session loaded: the skills the tool loaded and the SKILL.md files it read.
 */
export const loadedRowsOf: LoadedRowsOf = (tries) => {
  const rows = tries.flatMap((t) => [
    ...t.tool.map((skill) => ({ try: t.try, skill, by: 'tool' as const, file: null })),
    ...t.read.flatMap((r) => (t.tool.includes(r.skill) ? [] : [{ try: t.try, skill: r.skill, by: 'path' as const, file: r.file }])),
  ]);
  return rows.filter((r, i) => !rows.slice(0, i).some((q) => q.try === r.try && q.skill === r.skill));
};

/**
 * Where a skill at `file` is held: the place the deepest root that holds the file names, a repository's file beneath its `node_modules`
 * being a dependency's. Null where no root holds it. Typed by its contract.
 * @param file The skill's file, absolute.
 * @param roots The places a run reads skills from, each ending in `/`.
 */
export const skillOriginOf: SkillOriginOf = (file, roots) => {
  const held = roots.filter((r) => file.startsWith(r.path));
  const deepest = held.find((r) => held.every((q) => q.path.length <= r.path.length));
  if (deepest === undefined) return null;
  return deepest.heldIn === 'repository' && file.slice(deepest.path.length - 1).includes('/node_modules/') ? 'dependency' : deepest.heldIn;
};

/**
 * The skills among `named` that the run was offered and no session loaded, each once. Typed by its contract.
 * @param named The skills the brief names.
 * @param offered The skills the run's sessions were offered or its steps name.
 * @param loaded The skills the run's sessions loaded, by the tool or by path.
 */
export const unloadedNamedOf: UnloadedNamedOf = (named, offered, loaded) =>
  named.filter((s, i) => !named.slice(0, i).includes(s) && offered.includes(s) && !loaded.includes(s));

/**
 * Each SKILL.md among a try's touched files, as the skill (its folder's name) and its absolute file: a relative path is read from the
 * folder the session started in; with none, it is left out.
 * @param files The files the try's session touched, relative to `cwd` or absolute.
 * @param cwd The folder the session started in, or undefined where it did not say.
 */
export const skillReadsOf = (files: readonly string[], cwd: string | undefined) =>
  files.flatMap((file) => {
    if (path.basename(file) !== SKILL_FILE) return [];
    const abs = path.isAbsolute(file) ? file : cwd === undefined ? undefined : path.resolve(cwd, file);
    return abs === undefined ? [] : [{ skill: path.basename(path.dirname(abs)), file: abs }];
  });

/** Whether `ch` is a character a skill's name goes on with: a letter, a digit, `-` or `_`. */
const nameChar = (ch: string | undefined) => ch !== undefined && /[a-z0-9_-]/.test(ch);

/**
 * The `candidates` the `text` names: each whose name occurs in it, in any case, as a whole word — neither neighbour a letter, a digit,
 * `-` or `_` — so `effect.pipe()` names effect and `effect-ts` does not.
 * @param text The brief and the cards handed to the run.
 * @param candidates The skills' bare names.
 */
export function namesIn(text: string, candidates: readonly string[]) {
  const lower = text.toLowerCase();
  return candidates.filter((name) => {
    const needle = name.toLowerCase();
    const parts = lower.split(needle);
    return needle !== '' && parts.slice(0, -1).some((before, i) => !nameChar(before.at(-1)) && !nameChar(parts[i + 1]?.[0]));
  });
}

/**
 * The one line saying the brief names skills no session loaded.
 * @param names The skills, at least one.
 */
export const unloadedSaid = (names: readonly string[]) => `The brief names ${names.join(', ')}, which no session of this run loaded.`;
