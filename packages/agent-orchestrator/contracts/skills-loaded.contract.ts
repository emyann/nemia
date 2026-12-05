/**
 * The skills a run's sessions loaded, as a step's page, the run's page and its decision list them (agent-orchestrator): one row per skill
 * a try loaded, by the Skill tool or by a read of its SKILL.md (`loadedRowsOf`); where the folder or file a skill was found at is held,
 * among the places a run reads skills from, in the words of the factory's skills page (`skillOriginOf`); and the skills a run's brief
 * names that it was offered and none of its sessions loaded (`unloadedNamedOf`).
 *
 * Each spec exports its type under the function's name, and the code takes it. `LoadedBy` is the word `objects` will hold
 * (`SKILL_LOADED_BY`): once it does, the contract imports it from there by `import type`, which changes no law.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { SkillHeldIn } from 'objects';

/** How a session loaded a skill: by the Skill tool, or by reading its SKILL.md by path. */
export type LoadedBy = 'tool' | 'path';

/**
 * What one try's session loaded: the try's number, each skill the Skill tool loaded by its bare name, one per load, and each SKILL.md it
 * read, by the skill (its folder's name) and the file.
 */
export type TryLoads = {
  readonly try: number;
  readonly tool: readonly string[];
  readonly read: ReadonlyArray<{ readonly skill: string; readonly file: string }>;
};

/** One skill one try loaded: the try, the skill's bare name, how, and the SKILL.md read where it was read by path, null by the tool. */
export type LoadedRow = { readonly try: number; readonly skill: string; readonly by: LoadedBy; readonly file: string | null };

/** Whether `rows` has one of `skill` in try `at`, loaded `by`. */
const hasRow = (rows: readonly LoadedRow[], at: number, skill: string, by: LoadedBy) =>
  rows.some((r) => r.try === at && r.skill === skill && r.by === by);

const loadedRowsSpec = spec<(tries: readonly TryLoads[]) => readonly LoadedRow[]>({
  requires: ({ input: [tries] }) => tries.every((t, i) => tries.slice(i + 1).every((u) => u.try !== t.try)),
  ensures: {
    toolListed: {
      description: 'Every skill a try loaded by the Skill tool is listed for that try, loaded by the tool',
      condition: ({ input: [tries], output }) => tries.every((t) => t.tool.every((s) => hasRow(output, t.try, s, 'tool'))),
    },
    readListed: {
      description: 'Every skill a try read the SKILL.md of, and did not load by the tool, is listed for that try, read by path',
      condition: ({ input: [tries], output }) =>
        tries.every((t) => t.read.every((r) => t.tool.includes(r.skill) || hasRow(output, t.try, r.skill, 'path'))),
    },
    toolWins: {
      description: 'A skill a try loaded by the Skill tool is never listed for that try as read by path',
      condition: ({ input: [tries], output }) =>
        output.every((r) => r.by !== 'path' || !tries.some((t) => t.try === r.try && t.tool.includes(r.skill))),
    },
    onlyLoaded: {
      description: 'Every row is a skill its try loaded, by the way it says, and a row read by path names a SKILL.md that try read for it',
      condition: ({ input: [tries], output }) =>
        output.every((r) =>
          tries.some(
            (t) =>
              t.try === r.try &&
              (r.by === 'tool'
                ? r.file === null && t.tool.includes(r.skill)
                : t.read.some((x) => x.skill === r.skill && x.file === r.file)),
          ),
        ),
    },
    oncePerTry: {
      description: 'A skill is listed once for each try that loaded it, however many times it was loaded',
      condition: ({ output }) => output.every((r, i) => output.slice(i + 1).every((q) => q.try !== r.try || q.skill !== r.skill)),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type LoadedRowsOf = Implementation<typeof loadedRowsSpec>;

/** A place a run reads skills from: its folder, ending in `/`, and where a skill under it is held. */
export type OriginRoot = { readonly path: string; readonly heldIn: SkillHeldIn };

/** Whether `file` is under the root `r`. */
const under = (file: string, r: OriginRoot) => file.startsWith(r.path);

/** Whether `file`, under the root `r`, is beneath a `node_modules` folder of it: a skill a dependency ships. */
const shipped = (file: string, r: OriginRoot) => file.slice(r.path.length - 1).includes('/node_modules/');

/** Where a skill at `file`, under the root `r`, is held: a repository's file beneath its `node_modules` is its dependencies'. */
const heldAt = (file: string, r: OriginRoot) => (r.heldIn === 'repository' && shipped(file, r) ? 'dependency' : r.heldIn);

/** Whether `r` holds `file` and no root that holds it is deeper. */
const deepest = (file: string, roots: readonly OriginRoot[], r: OriginRoot) =>
  under(file, r) && roots.every((q) => !under(file, q) || q.path.length <= r.path.length);

const skillOriginSpec = spec<(file: string, roots: readonly OriginRoot[]) => SkillHeldIn | null>({
  requires: ({ input: [, roots] }) =>
    roots.every((r, i) => r.path.endsWith('/') && roots.slice(i + 1).every((q) => q.path !== r.path)),
  ensures: {
    noneHolds: {
      description: 'A skill is held nowhere known exactly when no place a run reads skills from holds its file',
      condition: ({ input: [file, roots], output }) => (output === null) === !roots.some((r) => under(file, r)),
    },
    deepestHolds: {
      description: 'A skill is held where the deepest place that holds its file is held',
      condition: ({ input: [file, roots], output }) =>
        output === null || roots.some((r) => deepest(file, roots, r) && output === heldAt(file, r)),
    },
    dependencyShips: {
      description: "A skill beneath a repository's node_modules folder is one its dependencies ship",
      condition: ({ input: [file, roots], output }) =>
        roots.every((r) => !deepest(file, roots, r) || r.heldIn !== 'repository' || !shipped(file, r) || output === 'dependency'),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type SkillOriginOf = Implementation<typeof skillOriginSpec>;

const unloadedNamedSpec = spec<(named: readonly string[], offered: readonly string[], loaded: readonly string[]) => readonly string[]>({
  ensures: {
    onlyNamed: {
      description: 'Every skill said not loaded is one the brief names',
      condition: ({ input: [named], output }) => output.every((s) => named.includes(s)),
    },
    onlyOffered: {
      description: 'Every skill said not loaded is one a session of the run was offered or its step names',
      condition: ({ input: [, offered], output }) => output.every((s) => offered.includes(s)),
    },
    notLoaded: {
      description: 'No skill a session of the run loaded, by the tool or by path, is said not loaded',
      condition: ({ input: [, , loaded], output }) => output.every((s) => !loaded.includes(s)),
    },
    everyMissed: {
      description: 'Every skill the brief names that the run was offered and no session loaded is said not loaded',
      condition: ({ input: [named, offered, loaded], output }) =>
        named.every((s) => !offered.includes(s) || loaded.includes(s) || output.includes(s)),
    },
    once: {
      description: 'Each skill is said not loaded once',
      condition: ({ output }) => output.every((s, i) => output.slice(i + 1).every((t) => t !== s)),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type UnloadedNamedOf = Implementation<typeof unloadedNamedSpec>;
