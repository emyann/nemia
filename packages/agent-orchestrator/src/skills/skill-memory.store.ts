/**
 * The Skill door's memory stand-in: a fresh layer of `SkillDoor` per call, its skills held in a map by folder, each its SKILL.md's text
 * and its other text files, built by `skillDoorOver` as the files layer is, so the writes are checked the one way on both. A test gives
 * it its program — `Effect.provide(program, skillDoorMemory())` — where it needs a skill to exist and nothing of the disk; the walks of
 * `test/skill-walks.ts` hold it to what the files answer. Its folders are under `MEMORY_ROOT`, named as the files name them under the
 * store's root: your library is `<MEMORY_ROOT>/workflows/skills`.
 *
 * A skill is found as a start finds one: the roots' precedence decided by `lookedUp`, the one decider the files read too, and the
 * package's own skills last, the builtin ones (`BUILTIN_SKILLS`), as `skillsFor` reads them — the
 * stand-in holds none of its own. A skill held is
 * its SKILL.md, written through the renders the files write through (`renderSkill`, `withPreload`), and the text files a whole write gave
 * beside it, replaced whole by the next that gives them; a link, a file that is not text, a skill named with its repository's folder
 * (`folder:name`), a skill a volume's dependencies ship (`dependencySkills`, read from the volume's folder) and a skill named in a volume
 * (`name@volume`) are the files' to read: it holds no volume's folder.
 */
