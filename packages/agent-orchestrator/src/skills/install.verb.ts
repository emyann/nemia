/**
 * A skill installed from its source, pinned, and updated on the person's word, as entries of the command table: `SKILLS_INSTALL` fetches
 * the repository's commit through the git place (`snapshot`), finds the skill's folder in it, and copies the folder whole into the store's
 * library through the Skill door, keeping its files that are not text and its scripts' modes; `SKILLS_UPDATE` fetches the commit the
 * pin's ref names now and judges, on digests alone (`skillUpdateOf`), what an update does. The library's lock (`skills-lock.json`) holds
 * each pin. The api resolves nothing here: it hands the source as typed, and words the answer.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Schema } from 'effect';
import { SKILL_UPDATE_KINDS, SKILLS_ADD_WORDS, SKILLS_UPDATE_WORDS } from 'objects';
import { tried } from '../runtime-client.ts';
import { AlreadyExists, Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import type { Served } from '../command/entry.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { definitionsSwept } from '../definition-index/definition-index.store.ts';
import { installedSkills, recordInstall, type SkillInstall } from '../library/library.store.ts';
import { yourSkillsDir } from '../yours/yours.ts';
import { skillNameRefusal } from '../agents/agents.ts';
import { SkillName } from '../agents/agents.model.ts';
import { catalogOfInstall } from './catalog/catalog.ts';
import { catalogsHeld, type CatalogHeld } from './catalog.verb.ts';
import { SkillDoor } from './skill-door.store.ts';
import { GITHUB, inWork, snapshotted, sourceTypeOf } from './snapshot.store.ts';
import type { SkillCopied } from './skills.store.ts';
import { filesChanged, skillFolderIn, skillUpdateOf, sourceRead, type FilesChanged } from './install/install.ts';
import { filesOf, installDigest, keyOf, skillFoldersIn, stagedSkill, type StagedSkill } from './install.store.ts';

/**
 * What `skills add`'s handler takes: the source as typed, the skill's name where the source holds several, and the ref where
 * it is not the default branch's.
 */
export const SkillInstallInput = Schema.Struct({
  source: Schema.String,
  skill: Schema.optionalKey(Schema.String),
  ref: Schema.optionalKey(Schema.String),
  dryRun: Schema.optionalKey(Schema.Boolean),
  commit: Schema.optionalKey(Schema.String),
});
export type SkillInstallInput = typeof SkillInstallInput.Type;

/** What an install answers: the skill's folder as copied, and what the lock pins of it. */
export type SkillInstalled = SkillCopied & { readonly install: SkillInstall };

/** What a dry run of an install answers: the skill's name and description, and what the lock would pin of it. */
export type SkillPlanned = {
  readonly name: string;
  readonly description: string | null;
  readonly installed: ReturnType<typeof installedOfPin>;
};

/**
 * A skill installed from a source into the store's library: the source read (`sourceRead`), its commit fetched, the skill's folder found
 * in it (`skillFolderIn`) and copied whole under its name, and the pin written to the lock. Refused, as `Invalid`, for a
 * source that is none, a `skill` other than the one its page names, or a fetch the place refused; as `AlreadyExists`, naming `nemia skills update`, for a name the library holds, and `Conflict` for a
 * `commit` the ref no longer names. With `dryRun` every check runs and nothing is written: it answers what the lock would pin
 * (`SkillPlanned`).
 */
