/**
 * The Skill door: the one way a program reads and writes a skill — a folder of a folder of skills, `<skills>/<name>/SKILL.md` — an Effect
 * service, `SkillDoor`, whose methods take a skill's name as `SkillName` and answer an Effect failing with a refusal. Its pattern is the
 * Workflow door's (`src/door/door.store.ts`, `src/workflows/workflows.store.ts`).
 *
 * Two layers: the files (`skillFiles`, over `read.store.ts` and `skills.store.ts` at a store's root, so a skill is the very bytes today's
 * writer writes), and the memory stand-in (`skillDoorMemory`, `skill-memory.store.ts`), which a test gives its program. Both are built by
 * `skillDoorOver`, so each write is checked the one way on both, before the layer acts: the name as `SkillName.OnCreate` checks it, a
 * whole skill drafted through the model's `Skill` — a one-line description, required — and the other text files it gives, each at a path
 * inside its folder and given once (`skillFilesRefusal`), or `Invalid` names the check broken and nothing is written; then the write
 * judged against the version it was read at (`definitionVersionRefusal`), refused with the kind it chooses.
 * What stays the layer's: where a skill may be written (the store's `skills/`, or a repository's the store knows), a link, a change of
 * `preload:` alone where no skill is, the card reader's refusal of what a draft renders to, and a copy's source and target.
 *
 * A holder `list` reads is a place, not an entity: a plain path, refused `Invalid` where it is not absolute. `found` takes a workflow's
 * folder and its places, an object, so nothing of it is branded.
 *
 * The door's default is rooted (`rootedDoor`): the files at the store's root the program is given (`StoreRoot`), refused where it was
 * given none (`test/root-given.test.ts`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { Context, Effect, Layer } from 'effect';
import { nemiaWritesAt } from '../audit/ledger.store.ts';
import { knownIn } from '../folder/known.store.ts';
import { checked, doorOf, fromThrow, rootedDoor, type DoorOf } from '../door/door.store.ts';
import { Invalid, NotFound, refusalOf, type Refusal } from '../refusal/refusal.ts';
import { definitionVersionRefusal, type DefinitionThere, type SkillsFound } from '../agents/agents.ts';
import { Skill, SkillName } from '../agents/agents.model.ts';
import { skillFilesRefusal, type SkillDraft, type SkillOther } from './skills.ts';
import { skillsFor, skillVersion, type Places } from './read.store.ts';
import {
  copySkill,
  skillFolders,
  skillOthers,
  skillRead,
  skillText,
  skillThere,
  writeSkill,
  type SkillChange,
  type SkillCopied,
  type SkillRead,
  type SkillWritten,
} from './skills.store.ts';

/** One skill read for its page: its reading (`skillRead`), its SKILL.md as written (`text`, empty where none reads) and its version. */
export type SkillPage = SkillRead & { text: string; version: string | null };

/**
 * Where a write or a copy may go: the store's `skills/` or a repository's the store knows, or, with `anywhere`, any
 * `skills/`; for a copy, `over`, the version of the skill it replaces; and, under `dryRun`, every check is made and nothing is written.
 * `base` is the folder of skills a change reads the skill from where the place holds none yet: the version is judged there.
 */
export type SkillWhere = { readonly anywhere?: boolean; readonly over?: string; readonly dryRun?: boolean; readonly base?: string };

/**
 * A layer of the Skill door, as plain synchronous methods: the skills a workflow's agents are given, found where a start finds them
 * (`skillsFor`); the skills a folder of skills holds, by name; a skill of a folder of skills (`at`) read for its page, its other text
 * files at any depth by their path in its folder, sorted (none where no skill is), and what is there now (`DefinitionThere`); a skill
 * made or changed (`version` the one it was read at, none for a skill made), its other text files replaced whole where the change gives
 * them; a skill copied whole from one folder of skills into another, under its name; and a skill's folder removed whole, at the version
 * it was read at.
 */
