/** What an update of an installed skill does, as its result says it. */

/**
 * What an update of an installed skill does or would do: nothing, it is current (`current`); only the pin moves, its folder being the same
 * (`repinned`); the folder is written and the pin moves (`updated`); or it is refused and nothing is written: the skill was edited in the
 * library (`edited`), its folder is gone from the library (`missing`), or it is gone from its source (`gone`).
 */
export const SKILL_UPDATE_KINDS = ['current', 'repinned', 'updated', 'edited', 'missing', 'gone'] as const;

/** One of `SKILL_UPDATE_KINDS`. */
export type SkillUpdateKind = (typeof SKILL_UPDATE_KINDS)[number];
