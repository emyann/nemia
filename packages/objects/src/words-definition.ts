/**
 * The closed words of a factory's definitions as texts, cut from `words.ts` as it is kept: the kinds searched and edited, and what an
 * update of an installed skill does. Pure.
 */
import type { PROPOSABLE_KINDS } from './words.ts';

/** The kinds a proposal changes by edits of their text, and whose text a factory's search reads: its definitions. */
export const EDITABLE_KINDS = ['Workflow', 'Agent', 'Skill'] as const satisfies readonly (typeof PROPOSABLE_KINDS)[number][];

/** One of `EDITABLE_KINDS`. */
export type EditableKind = (typeof EDITABLE_KINDS)[number];

/**
 * What an update of an installed skill does or would do: nothing, it is current (`current`); only the pin moves, its folder being the same
 * (`repinned`); the folder is written and the pin moves (`updated`); or it is refused and nothing is written: the skill was edited in the
 * library (`edited`), its folder is gone from the library (`missing`), or it is gone from its source (`gone`).
 */
export const SKILL_UPDATE_KINDS = ['current', 'repinned', 'updated', 'edited', 'missing', 'gone'] as const;

/** One of `SKILL_UPDATE_KINDS`. */
export type SkillUpdateKind = (typeof SKILL_UPDATE_KINDS)[number];
