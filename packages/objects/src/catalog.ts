/**
 * A catalog: a repository Nemia reads for its items, kept store-wide with the trust label the person gives it. It is a Claude Code plugin
 * marketplace (its items are plugins), a repository of Nemia packages (its items are templates, add-ons and the blocks beside them) or a
 * plain skill repository (its items are skills). Its `status` holds what was read of the
 * repository at one commit, so a list or a read never waits on the network. Plain Schemas of JSON, as every object of this package is.
 */
import { Schema } from 'effect';
import { API_VERSION, ObjectMeta, listOf } from './meta.ts';
import { WriteMeta } from './definition.ts';
import { CATALOG_ITEM_KINDS, CATALOG_SHAPES, CATALOG_TRUSTS } from './words-catalog.ts';
import { SKILL_SOURCE_TYPES } from './words.ts';

/** What the person says of a catalog: where it is read from, the ref it follows, and how far they trust it. */
export const CatalogSpec = Schema.Struct({
  source: Schema.String.annotate({
    description: 'The source as the person typed it: owner/repo, a git URL or the absolute path of a git repository.',
  }),
  ref: Schema.optionalKey(
    Schema.String.annotate({ description: 'The branch or tag the catalog follows; the default branch where none is given.' }),
  ),
  trust: Schema.Literals(CATALOG_TRUSTS).annotate({
    description:
      "The person's trust label: official, trusted or unreviewed. It is shown, and a factory's upgrade or make that takes code to run from an unreviewed catalog is filed by a person alone, who holds the role unvouched-code.",
  }),
}).annotate({ description: 'Where a catalog is read from and the trust label the person gave it.' });
export type CatalogSpec = typeof CatalogSpec.Type;

/** One item of a catalog: a plugin of a marketplace, a package or block of a repository of packages, or a skill of a skill repository. */
export const CatalogItem = Schema.Struct({
  name: Schema.String.annotate({ description: "The item's name." }),
  kind: Schema.Literals(CATALOG_ITEM_KINDS).annotate({
    description:
      'What the item is: a plugin of a marketplace; a template, an add-on, a workflow, an agent or a skill of a repository of packages; or a skill of a skill repository.',
  }),
  description: Schema.NullOr(Schema.String).annotate({ description: 'What the item says it is for; null where it says nothing.' }),
  path: Schema.NullOr(Schema.String).annotate({
    description: "The item's folder in the repository, empty for the repository's root; null for a plugin.",
  }),
  source: Schema.NullOr(Schema.String).annotate({
    description: 'Where a plugin is fetched from, as its marketplace says it, in words; null for a skill.',
  }),
  installed: Schema.Boolean.annotate({
    description:
      "Whether the skill is installed in the person's library from this repository, or the plugin from this catalog; false for a package or a block, which a factory takes rather than the library.",
  }),
  factories: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description:
        'The factories that use the item, by name: one that took it, or whose tree holds a block that came with a package taken from this repository; present on every item of a repository of packages.',
    }),
  ),
}).annotate({ description: 'One item of a catalog.' });
export type CatalogItem = typeof CatalogItem.Type;

/** What Nemia read of a catalog's repository, at one commit. */
export const CatalogStatus = Schema.Struct({
  url: Schema.String.annotate({ description: 'The repository the catalog was read from.' }),
  sourceType: Schema.Literals(SKILL_SOURCE_TYPES).annotate({
    description: 'What kind of source it is: a repository on GitHub, any other git URL, or a folder of the machine Nemia runs on.',
  }),
  shape: Schema.Literals(CATALOG_SHAPES).annotate({
    description: 'The shape of the repository: a plugin marketplace, a repository of packages or a skill repository.',
  }),
  ref: Schema.String.annotate({ description: 'The branch or tag that was read.' }),
  commit: Schema.String.annotate({ description: 'The commit that was read.' }),
  readAt: Schema.String.annotate({ description: 'When the repository was last read, as an ISO 8601 time.' }),
  items: Schema.Array(CatalogItem).annotate({ description: "The catalog's items, as of the commit read." }),
}).annotate({ description: 'What was read of the catalog: its repository, its shape, the commit and its items.' });
export type CatalogStatus = typeof CatalogStatus.Type;

/** A catalog. */
export const Catalog = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('Catalog').annotate({ description: 'What the object is: a Catalog, a repository read for its items.' }),
  metadata: ObjectMeta,
  spec: CatalogSpec,
  status: CatalogStatus,
});
export type Catalog = typeof Catalog.Type;

/** A page of catalogs. */
export const CatalogList = listOf('Catalog', Catalog);
export type CatalogList = typeof CatalogList.Type;

/** What a write of a catalog's spec sends: the resourceVersion it read, and the spec whole. */
export const CatalogWrite = Schema.Struct({
  metadata: WriteMeta,
  spec: CatalogSpec,
}).annotate({ description: "A catalog's spec written whole, at the resourceVersion it was read at." });
export type CatalogWrite = typeof CatalogWrite.Type;

/** What adding a catalog sends: its source, and optionally its ref, its name and its trust label. */
export const CatalogAdd = Schema.Struct({
  source: Schema.String.annotate({
    description: 'owner/repo on GitHub, a git URL, or the absolute path of a git repository on the machine Nemia runs on.',
  }),
  ref: Schema.optionalKey(Schema.String.annotate({ description: 'The branch or tag to follow, the default branch where none is given.' })),
  name: Schema.optionalKey(
    Schema.String.annotate({
      description: "The name to keep it under, else the marketplace's own name, else the repository's last segment.",
    }),
  ),
  trust: Schema.optionalKey(
    Schema.Literals(CATALOG_TRUSTS).annotate({ description: 'The trust label to give it, unreviewed where none is given.' }),
  ),
}).annotate({ description: 'A catalog to add: where to read it from and, where the person says so, its name and trust label.' });
export type CatalogAdd = typeof CatalogAdd.Type;