export type SkillLayer = {
  readonly skills: {
    readonly found: (at: { readonly dir: string; readonly places?: Places }) => SkillsFound;
    readonly list: (holder: string) => readonly string[];
    readonly read: (name: string, at: string) => SkillPage;
    readonly others: (name: string, at: string) => readonly SkillOther[];
    readonly there: (name: string, at: string) => DefinitionThere;
    readonly write: (
      name: string,
      change: SkillChange,
      version: string | undefined,
      at: string,
      where?: SkillWhere,
    ) => SkillWritten | Effect.Effect<SkillWritten, Refusal>;
    readonly copy: (name: string, from: string, to: string, where?: SkillWhere) => SkillCopied | Effect.Effect<SkillCopied, Refusal>;
    readonly remove: (name: string, at: string) => SkillRemoved | Effect.Effect<SkillRemoved, Refusal>;
  };
};

/** A skill removed: its folder, gone whole. */
type SkillRemoved = { readonly dir: string; readonly name: string };

type Methods = DoorOf<SkillLayer, SkillName>['skills'];

/**
 * The Skill door's shape: each method of `SkillLayer` answering an Effect, a skill's name taken as `SkillName`; but `list`, which takes a
 * holder's plain path.
 */
export type SkillDoorShape = {
  readonly skills: Omit<Methods, 'list' | 'remove'> & {
    readonly list: (holder: string) => Effect.Effect<readonly string[], Refusal>;
    readonly remove: (name: string, at: string, version: string | undefined) => Effect.Effect<SkillRemoved, Refusal>;
  };
};

/** A skill's name a write or a copy is given, as `SkillName.OnCreate` checks it. */
const nameChecked = checked(SkillName.OnCreate, (name: unknown) => ({
  words: `the skill ${JSON.stringify(name)}`,
  kind: 'Skill',
  ...(typeof name === 'string' ? { name } : {}),
  field: 'metadata.name',
}));

/** The model's `Skill`, refused `Invalid` naming the invariant it breaks. */
const skillChecked = checked(Skill, (skill: { name: string }) => ({ words: `skills/${skill.name}`, kind: 'Skill', name: skill.name }));

/**
 * The skill `name` as the model holds it, from a whole draft: each value as `renderSkill` writes it — its description trimmed, its
 * instructions as given — so a draft one layer refuses the other refuses. Pure.
 * @param name The skill's name.
 * @param draft The whole draft, as the board's form gives it.
 */
const draftedSkill = (name: string, draft: SkillDraft) => ({
  name,
  ...(draft.title !== undefined && { title: draft.title }),
  description: draft.description == null ? '' : String(draft.description).trim(),
  ...(draft.tags !== undefined && { tags: draft.tags }),
  ...(draft.examples !== undefined && { examples: draft.examples }),
  preload: draft.preload ?? false,
  body: String(draft.body ?? ''),
});

/**
 * The door over `layer`: each method as `doorOf` makes it, each name and each write checked before the layer acts.
 * @param layer The layer the door's methods act on, once each name and write is checked.
 */
