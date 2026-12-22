/**
 * What a factory's Skills page offers to add and to remove (apps/web, src/lib/skills.ts, `skillAddOfferOf` and `skillRemoveOf`).
 *
 * The Add box lists the skills of your library and Nemia's own that the factory's list does not hold yet. For each it is:
 *
 * - `listed`: the factory's list has a row of its name already (a folder of the factory holds it, or it was added), so adding it again
 *   would only change who gets it, which its row does;
 * - `refused`: its SKILL.md does not read, so no session could load it;
 * - `shadowed`: one of Nemia's own whose name your library has too, so the name would find your library's skill, which the box offers;
 * - `add`: offered.
 *
 * A row of the list is removed only where it was added: a skill of your library or Nemia's own, or one no longer found, whose row the
 * list holds, and which no agent or step names (a named library skill must be in the list). A skill of the factory's folders is in the
 * list by itself and is never removed: it is set to Only where named instead.
 *
 * A skill from a source is added to your library first, on the Library's own Add (`library-skill.contract.ts`). Pure.
 */
import { spec, type Implementation } from '@emyann/tsverify';
import type { SkillHeldIn } from 'objects';

/** A skill of the library as the Add box reads it: its name, whose it is, why its SKILL.md does not read, and where else its name is. */
export type LibrarySkill = {
  /** The skill's name, its folder's. */
  readonly name: string;
  /** Your library's, or Nemia's own. */
  readonly origin: 'user' | 'builtin';
  /** Why its SKILL.md does not read, in the package's words; null where it reads. */
  readonly error: string | null;
  /** For one of Nemia's own, where a skill of its name is found first (your library); null elsewhere, and where none has it. */
  readonly found: 'user' | 'repo' | null;
};

/** What the Add box does with one skill of the library: offers it, or why not. */
export type SkillAddOffer =
  | { readonly kind: 'add' }
  | { readonly kind: 'listed' }
  | { readonly kind: 'refused' }
  | { readonly kind: 'shadowed' };

/** A row of the factory's list as Remove reads it: where its skill is stored, whether the list holds a row of it, whether it is named. */
export type RemovableRow = {
  /** Where the skill is stored; null where it is found nowhere (missing). */
  readonly storedIn: SkillHeldIn | null;
  /** Whether the list holds a row of it (someone added it, or chose who gets it). */
  readonly chosen: boolean;
  /** Whether an agent or a step names it. */
  readonly named: boolean;
};

/** Whether a row has Remove, or why it is kept: a folder's skill, a named one, or one the list holds no row of. */
export type SkillRemove = { readonly kind: 'remove' } | { readonly kind: 'kept'; readonly why: 'folder' | 'named' | 'not-added' };

/** Whether a skill is held outside the factory's folders: the library's, Nemia's own, or found nowhere any more. */
const outside = (storedIn: SkillHeldIn | null) => storedIn === null || storedIn === 'library' || storedIn === 'builtin';

/** Whether one of Nemia's own skills has its name found first in another place. */
const shadowedBuiltin = (skill: LibrarySkill) => skill.origin === 'builtin' && skill.found !== null;

const skillAddOfferSpec = spec<(skill: LibrarySkill, listed: readonly string[]) => SkillAddOffer>({
  ensures: {
    listedExactlyWhereTheListHoldsTheName: {
      description: "A skill is said listed exactly where the factory's list has a row of its name",
      condition: ({ input: [skill, listed], output }) => (output.kind === 'listed') === listed.includes(skill.name),
    },
    refusedExactlyWhereItDoesNotRead: {
      description: 'A skill the list does not hold is refused exactly where its SKILL.md does not read',
      condition: ({ input: [skill, listed], output }) =>
        (output.kind === 'refused') === (!listed.includes(skill.name) && skill.error !== null),
    },
    shadowedExactlyForABuiltinYourLibraryHas: {
      description: "One of Nemia's own that reads and the list does not hold is shadowed exactly where your library has its name",
      condition: ({ input: [skill, listed], output }) =>
        (output.kind === 'shadowed') === (!listed.includes(skill.name) && skill.error === null && shadowedBuiltin(skill)),
    },
    addExactlyWhereItReadsIsNotListedAndIsFoundFirst: {
      description: 'A skill is offered exactly where the list does not hold it, it reads, and its name finds it first',
      condition: ({ input: [skill, listed], output }) =>
        (output.kind === 'add') === (!listed.includes(skill.name) && skill.error === null && !shadowedBuiltin(skill)),
    },
  },
});

/** `skillAddOfferOf`'s type, which src/lib/skills.ts takes. */
export type SkillAddOfferOf = Implementation<typeof skillAddOfferSpec>;

const skillRemoveSpec = spec<(row: RemovableRow) => SkillRemove>({
  ensures: {
    removeExactlyForAnAddedRowNobodyNames: {
      description: "Remove is offered exactly for a row the list holds, of a skill outside the factory's folders, that nobody names",
      condition: ({ input: [row], output }) => (output.kind === 'remove') === (outside(row.storedIn) && row.chosen && !row.named),
    },
    aFoldersSkillIsKept: {
      description: "A skill of the factory's folders is never removed, and says it is the folder's",
      condition: ({ input: [row], output }) => outside(row.storedIn) || (output.kind === 'kept' && output.why === 'folder'),
    },
    aNamedAddedSkillIsKept: {
      description: 'A skill outside the folders that an agent or a step names is kept, and says it is named',
      condition: ({ input: [row], output }) => !outside(row.storedIn) || !row.named || (output.kind === 'kept' && output.why === 'named'),
    },
    aRowNotAddedIsKept: {
      description: 'A skill outside the folders that nobody names and the list holds no row of is kept, as not added',
      condition: ({ input: [row], output }) =>
        !outside(row.storedIn) || row.named || row.chosen || (output.kind === 'kept' && output.why === 'not-added'),
    },
  },
});

/** `skillRemoveOf`'s type, which src/lib/skills.ts takes. */
export type SkillRemoveOf = Implementation<typeof skillRemoveSpec>;
