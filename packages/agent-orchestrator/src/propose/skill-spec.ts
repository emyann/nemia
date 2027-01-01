/**
 * A skill's folder read as the spec a Skill object carries (`SkillSpec` of objects): its SKILL.md's title, description, tags and examples
 * as its frontmatter writes them, whether it is loaded whole every turn (`preload`), its instructions (`body`), and the folder's other text
 * files (`files`), sorted by path, where it holds any. One reading for the skill on disk (`skillNow`, `current.verb.ts`) and for a skill
 * composed from an upgrade's merge. Pure.
 */
import { Schema } from 'effect';
import { SkillSpec } from 'objects';
import { fileParts } from './workflow-spec.ts';
import type { SkillOther } from '../skills/index.ts';

/**
 * A Skill as a proposal writes it: its spec, and where one it makes is stored, the factory's files where it says nothing. A change leaves
 * a skill where it is stored, so one that says another place is refused (`skillPlace`).
 */
export const SkillProposed = SkillSpec.mapFields((fields) => ({
  ...fields,
  storedIn: Schema.optionalKey(
    Schema.Literals(['home', 'factory']).annotate({
      description:
        "Where a skill a proposal makes is stored: the factory's home, whose skills every step is offered, or its files, where a step or an agent names it; the files where absent.",
    }),
  ),
}));
export type SkillProposed = typeof SkillProposed.Type;

/** A skill's spec as a proposal carries it. */
type SkillSpecRead = {
  title?: unknown;
  description?: unknown;
  tags?: unknown;
  examples?: unknown;
  preload: boolean;
  body: string;
  files?: SkillOther[];
};

/** The frontmatter keys of a SKILL.md a Skill's spec carries, each as it reads. */
export const PICKED = ['title', 'description', 'tags', 'examples'] as const;

/**
 * The spec of the skill `name` whose SKILL.md is `skillMd`, its other text files `others` (each by its path in the folder) and its
 * `preload` as read.
 * @param name The skill's name, as a refusal of its SKILL.md names it.
 * @param skillMd The text of its SKILL.md.
 * @param others Its folder's other text files, each by its path in the folder.
 * @param preload Whether it is loaded whole every turn.
 */
export function skillSpecOf(
  name: string,
  skillMd: string,
  others: readonly { readonly path: string; readonly text: string }[],
  preload: boolean,
) {
  const { keys, body } = fileParts(name, skillMd);
  const picked = Object.fromEntries(PICKED.flatMap((key) => (keys[key] === undefined ? [] : [[key, keys[key]]])));
  const files = [...others].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)).map(({ path, text }) => ({ path, text }));
  return { ...picked, preload, body, ...(files.length > 0 && { files }) } satisfies SkillSpecRead as SkillSpecRead;
}
