/**
 * The skill library as entries of the command table, each through the Skill door (`SkillDoor`, run at the store's root (`StoreRoot`) the
 * handler is given): the skill folders the board lists, each read (`SKILLS_LIST`), and one skill read for its page with its other text
 * files (`SKILLS_READ`), on the api alone; and a skill of yours written from its SKILL.md or form, or copied from Nemia's builtin skills
 * (`SKILLS_WRITE`), its words the client's (`objects`' `COMMAND_WORDS`), served through the api. The api resolves which folders a read
 * names, guards each write, and words the board's answer around what each entry answers.
 */
import path from 'node:path';
import { Effect, Schema } from 'effect';
import { tried } from '../runtime-client.ts';
import { Invalid } from '../refusal/refusal.ts';
import type { Handled } from '../command/entry.verb.ts';
import { yoursOrRefused } from '../yours/yours.ts';
import { templatedOf } from '../factory/door/factories.store.ts';
import {
  definitionDoorSaid,
  definitionJudged,
  definitionRevisionNow,
  definitionsSwept,
} from '../definition-index/definition-index.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { SkillName } from '../agents/agents.model.ts';
import { SkillDoor, type SkillPage } from './skill-door.store.ts';
import type { SkillChange, SkillCopied, SkillRead, SkillWritten } from './skills.store.ts';
import type { SkillOther } from './skills.ts';

export type { SkillPage } from './skill-door.store.ts';

/** What `skills`' handler takes: the skill folders to read. */
export const SkillsInput = Schema.Struct({ skills: Schema.optionalKey(Schema.Array(Schema.String)) });
export type SkillsInput = typeof SkillsInput.Type;

/** Each skill folder `skills` names read now through the door (the skill named by its folder), by folder. */
export const SKILLS_LIST: Handled<Record<string, SkillRead>, SkillsInput> = {
  input: SkillsInput,
  handler: ({ skills: dirs = [] }) =>
    Effect.gen(function* () {
      const door = yield* SkillDoor;
      const reads = yield* Effect.forEach(dirs, (dir) =>
        Effect.map(
          door.skills.read(SkillName.read(path.basename(dir)), path.dirname(dir)),
          ({ text: _text, version: _version, ...read }) => [dir, read] as const,
        ),
      );
      return Object.fromEntries(reads);
    }),
};

/**
 * What `skills show`'s handler takes: the skill's name, its folder as the api resolved it, and the namespace its revision is read in, the
 * library's where none is given. A caller that already holds the revision (a listing numbers every skill from one read) hands it as
 * `version`, which is answered as it is.
 */
export const SkillShowInput = Schema.Struct({
  name: Schema.String,
  dir: Schema.String,
  namespace: Schema.optionalKey(Schema.String),
  version: Schema.optionalKey(Schema.String),
});
export type SkillShowInput = typeof SkillShowInput.Type;

/** One skill read for its page (`SkillPage`), and the other text files of its folder (`files`, by path, sorted; none where it has none). */
export type SkillShown = SkillPage & { readonly files: readonly SkillOther[] };

/**
 * The skill `name` whose folder is `dir`, as the api resolved it in the place `from`, read for its page (`SkillPage`) through the door,
 * in the folder of skills `dir` is in, with its other text files (`files`). Its `version` is its revision in `namespace`, the library's
 * where none is given, the number a reading of it carries as `resourceVersion`.
 */
export const SKILLS_READ: Handled<SkillShown, SkillShowInput> = {
  input: SkillShowInput,
  handler: ({ name, dir, namespace, version: held }) =>
    Effect.gen(function* () {
      const door = yield* SkillDoor;
      const page = yield* door.skills.read(SkillName.read(name), path.dirname(dir));
      const version = held ?? String(yield* definitionRevisionNow('Skill', namespace, name));
      return { ...page, version, files: yield* door.skills.others(SkillName.read(name), path.dirname(dir)) };
    }),
};

/**
 * A skill of yours written into your library (`yourSkillsDir`) through the door: copied whole from the folder of builtin skills
 * (`builtin`) under the name `copy`, or else written from its change (`change`, as JSON text, which the command line reads off `--file`)
 * at the `version` it was read at, none for a skill made. Written to the tree of the factory `--factory` names for the place
 * `factory`. Refused, as `Invalid`, for a place but those two (`yoursOrRefused`).
 */
/** A skill's change as the writer hands it, read by the command line off its SKILL.md and built by the api from the Skill's spec. */
const SkillChangeValue = Schema.declare(
  (u: unknown): u is SkillChange => typeof u === 'object' && u !== null && typeof (u as { name?: unknown }).name === 'string',
);