export const SKILLS_INSTALL: Served<SkillInstalled | SkillPlanned, SkillInstallInput> = {
  ...SKILLS_ADD_WORDS,
  input: SkillInstallInput,
  handler: ({ source, skill, ref, dryRun = false, commit }) =>
    Effect.gen(function* () {
      const root = yield* StoreRoot;
      const read = sourceRead(source);
      if (read.kind === 'refused')
        return yield* Effect.fail(
          new Invalid({ message: read.message, details: { kind: 'Skill', causes: [{ reason: 'FieldValueInvalid', field: 'source' }] } }),
        );
      if (read.skill !== null && skill !== undefined && skill !== read.skill)
        return yield* Effect.fail(
          new Invalid({
            message: `${source} is the page of ${read.skill}, and --skill names ${skill}: give the page alone, or the repository (${read.url}) with --skill ${skill}.`,
            details: { kind: 'Skill', causes: [{ reason: 'FieldValueInvalid', field: 'skill' }] },
          }),
        );
      return yield* inWork(root, (work) =>
        Effect.gen(function* () {
          const tree = path.join(work, 'tree');
          const fetched = yield* snapshotted(read.url, ref ?? read.ref, tree, { kind: 'Skill' });
          if (commit !== undefined && commit !== fetched.commit)
            return yield* Effect.fail(
              new Conflict({
                message: `${source} is at ${fetched.commit} now, not the ${commit} you looked at: look again, and install the commit you are shown.`,
                details: { kind: 'Skill', causes: [{ reason: 'FieldValueInvalid', field: 'commit' }] },
              }),
            );
          const found = skillFolderIn(skillFoldersIn(tree), { path: read.path, skill: read.skill ?? skill ?? null });
          if (found.kind === 'refused')
            return yield* Effect.fail(
              new Invalid({
                message: found.message,
                details: { kind: 'Skill', causes: [{ reason: 'FieldValueInvalid', field: 'skill' }] },
              }),
            );
          const name = found.folder.name;
          const bad = skillNameRefusal(name);
          if (bad !== undefined)
            return yield* Effect.fail(
              new Invalid({
                message: `${bad} Its SKILL.md names it so: fix its name: line, or install another skill.`,
                details: { kind: 'Skill', name },
              }),
            );
          const staged = yield* tried(() => stagedSkill(tree, found.folder, name, path.join(work, 'stage')));
          const library = yourSkillsDir(root);
          const there = yield* (yield* SkillDoor).skills.there(SkillName.read(name), library);
          if (there.kind !== 'none')
            return yield* Effect.fail(
              new AlreadyExists({
                message: `Your library holds a skill named ${name} already: update it with nemia skills update ${name}, or remove it first.`,
                details: { kind: 'Skill', name },
              }),
            );
          const install = pinOf(read.url, fetched, found.folder.path, staged);
          if (dryRun)
            return {
              name,
              description: keyOf(path.join(staged.dir, 'SKILL.md'), 'description'),
              installed: installedOfPin(install, false, yield* catalogsHeld),
            } satisfies SkillPlanned;
          const copied = yield* (yield* SkillDoor).skills.copy(SkillName.read(name), path.join(work, 'stage'), yourSkillsDir(root));
          yield* tried(() => recordInstall(root, name, install));
          yield* definitionsSwept();
          return { ...copied, install };
        }),
      );
    }),
};

/** What the lock pins of a skill installed from `url`, fetched as `fetched`, whose folder is `folder` in the repository. */
const pinOf = (url: string, fetched: { commit: string; ref: string }, folder: string, staged: StagedSkill) =>
  ({
    source: url.startsWith(GITHUB) ? url.slice(GITHUB.length) : url,
    sourceType: sourceTypeOf(url),
    sourceUrl: url,
    ref: fetched.ref,
    commit: fetched.commit,
    skillPath: folder === '' ? 'SKILL.md' : `${folder}/SKILL.md`,
    computedHash: staged.digest,
    license: staged.license,
    files: staged.files,
  }) satisfies SkillInstall;

/**
 * What `skills update`'s handler takes: the installed skill, whether an edit made in the library may be written over, and
 * whether to judge alone.
 */
export const SkillUpdateInput = Schema.Struct({
  name: Schema.String,
  discardEdits: Schema.optionalKey(Schema.Boolean),
  dryRun: Schema.optionalKey(Schema.Boolean),
});
export type SkillUpdateInput = typeof SkillUpdateInput.Type;

/**
 * What an update answers: what it did (or, on a dry run, would do), the commits it moves between, the files it changes, and
 * those edited in the library.
 */
export type SkillUpdated = {
  readonly name: string;
  readonly kind: (typeof SKILL_UPDATE_KINDS)[number];
  readonly from: string;
  readonly to: string;
  readonly changed: FilesChanged;
  readonly edited: readonly string[];
};

/** The paths of a `FilesChanged`, each once. */
const pathsOf = ({ added, removed, changed }: FilesChanged) => [...new Set([...added, ...removed, ...changed])].sort();

/**
 * The pin of the skill `name` an update reads, or why there is none: a name the library refuses, a skill not installed from a source, or
 * one a plugin installed, which a plugin updates whole.
 * @param root The store's root.
 * @param name The skill's name.
 */
const pinnedSkill = (root: string, name: string) =>
  Effect.gen(function* () {
    const bad = skillNameRefusal(name);
    if (bad !== undefined) return yield* Effect.fail(new Invalid({ message: bad, details: { kind: 'Skill', name } }));
    const pin = installedSkills(root)[name];
    if (pin === undefined)
      return yield* Effect.fail(
        new NotFound({
          message: `${name} was not installed from a source: install it with nemia skills add <source>, or update only a skill that was installed that way.`,
          details: { kind: 'Skill', name },
        }),
      );
    if (pin.plugin !== undefined)
      return yield* Effect.fail(
        new Invalid({
          message: `${name} was installed by the plugin ${pin.plugin}, and a plugin is updated whole: nemia plugins update ${pin.plugin}.`,
          details: { kind: 'Skill', name },
        }),
      );
    return pin;
  });

/**
 * An installed skill updated to the commit its ref names now, or, with `dryRun`, judged and nothing written. A skill edited in the library
 * is refused as `Conflict`, naming each edited file and `--discard-edits`; one gone from the library, or from its source, as `NotFound`.
 */
