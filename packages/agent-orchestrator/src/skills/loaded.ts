/**
 * The skills a run's sessions loaded, as the run's pages and its decision list them: one row per skill a try loaded, by the Skill tool or
 * by a read of its SKILL.md (`loadedRowsOf`); where a skill's file is held among the places a run reads skills from
 * (`skillOriginOf`); and the skills the run's brief names that no session loaded (`namesIn`, `unloadedNamedOf`, `unloadedSaid`). Pure:
 * `loaded.verb.ts` finds the folders on disk. The three functions that decide are typed by `contracts/skills-loaded.contract.ts`.
 */
import path from 'node:path';
import type {
  DeepestRootOf,
  HeldAt,
  OriginRoot,
  ReadRowsOf,
  SkillRead,
  ToolRowsOf,
  UnloadedNamedOf,
} from '../../contracts/skills-loaded.contract.ts';

/** The file a skill's folder holds that names it. */
const SKILL_FILE = 'SKILL.md';

/**
 * The skills the Skill tool loaded in a try's session, one row each. Typed by its contract.
 * @public
 * @param tool The skills the Skill tool loaded, by bare name, each once.
 */
export const toolRowsOf: ToolRowsOf = (tool) => tool.map((skill) => ({ skill, by: 'tool' as const, file: null }));

/**
 * The skills a try's session read the SKILL.md of and did not load by the tool, one row each. Typed by its contract.
 * @public
 * @param tool The skills the Skill tool loaded.
 * @param read The SKILL.md files the session read, each skill once.
 */
export const readRowsOf: ReadRowsOf = (tool, read) =>
  read.filter((x) => !tool.includes(x.skill)).map((x) => ({ skill: x.skill, by: 'path' as const, file: x.file }));

/**
 * The skills one try's session loaded, one row each: by the Skill tool where it did, else by a read of its SKILL.md (the first of its
 * reads).
 * Each skill is taken once before the rows are made.
 * @param tool The skills the Skill tool loaded, by bare name, one per load.
 * @param read The SKILL.md files the session read, each with its skill.
 */
export const loadedRowsOf = (tool: readonly string[], read: readonly SkillRead[]) => {
  const loaded = tool.filter((skill, i) => tool.indexOf(skill) === i);
  return [
    ...toolRowsOf(loaded),
    ...readRowsOf(
      loaded,
      read.filter((x, i) => read.findIndex((p) => p.skill === x.skill) === i),
    ),
  ];
};

/**
 * The deepest of the places that hold a file, the longest folder; null where none does. Typed by its contract.
 * @public
 * @param holding The places of a run that hold the file, deepest first.
 */
export const deepestRootOf: DeepestRootOf = (holding) => holding.at(0) ?? null;

/**
 * Where a skill is held, in a place: the place's own word, a repository's skill beneath its `node_modules` being its dependencies'. Typed
 * by its contract.
 * @public
 * @param root The place that holds the skill.
 * @param carried Whether the skill is beneath a `node_modules` folder of the place.
 */
export const heldAt: HeldAt = (root, carried) => (root.heldIn === 'repository' && carried ? 'dependency' : root.heldIn);

/**
 * Where a skill at `file` is held among the places a run reads skills from: the deepest that holds it (`deepestRootOf`) says
 * (`heldAt`); null where none holds it.
 * @param file The skill's file, absolute.
 * @param roots The places a run reads skills from, each ending in `/`.
 */
export const skillOriginOf = (file: string, roots: readonly OriginRoot[]) => {
  const root = deepestRootOf(roots.filter((r) => file.startsWith(r.path)).sort((a, b) => b.path.length - a.path.length));
  return root === null ? null : heldAt(root, file.slice(root.path.length - 1).includes('/node_modules/'));
};

/**
 * The skills among `named` that the run was offered and no session loaded. Typed by its contract.
 * @param named The skills the brief names, each once.
 * @param offered The skills the run's sessions were offered or its steps name.
 * @param loaded The skills the run's sessions loaded, by the tool or by path.
 */
export const unloadedNamedOf: UnloadedNamedOf = (named, offered, loaded) => named.filter((s) => offered.includes(s) && !loaded.includes(s));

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