/**
 * What `nemia apply -f skill.yaml`'s handler takes: the place it writes (`from`, `yours` or `factory`, and the `factory` whose
 * tree), the skill's
 * name on the path where it changes one (`name`), the `version` it was read at (the `resourceVersion` the skill was served at), and
 * either its `change` or the builtin skill to `copy`
 * from the folder of builtin skills (`builtin`). With `dryRun` every check is made and nothing is written; `base` is the folder of skills a
 * change reads the skill from where the library holds none yet (a builtin not copied).
 */
export const SkillWriteInput = Schema.Struct({
  from: Schema.String,
  name: Schema.optionalKey(Schema.String),
  factory: Schema.optionalKey(Schema.String),
  version: Schema.optionalKey(Schema.String),
  change: Schema.optionalKey(SkillChangeValue),
  copy: Schema.optionalKey(Schema.String),
  builtin: Schema.optionalKey(Schema.String),
  dryRun: Schema.optionalKey(Schema.Boolean),
  base: Schema.optionalKey(Schema.String),
});
export type SkillWriteInput = typeof SkillWriteInput.Type;

/** What the door is given to judge a write or a copy and write nothing: none where it is to write. */
const judgedOnly = (dryRun: boolean | undefined, base?: string) =>
  dryRun === true ? { dryRun: true, ...(base !== undefined && { base }) } : undefined;

/** The index swept once a write has changed a definition, unless it only judged. */
const sweptUnless = (dryRun: boolean | undefined) => (dryRun === true ? Effect.void : definitionsSwept());

export const SKILLS_WRITE: Handled<SkillWritten | SkillCopied, SkillWriteInput> = {
  input: SkillWriteInput,
  handler: ({ from, name, factory, version, change, copy, builtin = '', dryRun, base }) =>
    Effect.gen(function* () {
      const root = yield* StoreRoot;
      const tree = from === 'factory' && factory !== undefined ? (yield* templatedOf(factory, 'nemia apply -f skill.yaml')).tree : '';
      const library = yield* tried(() =>
        yoursOrRefused('nemia apply -f skill.yaml', 'skills', from, name ?? null, '', root, { factory, treeOf: () => tree }),
      );
      const door = yield* SkillDoor;
      if (copy !== undefined) {
        const copied = yield* door.skills.copy(SkillName.read(copy), builtin, library, judgedOnly(dryRun));
        yield* sweptUnless(dryRun);
        return copied;
      }
      if (change === undefined)
        return yield* Effect.fail(
          new Invalid({
            message: 'nemia apply -f skill.yaml the skill to write, its SKILL.md: nemia apply -f skill.yaml.',
            details: { kind: 'Skill', causes: [{ reason: 'FieldValueRequired', field: 'spec' }] },
          }),
        );
      const judged = SkillName.read(name ?? change.name);
      const there = yield* door.skills.there(SkillName.read(change.name), base ?? library);
      const namespace = from === 'factory' ? factory : undefined;
      if (there.kind === 'held') yield* definitionJudged('Skill', namespace, judged, version, 'write');
      const held = version === undefined ? undefined : there.kind === 'held' ? there.version : version;
      const written = yield* definitionDoorSaid(
        'Skill',
        namespace,
        judged,
        there,
        door.skills.write(SkillName.read(change.name), change, held, library, judgedOnly(dryRun, base)),
      );
      if (dryRun === true) return { ...written, version: version ?? '' };
      yield* definitionsSwept();
      return { ...written, version: String(yield* definitionRevisionNow('Skill', namespace, SkillName.read(change.name))) };
    }),
};

/**
 * The library's skill `name` removed from the folder of skills `library`, at the `version` it was read at where one is given: judged
 * against the revision it stands at now (`definitionJudged`), and the index swept once it is gone.
 * @param library The folder of skills the skill is removed from.
 * @param name The skill's name.
 * @param version The `resourceVersion` the skill was read at, none to remove it unseen.
 */
export const skillRemoved = Effect.fn('skillRemoved')(function* (library: string, name: string, version: string | undefined) {
  const door = yield* SkillDoor;
  const there = yield* door.skills.there(SkillName.read(name), library);
  if (there.kind === 'held') yield* definitionJudged('Skill', undefined, name, version, 'remove');
  const held = version === undefined ? undefined : there.kind === 'held' ? there.version : version;
  yield* definitionDoorSaid('Skill', undefined, name, there, door.skills.remove(SkillName.read(name), library, held));
  yield* definitionsSwept();
});