export function skillDoorOver(layer: SkillLayer) {
  const door = doorOf<SkillLayer, SkillName>(layer).skills;
  return {
    skills: {
      found: (at) => door.found(at),
      list: (holder) =>
        path.isAbsolute(holder)
          ? door.list(holder as SkillName)
          : Effect.fail(
              new Invalid({
                message: `${holder} is not absolute: name the folder of skills by its whole path.`,
                details: { causes: [{ reason: 'FieldValueInvalid', field: 'dir' }] },
              }),
            ),
      read: (name, at) => door.read(name, at),
      others: (name, at) => door.others(name, at),
      there: (name, at) => door.there(name, at),
      write: (name, change, version, at, where) =>
        Effect.gen(function* () {
          yield* nameChecked(name);
          const named = { ...change, name };
          if ('body' in named) {
            yield* skillChecked(draftedSkill(name, named));
            const files = skillFilesRefusal(named.files);
            if (files !== undefined)
              return yield* Effect.fail(
                new Invalid({
                  message: `skills/${name}: ${files}`,
                  details: { kind: 'Skill', name, causes: [{ reason: 'FieldValueInvalid', field: 'files' }] },
                }),
              );
          }
          const refused = definitionVersionRefusal('skill', name, 'write', yield* door.there(name, where?.base ?? at), version);
          if (refused !== null)
            return yield* Effect.fail(refusalOf(refused.kind, { message: refused.message, details: { kind: 'Skill', name } }));
          return yield* door.write(name, named, version, at, where);
        }),
      copy: (name, from, to, where) => Effect.andThen(nameChecked(name), door.copy(name, from, to, where)),
      remove: (asked, at, version) =>
        Effect.gen(function* () {
          yield* nameChecked(asked);
          const name = SkillName.read(asked);
          const there = yield* door.there(name, at);
          if (there.kind === 'none')
            return yield* Effect.fail(
              new NotFound({
                message: `No skill ${name} in ${at}: list the skills there, and remove one it holds.`,
                details: { kind: 'Skill', name },
              }),
            );
          const refused = definitionVersionRefusal('skill', name, 'remove', there, version);
          if (refused !== null)
            return yield* Effect.fail(refusalOf(refused.kind, { message: refused.message, details: { kind: 'Skill', name } }));
          return yield* door.remove(name, at);
        }),
    },
  } satisfies SkillDoorShape as SkillDoorShape;
}

/**
 * The files of the store `home`, as a layer of the door: today's skill folders, read and written by the skills' own functions.
 * @param home The store's root.
 */
export function skillFiles(home: string) {
  return {
    skills: {
      found: ({ dir, places }) => skillsFor(dir, places),
      list: (holder) => skillFolders(holder),
      read: (name, at) => {
        const dir = path.join(at, name);
        return { ...skillRead(name, dir), text: skillText(dir), version: skillVersion(dir) };
      },
      others: (name, at) => skillOthers(path.join(at, name)),
      there: (name, at) => skillThere(path.join(at, name)),
      write: (name, change, version, at, where) => {
        const written = Effect.flatMap(knownIn(home), (known) =>
          fromThrow(() =>
            writeSkill(
              home,
              at,
              { ...change, name },
              {
                version: version ?? null,
                anywhere: where?.anywhere,
                known,
                ...(where?.dryRun === true && { dryRun: true }),
                ...(where?.base !== undefined && { base: where.base }),
              },
            ),
          ),
        );
        return where?.dryRun === true ? written : nemiaWritesAt(home, at, written);
      },
      copy: (name, from, to, where) => {
        const copied = Effect.flatMap(knownIn(home), (known) =>
          fromThrow(() =>
            copySkill(home, from, to, name, {
              known,
              ...(where?.anywhere !== undefined && { anywhere: where.anywhere }),
              ...(where?.over !== undefined && { over: where.over }),
              ...(where?.dryRun === true && { dryRun: true }),
            }),
          ),
        );
        return where?.dryRun === true ? copied : nemiaWritesAt(home, to, copied);
      },
      remove: (name, at) =>
        nemiaWritesAt(
          home,
          at,
          fromThrow(() => {
            const dir = path.join(at, name);
            fs.rmSync(dir, { recursive: true, force: true });
            return { dir, name };
          }),
        ),
    },
  } satisfies SkillLayer;
}

/**
 * The Skill door, as the service a program yields: a reference whose default is rooted (`rootedDoor`) — the door over the files at the
 * store's root the program is given, refused `Invalid` where it was given none — so a handler that yields it is run where its program is
 * composed with `StoreRoot` (`storeConfigLayer`, `src/config/root.store.ts`), and a test gives `skillDoorMemory()` with no root at all.
 */
export const SkillDoor = Context.Reference<SkillDoorShape>('agent-orchestrator/SkillDoor', {
  defaultValue: () => rootedDoor((root) => skillDoorOver(skillFiles(root)), 'Skill door'),
});

/**
 * The Skill door over the files of the store `root`, as a layer: for a program that names its root by the door.
 * @param root The store's root.
 */
export const skillDoorFiles = (root: string) => Layer.succeed(SkillDoor)(skillDoorOver(skillFiles(root)));