import { versionDigest } from '../digest/digest.ts';
import path from 'node:path';
import { Layer } from 'effect';
import { AlreadyExists, Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import { SKILLS_FOLDER, WorkflowError } from '../step/step.ts';
import { skillTurnCost, type SkillsFound } from '../agents/agents.ts';
import { lookedUp } from './skills.ts';
import { renderSkill, skillEntryOf, withPreload, type SkillOther } from './skills.ts';
import { addedIn, BUILTIN_SKILLS, isBuiltinSkill, packageSkillFolders, skillRootsOf, type Places } from './read.store.ts';
import { SkillDoor, skillDoorOver, type SkillLayer, type SkillWhere } from './skill-door.store.ts';

/** Where the stand-in says a skill's folder is: the root its paths are named under, as the files' are under the store's root. */
export const MEMORY_ROOT = '/memory';

/** Yours, under the stand-in's root: the folder your folder of skills is in, as `<home>/workflows` is on disk. */
const MEMORY_WORKFLOWS = path.posix.join(MEMORY_ROOT, 'workflows');

/**
 * The version of a skill held: a digest of its SKILL.md's text, and of its other files where it has any, as `skillVersion` digests a
 * skill's folder.
 */
const versionOf = (text: string, others: readonly SkillOther[] = []) =>
  others.length === 0 ? versionDigest(text) : versionDigest(JSON.stringify([text, others]));

/** `files` by their path, sorted, as the files layer reads them back. */
const sorted = (files: readonly SkillOther[]) => [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

/** Why a write or a copy may not go to the folder of skills `at`, as the files refuse it, or nothing. */
function placeRefusal(at: string, where: SkillWhere | undefined) {
  if (path.posix.basename(at) !== SKILLS_FOLDER)
    return new Invalid({
      message: `${at} is not a folder of skills: name <workflows>/${SKILLS_FOLDER}.`,
      details: { causes: [{ reason: 'FieldValueInvalid', field: 'dir' }] },
    });
  if (where?.anywhere !== true && path.posix.dirname(at) !== MEMORY_WORKFLOWS)
    return new Invalid({
      message: `${at} is not your ${SKILLS_FOLDER}/ (${path.posix.join(MEMORY_WORKFLOWS, SKILLS_FOLDER)}): write it there, or pass { anywhere: true }.`,
      details: { causes: [{ reason: 'FieldValueInvalid', field: 'dir' }] },
    });
  return undefined;
}

/** `act`'s answer, or what it threw as a `WorkflowError`, an `Invalid`, in its words: the card reader's refusal, as the files word it. */
function asRefusal<A>(act: () => A) {
  try {
    return act();
  } catch (err) {
    throw new WorkflowError([{ reason: 'FieldValueInvalid', message: err instanceof Error ? err.message : String(err) }]);
  }
}

/**
 * The skills of the workflow folder `dir` and its places, as a start finds them, each root's names read by `namesIn`: the roots'
 * precedence decided by `lookedUp`, a name one repository holds in both places refused, and the package's own skills last.
 */
function foundIn(namesIn: (holder: string) => string[], dir: string, places: Places | undefined) {
  const roots = skillRootsOf(dir, places);
  const held = roots.map((root) =>
    root.paths === undefined
      ? new Map(
          namesIn(path.posix.join(root.root, SKILLS_FOLDER)).map(
            (name) => [name, path.posix.join(root.root, SKILLS_FOLDER, name)] as const,
          ),
        )
      : new Map<string, string>(),
  );
  const all = new Map<string, string | WorkflowError>();
  for (const name of new Set(held.flatMap((one) => [...one.keys()]))) {
    const looked = lookedUp(
      roots.map((root, at) => ({
        repo: root.repo,
        has: held[at]?.has(name) === true,
        library: root.library,
        volume: root.volume,
        dependency: root.paths !== undefined,
      })),
      addedIn(places ?? {}, 'skills', name),
    );
    if (looked.kind === 'none') continue;
    const at = held[looked.at]?.get(name) ?? '';
    const again = looked.kind === 'both' ? held[looked.again]?.get(name) : undefined;
    all.set(
      name,
      looked.kind === 'volumes'
        ? new WorkflowError([
            {
              reason: 'FieldValueDuplicate',
              message: `${name} is a skill of two volumes, and nothing says which: write ${name}@<volume> on the skills line.`,
            },
          ])
        : again === undefined
          ? at
          : new WorkflowError([
              {
                reason: 'FieldValueDuplicate',
                message: `${name} is a skill in both ${at} and ${again}, one repository's two places for skills: keep one of them.`,
              },
            ]),
    );
  }
  for (const [name, at] of packageSkillFolders())
    if (!all.has(name) && (typeof at !== 'string' || !isBuiltinSkill(at) || addedIn(places ?? {}, 'skills', name))) all.set(name, at);
  return {
    at: { get: (name) => (name.includes(':') || name.includes('@') ? undefined : all.get(name)) },
    all,
    looked: [...roots.map((root) => path.posix.join(root.root, SKILLS_FOLDER)), BUILTIN_SKILLS],
  } satisfies SkillsFound;
}

/**
 * The skill `name` of the folder of skills `at` read for its page from the text held, `undefined` where none is, and its other files
 * held.
 */
function pageOf(name: string, at: string, text: string | undefined, others: readonly SkillOther[]) {
  const file = path.posix.join(at, name, 'SKILL.md');
  if (text === undefined)
    return {
      entry: null,
      error: `${file} cannot be read: no skill is held there. Write it first, or name one that is.`,
      preload: false,
      cost: null,
      text: '',
      version: null,
    };
  const cost = skillTurnCost(name, text);
  const page = { preload: cost.preload, cost, text, version: versionOf(text, others) };
  try {
    return { entry: skillEntryOf(file, name, text), error: null, ...page };
  } catch (err) {
    return { entry: null, error: err instanceof Error ? err.message : String(err), ...page };
  }
}

/** A fresh Skill door over a map: no skill held. */
export function skillDoorMemory() {
  const held = new Map<string, string>();
  const othersHeld = new Map<string, readonly SkillOther[]>();
  const othersAt = (dir: string) => othersHeld.get(dir) ?? [];
  const namesIn = (holder: string) =>
    [...held.keys()]
      .filter((dir) => path.posix.dirname(dir) === holder)
      .map((dir) => path.posix.basename(dir))
      .sort();
  const layer: SkillLayer = {
    skills: {
      found: ({ dir, places }) => foundIn(namesIn, dir, places),
      list: (holder) => namesIn(holder),
      read: (name, at) => {
        const dir = path.posix.join(at, name);
        return pageOf(name, at, held.get(dir), othersAt(dir));
      },
      others: (name, at) => othersAt(path.posix.join(at, name)),
      there: (name, at) => {
        const dir = path.posix.join(at, name);
        const text = held.get(dir);
        return text === undefined ? { kind: 'none' } : { kind: 'held', version: versionOf(text, othersAt(dir)) };
      },
      write: (name, change, version, at, where) => {
        const placed = placeRefusal(at, where);
        if (placed) throw placed;
        const dir = path.posix.join(at, name);
        const file = path.posix.join(dir, 'SKILL.md');
        const was = held.get(where?.base === undefined ? dir : path.posix.join(where.base, name));
        if (!('body' in change) && (version === undefined || was === undefined))
          throw new Invalid({
            message: `${SKILLS_FOLDER}/${name} is a change of \`preload:\` alone, and there is no skill to change: write the whole skill to make it.`,
            details: { kind: 'Skill', name },
          });
        const text = asRefusal(() => ('body' in change ? renderSkill(change, was) : withPreload(file, was ?? '', change.preload)));
        const files = 'body' in change ? change.files : undefined;
        const written = ['SKILL.md', ...(files === undefined ? [] : sorted(files).map((file) => file.path))];
        if (where?.dryRun === true) return { dir, name, text, version: version ?? '', written };
        held.set(dir, text);
        if (files !== undefined) othersHeld.set(dir, sorted(files));
        return { dir, name, text, version: versionOf(text, othersAt(dir)), written };
      },
      copy: (name, from, to, where) => {
        const placed = placeRefusal(to, where);
        if (placed) throw placed;
        const source = held.get(path.posix.join(from, name));
        if (source === undefined)
          throw new NotFound({
            message: `${from} has no skill named ${name}: a skill is a folder holding a SKILL.md. Name one it holds.`,
            details: { kind: 'Skill', name },
          });
        asRefusal(() => skillEntryOf(path.posix.join(from, name, 'SKILL.md'), name, source));
        const dir = path.posix.join(to, name);
        if (held.has(dir) && where?.over === undefined)
          throw new AlreadyExists({
            message: `${SKILLS_FOLDER}/${name} is there already, in ${to}: give it as it is, or remove it first.`,
            details: { kind: 'Skill', name },
          });
        if (held.has(dir) && versionOf(held.get(dir) ?? '', othersAt(dir)) !== where?.over)
          throw new Conflict({
            message: `${SKILLS_FOLDER}/${name} changed since it was read, in ${to}: read it again, and copy over the version it holds now.`,
            details: { kind: 'Skill', name },
          });
        const others = othersAt(path.posix.join(from, name));
        if (where?.dryRun !== true) {
          held.set(dir, source);
          othersHeld.set(dir, others);
        }
        return { dir, name, written: ['SKILL.md', ...others.map((file) => file.path)] };
      },
      remove: (name, at) => {
        const dir = path.posix.join(at, name);
        held.delete(dir);
        othersHeld.delete(dir);
        return { dir, name };
      },
    },
  };
  return Layer.succeed(SkillDoor)(skillDoorOver(layer));
}
