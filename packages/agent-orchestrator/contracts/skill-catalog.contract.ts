/**
 * A catalog read from its repository (agent-orchestrator, src/skills/catalog/catalog.ts): what the tree fetched at one commit holds, as one
 * of the three shapes a catalog takes (`catalogOf`), its items, and the name it is kept under.
 *
 * A Claude Code plugin marketplace is a repository whose `.claude-plugin/marketplace.json` lists its plugins, each with a `name` and a
 * `source`; a repository of Nemia packages is folders of `nemia.yaml` (templates and add-ons), with the building blocks kept beside an
 * `add-ons/` folder; a plain skill repository is folders of `SKILL.md`, as the `skills` CLI reads one. A repository that holds the
 * marketplace file is a marketplace, whatever else it holds: its skills are its plugins'. Else one that holds a package is a repository of
 * packages, whatever SKILL.md files it holds besides: those are its packages' and its blocks'. A marketplace file that does not read, or an
 * entry with no name or no source, refuses the whole catalog, as `claude plugin validate` refuses it; a repository of no shape is no
 * catalog. The name is the one the person asked for, else the marketplace's own, else the repository's last segment.
 */
import { assume, type Implementation, spec } from '@emyann/tsverify';
import type { CatalogItemKind, CatalogShape } from 'objects';
import { repoNameOf as lastSegment } from '../src/skills/catalog/repo-name.ts';

/** A plugin entry of `marketplace.json` as the store read it: its name, its description and its source as words, each null where absent. */
export type MarketplaceEntry = {
  readonly name: string | null;
  readonly description: string | null;
  readonly source: string | null;
};

/** The marketplace file of a fetched tree: read (its name, null where absent, and its entries), or why it does not read. */
export type MarketplaceRead =
  | { readonly kind: 'read'; readonly name: string | null; readonly plugins: readonly MarketplaceEntry[] }
  | { readonly kind: 'unread'; readonly message: string };

/** A skill folder of a fetched tree: its path from the root (`''` for the root), its name and its description. */
export type CatalogSkill = { readonly path: string; readonly name: string; readonly description: string | null };

/**
 * A package or a building block of a fetched tree: its kind, its folder's path from the root, its name and its description. The packages
 * (a `nemia.yaml` read as a template or an add-on) come first, then the blocks kept beside an `add-ons/` folder.
 */
export type CatalogPackage = {
  readonly kind: Exclude<CatalogItemKind, 'plugin'>;
  readonly path: string;
  readonly name: string;
  readonly description: string | null;
};

/**
 * What a catalog is judged on: the name the person asked for (`--name`, null where none), the repository's URL as the source read, the
 * marketplace file (null where the tree holds none), its packages and blocks, and every skill folder of the tree.
 */
export type CatalogRead = {
  readonly asked: string | null;
  readonly url: string;
  readonly marketplace: MarketplaceRead | null;
  readonly packages: readonly CatalogPackage[];
  readonly skills: readonly CatalogSkill[];
};

/**
 * One item of a catalog: a plugin of a marketplace (its source as the marketplace says it, no path), or a package, a block or a skill (its
 * folder's path, no source).
 */
export type CatalogItemFound = {
  readonly name: string;
  readonly kind: CatalogItemKind;
  readonly description: string | null;
  readonly path: string | null;
  readonly source: string | null;
};

/** A catalog read: its shape, its name and its items; or the refusal, naming the fix. */
export type CatalogFound =
  | { readonly kind: CatalogShape; readonly name: string; readonly items: readonly CatalogItemFound[] }
  | { readonly kind: 'refused'; readonly message: string };

/**
 * The repository's last segment: the URL's last part after a `/` or a `:`, a trailing `/` and `.git` taken off. The verifier does not read
 * it (a string's `lastIndexOf` is not modeled), so it is assumed to be some pure function, which the code under proof calls too: what is
 * proved is that the name is its answer, and the boundary test of the catalog verbs holds what the answer is.
 */
export const repoNameDeclared = assume(lastSegment, { pure: true });

/** Whether every entry of a marketplace read names its plugin and its source. */
const whole = (plugins: readonly MarketplaceEntry[]) => plugins.every((p) => p.name !== null && p.source !== null);

/** Whether the marketplace file was read and every entry is whole. */
const readWhole = (read: CatalogRead) => read.marketplace !== null && read.marketplace.kind === 'read' && whole(read.marketplace.plugins);

/** The marketplace's `i`th entry, or undefined where the file was not read or holds fewer. */
const entryAt = (read: CatalogRead, i: number) =>
  read.marketplace !== null && read.marketplace.kind === 'read' ? read.marketplace.plugins.at(i) : undefined;