export const SKILLS_UPDATE: Served<SkillUpdated, SkillUpdateInput> = {
  ...SKILLS_UPDATE_WORDS,
  input: SkillUpdateInput,
  handler: ({ name, discardEdits = false, dryRun = false }) =>
    Effect.gen(function* () {
      const root = yield* StoreRoot;
      const pin = yield* pinnedSkill(root, name);
      const library = yourSkillsDir(root);
      const dir = path.join(library, name);
      const localFiles = fs.lstatSync(path.join(dir, 'SKILL.md'), { throwIfNoEntry: false }) ? filesOf(dir) : null;
      const held = yield* (yield* SkillDoor).skills.there(SkillName.read(name), library);
      return yield* inWork(root, (work) =>
        Effect.gen(function* () {
          const tree = path.join(work, 'tree');
          const fetched = yield* snapshotted(pin.sourceUrl, pin.ref, tree, { kind: 'Skill', name });
          const folder = pin.skillPath.slice(0, Math.max(pin.skillPath.length - 'SKILL.md'.length - 1, 0));
          const there = skillFoldersIn(tree).find((f) => f.path === folder);
          const staged = there === undefined ? null : yield* tried(() => stagedSkill(tree, there, name, path.join(work, 'stage')));
          const kind = skillUpdateOf({
            pinned: { commit: pin.commit, digest: pin.computedHash },
            local: localFiles === null ? null : installDigest(localFiles),
            fetched: staged === null ? null : { commit: fetched.commit, digest: staged.digest },
            discard: discardEdits,
          });
          const edited = localFiles === null ? [] : pathsOf(filesChanged(pin.files, localFiles));
          const none: FilesChanged = { added: [], removed: [], changed: [] };
          const changed = staged !== null && localFiles !== null && kind === 'updated' ? filesChanged(localFiles, staged.files) : none;
          const answer = { name, kind, from: pin.commit, to: fetched.commit, changed, edited } satisfies SkillUpdated;
          if (dryRun || kind === 'current') return answer;
          if (kind === 'edited')
            return yield* Effect.fail(
              new Conflict({
                message: `${name} was edited in your library (${edited.join(', ')}), and an update would write over it. Keep your edit, or update it all the same with nemia skills update ${name} --discard-edits.`,
                details: { kind: 'Skill', name },
              }),
            );
          if (kind === 'missing')
            return yield* Effect.fail(
              new NotFound({
                message: `${name} is no longer in your library: install it again with nemia skills add ${pin.source} --skill ${name}.`,
                details: { kind: 'Skill', name },
              }),
            );
          if (kind === 'gone' || staged === null)
            return yield* Effect.fail(
              new NotFound({
                message: `${name} is gone from ${pin.source} at ${pin.ref}, and its folder is kept as it is: nothing is updated.`,
                details: { kind: 'Skill', name },
              }),
            );
          if (kind === 'updated') {
            yield* (yield* SkillDoor).skills.copy(SkillName.read(name), path.join(work, 'stage'), library, {
              over: held.kind === 'held' ? held.version : undefined,
            });
          }
          yield* tried(() =>
            recordInstall(root, name, {
              ...pin,
              commit: fetched.commit,
              computedHash: staged.digest,
              license: staged.license,
              files: staged.files,
            }),
          );
          yield* definitionsSwept();
          return answer;
        }),
      );
    }),
};

/**
 * What the lock pins of the library's skill `name`, as the board shows it, and whether the folder in the library differs from what was
 * installed; undefined for a skill the lock does not name.
 * @param home The store's root.
 * @param name The skill's name.
 * @param catalogs The catalogs held, whose repository an installed skill is matched against.
 */
export function installedOf(home: string, name: string, catalogs: readonly CatalogHeld[]) {
  const pin = installedSkills(home)[name];
  if (pin === undefined) return undefined;
  const dir = path.join(yourSkillsDir(home), name);
  const edited = !fs.lstatSync(path.join(dir, 'SKILL.md'), { throwIfNoEntry: false }) || installDigest(filesOf(dir)) !== pin.computedHash;
  return installedOfPin(pin, edited, catalogs);
}

/**
 * What a pin says of a skill, as the board shows it: the same facts a Skill's `status.installed` holds and a dry run's plan shows.
 * @param pin What the lock pins (or would pin) of the skill.
 * @param edited Whether the folder in the library differs from what was installed.
 * @param catalogs The catalogs held, whose repository the pin is matched against.
 */
export function installedOfPin(pin: SkillInstall, edited: boolean, catalogs: readonly CatalogHeld[]) {
  const from =
    pin.plugin === undefined
      ? catalogOfInstall(pin.sourceUrl, catalogs)
      : (catalogs.find((catalog) => catalog.name === pin.plugin?.slice(pin.plugin.lastIndexOf('@') + 1)) ?? null);
  return {
    source: pin.source,
    sourceType: pin.sourceType,
    url: pin.sourceUrl,
    ref: pin.ref,
    commit: pin.commit,
    path: pin.skillPath,
    license: pin.license,
    digest: pin.computedHash,
    edited,
    ...(pin.plugin === undefined ? {} : { plugin: pin.plugin }),
    ...(from === null ? {} : { catalog: { name: from.name, trust: from.trust } }),
  };
}
