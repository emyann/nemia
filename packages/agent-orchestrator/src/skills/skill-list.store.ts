/**
 * A factory's list of the skills it uses on disk: `$WF_ROOT/factories/<name>/skills.json`, a per-factory folder file, as `library.json` is,
 * legal for `default` too, read and written whole. It holds only what someone chose, one entry for each row the factory remembers
 * (`{ gets, repository? }`): the skills of the factory's folders are found when the list is read, and a library or Nemia's own skill is
 * in it once added. Absent, the list holds no row.
 *
 * Every function takes the store's root first, as a required `home: string`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Schema } from 'effect';
import { SKILL_GETS, type SkillGets } from 'objects';
import { fileReads } from '../file-reads/file-reads.store.ts';
import { factoryNameRefusal } from '../factory/factory.ts';
import { Invalid } from '../refusal/refusal.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';
import { readJson } from '../record/record.store.ts';
import { SKILLS_FOLDER } from '../step/step.ts';
import { BUILTIN_SKILLS } from './read.store.ts';

/** The rest a newer tick may write beside the keys this one names, kept on a write. */
const REST = [Schema.Record(Schema.String, Schema.Unknown)] as const;

/** One row as the file holds it. */
const RowSchema = Schema.StructWithRest(
  Schema.Struct({ gets: Schema.Literals(SKILL_GETS), repository: Schema.optionalKey(Schema.String) }),
  [...REST],
);

/** A factory's list as the file holds it. */
const ListSchema = Schema.StructWithRest(Schema.Struct({ skills: Schema.Record(Schema.String, RowSchema) }), [...REST]);

/** What a factory remembers of one skill: who gets it, and the repository it is given to where it is given to one. */
export type SkillChoice = { readonly gets: SkillGets; readonly repository?: string };

/** A factory's list: the row of each skill it remembers, by the skill's name. */
export type SkillList = Readonly<Record<string, SkillChoice>>;

/**
 * The file the factory `name`'s list is kept in, under the store `home`. Refused (`Invalid`): a name that is no factory's.
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 */
export function skillListFile(home: string, name: string) {
  const bad = factoryNameRefusal(name);
  if (bad) throw new Invalid({ message: bad, details: { kind: 'Factory', name } });
  return path.join(home, 'factories', name, 'skills.json');
}

/**
 * When the factory `name`'s list was last written, as the ISO time of its file, or the epoch where it has none.
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 */
export const skillListStamp = (home: string, name: string) =>
  (fileReads.statSync(skillListFile(home, name), { throwIfNoEntry: false })?.mtime ?? new Date(0)).toISOString();

/**
 * The factory `name`'s list, `undefined` where it has no file. Refused (`Invalid`), naming the file and the fix, where the file does not
 * read.
 * @param home The store's root.
 * @param name The factory's name.
 */
export function readSkillListFile(home: string, name: string) {
  const file = skillListFile(home, name);
  const read = readJson(file, ListSchema, "remove it, and the next start of the daemon writes the factory's list again from what it uses");
  if (read === undefined) return undefined;
  return Object.fromEntries(
    Object.entries(read.skills).map(([skill, { gets, repository }]) => [skill, { gets, ...(repository !== undefined && { repository }) }]),
  ) satisfies SkillList;
}

/**
 * The factory `name`'s list, `{}` where it has no file.
 * @param home The store's root.
 * @param name The factory's name.
 */
export const readSkillList = (home: string, name: string) => readSkillListFile(home, name) ?? {};

/**
 * Writes the factory `name`'s list whole, keeping every other key the file held; an empty list is written, not removed.
 * @param home The store's root.
 * @param name The factory's name.
 * @param list Every row of the factory.
 */
export function writeSkillList(home: string, name: string, list: SkillList) {
  const file = skillListFile(home, name);
  let kept: Record<string, unknown> = {};
  try {
    const { skills: _gone, ...rest } = readJson(file, ListSchema, '') ?? { skills: {} };
    kept = rest;
  } catch {
    kept = {};
  }
  const skills = Object.fromEntries(Object.entries(list).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeWhole(file, `${JSON.stringify({ ...kept, skills })}\n`);
}

/**
 * Whether the library holds a skill of `name`: the person's (`user`), a builtin of Nemia's own, or none.
 * @param home The store's root.
 * @param name The skill's name.
 */
export function librarySkillOrigin(home: string, name: string) {
  const holds = (dir: string) => fileReads.statSync(path.join(dir, name, 'SKILL.md'), { throwIfNoEntry: false })?.isFile() === true;
  if (holds(path.join(home, 'workflows', SKILLS_FOLDER))) return 'user' as const;
  return holds(BUILTIN_SKILLS) ? ('builtin' as const) : undefined;
}

/**
 * Takes the skills a factory's record turned off (`skillOverrides`, which a factory no longer has) into its list as rows that only a step
 * or an agent that names them gets, keeping each row the list holds: what the record held reads the same, since a skill turned off was
 * offered to no session.
 * @param home The store's root.
 * @param name The factory's name.
 * @param skills The names the record turned off.
 */
export function skillOverridesFolded(home: string, name: string, skills: readonly string[]) {
  const list = readSkillList(home, name);
  const added = skills.filter((skill) => list[skill] === undefined);
  if (added.length)
    writeSkillList(home, name, { ...list, ...Object.fromEntries(added.map((skill) => [skill, { gets: 'named' as const }])) });
}

/**
 * The factory `name`'s row of `skill` written: who gets it, and the repository it is given to where it is given to one. The list's other
 * rows are kept. With `dryRun` nothing is written, and the answer is the list as it would be written.
 * @param home The store's root.
 * @param name The factory's name.
 * @param skill The skill's name.
 * @param choice Who gets it.
 */
export function putSkillUse(home: string, name: string, skill: string, choice: SkillChoice, { dryRun = false }: { dryRun?: boolean } = {}) {
  const list = { ...readSkillList(home, name), [skill]: choice };
  if (!dryRun) writeSkillList(home, name, list);
  return list;
}

/**
 * The factory `name`'s row of `skill` forgotten, the list's other rows kept.
 * @param home The store's root.
 * @param name The factory's name.
 * @param skill The skill's name.
 */
export function dropSkillUse(home: string, name: string, skill: string) {
  const { [skill]: _gone, ...rest } = readSkillList(home, name);
  writeSkillList(home, name, rest);
}
