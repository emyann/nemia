/**
 * The name of a skill as a `skills:` line gives it, an agent's or a step's: a bare name, the skill of a folder of skills the load looks
 * in, or `folder:name`, the skill `name` of the repository's folder `folder`, read from that folder's own skills because the line says
 * so. Pure: what each form is, never where it is read (`skillsFor` in `skills/read.store.ts`).
 */

/** A skill's name: the folder it is, in `skills/`, lowercase words joined by dashes, as a harness names one. */
export const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * A folder of the repository as a `skills:` line names it: its path from the repository's root, segments joined by `/`, each of letters,
 * digits, `.`, `_` and `-` and starting with none of `.` and `-` — so no empty or hidden segment, no `..`, no slash at either end.
 */
const SKILL_FOLDER = /^[A-Za-z0-9_][A-Za-z0-9._-]*(?:\/[A-Za-z0-9_][A-Za-z0-9._-]*)*$/;

/**
 * A skill a `skills:` line gives: its own name, the repository's folder it is read from where the line names one, and the volume of the
 * factory it is read from where the line names one (`name@volume`).
 */
export type GivenSkill = { name: string; folder?: string; volume?: string };

/**
 * The entry `written` of a `skills:` line as the skill it gives: `{ name }` for a bare name (`SKILL_NAME`), `{ folder, name }` for
 * `folder:name` (`SKILL_FOLDER`, one `:`), `{ name, volume }` for `name@volume` (a volume's name is spelled as a skill's), and nothing for
 * any other text.
 * @param written One entry of a `skills:` line, as written.
 */
export function givenSkillOf(written: string) {
  if (written.includes('@')) {
    const [name = '', volume = '', ...rest] = written.split('@');
    return !rest.length && SKILL_NAME.test(name) && SKILL_NAME.test(volume) ? { name, volume } : undefined;
  }
  const [first = '', second, ...more] = written.split(':');
  if (more.length) return undefined;
  if (second === undefined) return SKILL_NAME.test(first) ? { name: first } : undefined;
  return SKILL_FOLDER.test(first) && SKILL_NAME.test(second) ? { folder: first, name: second } : undefined;
}

/**
 * The bare name of a given skill, as a session loads it and its copy is filed: the text after the last `:` of `written`.
 * @param written One entry of a `skills:` line, a bare name, `folder:name` or `name@volume`.
 */
export const bareSkillOf = (written: string) => written.slice(written.lastIndexOf(':') + 1).split('@')[0] ?? written;

/**
 * The first two of `names` that are two skills of one bare name (`bareSkillOf`), in the list's order, or nothing.
 * @param names The entries of a `skills:` line, as written.
 */
export function sameBareIn(names: readonly string[]) {
  for (const [i, name] of names.entries()) {
    const first = names.slice(0, i).find((before) => before !== name && bareSkillOf(before) === bareSkillOf(name));
    if (first !== undefined) return [first, name] satisfies [string, string] | undefined;
  }
  return undefined;
}

/** The forms of a name on a `skills:` line, said after a refusal of one that is none. */
export const GIVEN_SKILL_FORMS =
  "Each is a skill's name — its folder in skills/, lowercase words joined by dashes — `folder:name`, the skill `name` of the " +
  "repository's folder `folder`, read from that folder's own skills: `apps/web:ds-build`, or `name@volume`, the skill of that volume of the factory: `ds-build@web`. Comma-separated: `skills: review-a-change, apps/web:ds-build`.";

/** Why one session cannot hold two skills of one bare name, said after a refusal that names both. */
export const ONE_BARE_NAME = 'A session loads a skill by its bare name, so one step holds one skill of a name.';
