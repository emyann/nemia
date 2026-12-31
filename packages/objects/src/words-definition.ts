/**
 * The closed words of a factory's definitions as texts, cut from `words.ts` as it is kept: the kinds searched and edited. Pure.
 */
import type { PROPOSABLE_KINDS } from './words.ts';

/** The kinds a proposal changes by edits of their text, and whose text a factory's search reads: its definitions. */
export const EDITABLE_KINDS = ['Workflow', 'Agent', 'Skill'] as const satisfies readonly (typeof PROPOSABLE_KINDS)[number][];

/** One of `EDITABLE_KINDS`. */
export type EditableKind = (typeof EDITABLE_KINDS)[number];
