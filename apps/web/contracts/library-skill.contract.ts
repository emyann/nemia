/**
 * What the Library offers of a skill (apps/web, src/lib/skills.ts): which skills of a catalog its Add offers (`catalogSkillOfferOf`), and
 * whether a skill's page offers to remove it from the library (`librarySkillRemoveOf`).
 *
 * The Library's Add installs one skill from a source, and asks no factory. From a catalog it offers each skill whose name your library does
 * not hold: one your library has from there is there already, one of the same name from elsewhere would be refused, a plugin is installed
 * whole and not as one skill, and any other item goes to a factory.
 *
 * A skill of your library is removed once no factory uses it, as the api judges the removal (`definitionWriteRefusal` of the orchestrator);
 * what Nemia builds in is never removed. Pure.
 */
import { spec, type Implementation } from '@emyann/tsverify';
import type { CatalogItemKind } from 'objects';

/** An item of a catalog as the Library's Add reads it: its name, its kind, and whether your library has it from there. */
export type CatalogChoice = {
  /** The item's name: a skill's, as its SKILL.md says it. */
  readonly name: string;
  /** A plugin of a marketplace, a skill of a skill repository, or a package or a block of a repository of packages. */
  readonly kind: CatalogItemKind;
  /** Whether your library holds it, installed from this catalog's repository. */
  readonly installed: boolean;
};

/**
 * What the Library's Add does with one item of a catalog: offers to add it to your library, or why not.
 *
 * - `plugin`: a plugin, which brings several parts and is not added as one skill;
 * - `package`: a template, an add-on, or a workflow or agent beside them, which a factory takes;
 * - `installed`: your library has it from this catalog already;
 * - `held`: your library holds another skill of its name, so an install would be refused;
 * - `add`: offered.
 */
export type CatalogSkillOffer = { readonly kind: 'add' | 'plugin' | 'package' | 'installed' | 'held' };

const catalogSkillOfferSpec = spec<(item: CatalogChoice, library: readonly string[]) => CatalogSkillOffer>({
  ensures: {
    pluginExactlyForAPlugin: {
      description: 'An item is said a plugin exactly where it is one: a plugin is never added as one skill',
      condition: ({ input: [item], output }) => (output.kind === 'plugin') === (item.kind === 'plugin'),
    },
    packageExactlyForNeitherSkillNorPlugin: {
      description: 'An item is said a package exactly where it is neither a skill nor a plugin: a factory takes it',
      condition: ({ input: [item], output }) => (output.kind === 'package') === (item.kind !== 'skill' && item.kind !== 'plugin'),
    },
    installedExactlyForASkillYourLibraryHasFromThere: {
      description: 'A skill is said installed exactly where your library has it from this catalog',
      condition: ({ input: [item], output }) => (output.kind === 'installed') === (item.kind === 'skill' && item.installed),
    },
    heldExactlyWhereYourLibraryHasAnotherOfItsName: {
      description: 'A skill not installed from there is said held exactly where your library has a skill of its name',
      condition: ({ input: [item, library], output }) =>
        (output.kind === 'held') === (item.kind === 'skill' && !item.installed && library.includes(item.name)),
    },
    addExactlyWhereYourLibraryLacksItsName: {
      description: 'A skill is offered exactly where your library does not hold its name',
      condition: ({ input: [item, library], output }) =>
        (output.kind === 'add') === (item.kind === 'skill' && !item.installed && !library.includes(item.name)),
    },
  },
});

/** `catalogSkillOfferOf`'s type, which src/lib/skills.ts takes. */
export type CatalogSkillOfferOf = Implementation<typeof catalogSkillOfferSpec>;

/** A skill of the library as its page's Remove reads it: whose it is, and the factories whose list holds it. */
export type LibrarySkillUse = {
  /** Your library's, or Nemia's own. */
  readonly origin: 'user' | 'builtin';
  /** The factories that use it, by name. */
  readonly factories: readonly string[];
};

/** Whether a skill's page has Remove, or why it is kept: what Nemia builds in, or a skill a factory uses. */
export type LibrarySkillRemove = { readonly kind: 'remove' } | { readonly kind: 'kept'; readonly why: 'builtin' | 'used' };

const librarySkillRemoveSpec = spec<(skill: LibrarySkillUse) => LibrarySkillRemove>({
  ensures: {
    removeExactlyForYoursThatNoFactoryUses: {
      description: 'Remove is offered exactly for a skill of your library that no factory uses',
      condition: ({ input: [skill], output }) =>
        (output.kind === 'remove') === (skill.origin === 'user' && skill.factories.length === 0),
    },
    builtinKept: {
      description: "Nemia's own skill is kept, and said built in, whoever uses it",
      condition: ({ input: [skill], output }) => skill.origin !== 'builtin' || (output.kind === 'kept' && output.why === 'builtin'),
    },
    usedKept: {
      description: 'A skill of your library a factory uses is kept, and said used',
      condition: ({ input: [skill], output }) =>
        skill.origin !== 'user' || skill.factories.length === 0 || (output.kind === 'kept' && output.why === 'used'),
    },
  },
});

/** `librarySkillRemoveOf`'s type, which src/lib/skills.ts takes. */
export type LibrarySkillRemoveOf = Implementation<typeof librarySkillRemoveSpec>;
