/**
 * The skills a run's sessions loaded, as a step's page, the run's page and its decision list them (agent-orchestrator): one row per skill
 * a try's session loaded, by the Skill tool or by a read of its SKILL.md (`toolRowsOf`, `readRowsOf`); where the file a skill was found
 * at is held, among the places a run reads skills from, in the words of the factory's skills page (`deepestRootOf`, `heldAt`, with
 * `skillOriginOf` finding the places that hold the file); and the skills a run's brief names that it was offered and none of its
 * sessions loaded (`unloadedNamedOf`).
 *
 * Each spec exports its type under the function's name, and the code takes it. How a skill was loaded is `objects`' word, `SkillLoadedBy`.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { SkillHeldIn, SkillLoadedBy } from 'objects';

/** What one try's session read of a skill: the skill (its folder's name) and its SKILL.md. */
export type SkillRead = { readonly skill: string; readonly file: string };

/** One skill a try loaded: its bare name, how, and the SKILL.md read where it was read by path, null by the tool. */
export type LoadedRow = { readonly skill: string; readonly by: SkillLoadedBy; readonly file: string | null };

const toolRowsSpec = spec<(tool: readonly string[]) => readonly LoadedRow[]>({
  requires: ({ input: [tool] }) => tool.every((s, i) => !tool.slice(0, i).includes(s)),
  ensures: {
    toolListed: {
      description: 'Every skill the session loaded by the Skill tool is listed',
      condition: ({ input: [tool], output }) => tool.every((s) => output.some((r) => r.skill === s)),
    },
    onlyTool: {
      description: 'Every row is a skill the session loaded, by the tool, with no file',
      condition: ({ input: [tool], output }) => output.every((r) => r.by === 'tool' && r.file === null && tool.includes(r.skill)),
    },
    toolOnce: {
      description: 'A skill is listed once',
      condition: ({ output }) => output.every((r, i) => output.slice(i + 1).every((q) => q.skill !== r.skill)),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type ToolRowsOf = Implementation<typeof toolRowsSpec>;

const readRowsSpec = spec<(tool: readonly string[], read: readonly SkillRead[]) => readonly LoadedRow[]>({
  requires: ({ input: [, read] }) => read.every((x, i) => !read.slice(0, i).some((p) => p.skill === x.skill)),
  ensures: {
    readListed: {
      description: 'Every skill the session read the SKILL.md of, and did not load by the tool, is listed',
      condition: ({ input: [tool, read], output }) => read.every((x) => tool.includes(x.skill) || output.some((r) => r.skill === x.skill)),
    },
    toolWins: {
      description: 'A skill the session loaded by the Skill tool is never listed as read by path',
      condition: ({ input: [tool], output }) => output.every((r) => !tool.includes(r.skill)),
    },
    onlyRead: {
      description: 'Every row is read by path and names a SKILL.md the session read for that skill',
      condition: ({ input: [, read], output }) =>
        output.every((r) => r.by === 'path' && read.some((x) => x.skill === r.skill && x.file === r.file)),
    },
    readOnce: {
      description: 'A skill is listed once',
      condition: ({ output }) => output.every((r, i) => output.slice(i + 1).every((q) => q.skill !== r.skill)),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type ReadRowsOf = Implementation<typeof readRowsSpec>;

/** A place a run reads skills from: its folder, ending in `/`, and where a skill under it is held. */
export type OriginRoot = { readonly path: string; readonly heldIn: SkillHeldIn };

const deepestRootSpec = spec<(holding: readonly OriginRoot[]) => OriginRoot | null>({
  requires: ({ input: [holding] }) => holding.every((q) => q.path.length <= (holding.at(0)?.path.length ?? 0)),
  ensures: {
    noneHolds: {
      description: 'No place is named exactly when no place holds the file',
      condition: ({ input: [holding], output }) => (output === null) === (holding.length === 0),
    },
    holds: {
      description: 'The place named is one of those that hold the file',
      condition: ({ input: [holding], output }) =>
        output === null || holding.some((q) => q.path === output.path && q.heldIn === output.heldIn),
    },
    first: {
      description: 'Of places held at one depth, the first of them is named, with where it is held',
      condition: ({ input: [holding], output }) =>
        output === null || (output.path === holding.at(0)?.path && output.heldIn === holding.at(0)?.heldIn),
    },
    deepest: {
      description: 'No place that holds the file is deeper than the one named',
      condition: ({ input: [holding], output }) => output === null || holding.every((q) => q.path.length <= output.path.length),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type DeepestRootOf = Implementation<typeof deepestRootSpec>;

const heldAtSpec = spec<(root: OriginRoot, carried: boolean) => SkillHeldIn>({
  ensures: {
    dependencyCarries: {
      description: "A skill a repository's dependencies carry, beneath its node_modules folder, is held by its dependencies",
      condition: ({ input: [root, carried], output }) => root.heldIn !== 'repository' || !carried || output === 'dependency',
    },
    elsewhereAsHeld: {
      description: 'Any other skill is held where its place is held',
      condition: ({ input: [root, carried], output }) => (root.heldIn === 'repository' && carried) || output === root.heldIn,
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type HeldAt = Implementation<typeof heldAtSpec>;

const unloadedNamedSpec = spec<(named: readonly string[], offered: readonly string[], loaded: readonly string[]) => readonly string[]>({
  requires: ({ input: [named] }) => named.every((s, i) => !named.slice(0, i).includes(s)),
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