/** The name the marketplace file gives itself, or null where it gives none or there is none. */
const marketplaceName = (read: CatalogRead) =>
  read.marketplace !== null && read.marketplace.kind === 'read' && read.marketplace.name !== null && read.marketplace.name.length > 0
    ? read.marketplace.name
    : null;

const catalogSpec = spec<(read: CatalogRead) => CatalogFound>({
  requires: ({ input: [read] }) => read.url.length > 0 && (read.asked === null || read.asked.length > 0),
  ensures: {
    unreadMarketplaceRefused: {
      description: 'A marketplace file that does not read refuses the catalog',
      condition: ({ input: [read], output }) => read.marketplace?.kind !== 'unread' || output.kind === 'refused',
    },
    entryNotWholeRefused: {
      description: 'A marketplace entry with no name or no source refuses the catalog, as Claude Code refuses it',
      condition: ({ input: [read], output }) =>
        read.marketplace === null || read.marketplace.kind !== 'read' || whole(read.marketplace.plugins) || output.kind === 'refused',
    },
    marketplaceNeverSkills: {
      description: "A repository that holds a marketplace file is a marketplace: the SKILL.md files beside it are its plugins'",
      condition: ({ input: [read], output }) => read.marketplace === null || output.kind !== 'skills',
    },
    marketplaceNeverPackages: {
      description: 'A repository that holds a marketplace file is a marketplace, whatever packages it holds besides',
      condition: ({ input: [read], output }) => read.marketplace === null || output.kind !== 'packages',
    },
    packagesNeverSkills: {
      description: "A repository of packages is never a skill repository: the SKILL.md files beside them are its packages' and blocks'",
      condition: ({ input: [read], output }) => read.marketplace !== null || read.packages.length === 0 || output.kind !== 'skills',
    },
    noShapeRefused: {
      description: 'A repository with no marketplace file, no package and no SKILL.md is no catalog',
      condition: ({ input: [read], output }) =>
        read.marketplace !== null || read.packages.length > 0 || read.skills.length > 0 || output.kind === 'refused',
    },
    packagesListed: {
      description: 'A repository of packages lists one item for each package and block, in its order, each at its path and of its kind',
      condition: ({ input: [read], output }) =>
        read.marketplace !== null ||
        read.packages.length === 0 ||
        (output.kind === 'packages' &&
          output.items.length === read.packages.length &&
          output.items.every(
            (item, i) =>
              item.kind === read.packages.at(i)?.kind &&
              item.name === read.packages.at(i)?.name &&
              item.path === read.packages.at(i)?.path &&
              item.description === read.packages.at(i)?.description &&
              item.source === null,
          )),
    },
    marketplaceListsItsPlugins: {
      description: 'A whole marketplace lists one item for each plugin entry, in its order, each a plugin by its name',
      condition: ({ input: [read], output }) =>
        !readWhole(read) ||
        read.marketplace?.kind !== 'read' ||
        (output.kind === 'marketplace' &&
          output.items.length === read.marketplace.plugins.length &&
          output.items.every(
            (item, i) =>
              item.kind === 'plugin' &&
              item.name === entryAt(read, i)?.name &&
              item.source === entryAt(read, i)?.source &&
              item.description === entryAt(read, i)?.description &&
              item.path === null,
          )),
    },
    skillsRepoListsItsSkills: {
      description:
        'A repository of SKILL.md folders with no marketplace file and no package lists one item for each folder, each a skill at its path',
      condition: ({ input: [read], output }) =>
        read.marketplace !== null ||
        read.packages.length > 0 ||
        read.skills.length === 0 ||
        (output.kind === 'skills' &&
          output.items.length === read.skills.length &&
          output.items.every(
            (item, i) =>
              item.kind === 'skill' &&
              item.name === read.skills.at(i)?.name &&
              item.path === read.skills.at(i)?.path &&
              item.description === read.skills.at(i)?.description &&
              item.source === null,
          )),
    },
    askedNameKept: {
      description: 'A catalog is kept under the name the person asked for, where they asked for one',
      condition: ({ input: [read], output }) => read.asked === null || output.kind === 'refused' || output.name === read.asked,
    },
    marketplaceNameElse: {
      description: 'With no name asked, a marketplace is kept under the name its file gives itself',
      condition: ({ input: [read], output }) =>
        read.asked !== null || marketplaceName(read) === null || output.kind === 'refused' || output.name === marketplaceName(read),
    },
    repositoryNameLast: {
      description: "With no name asked and none the marketplace gives, a catalog is kept under its repository's last segment",
      condition: ({ input: [read], output }) =>
        read.asked !== null || marketplaceName(read) !== null || output.kind === 'refused' || output.name === lastSegment(read.url),
    },
  },
});

/** `catalogOf`'s type, which `src/skills/catalog/catalog.ts` takes. */
export type CatalogOf = Implementation<typeof catalogSpec>;
