/**
 * A factory moved from one store to another: what the source's api answers of it (`FactoryExport`, `GET /api/factories/<name>/export`),
 * the one-use link by which a client with no token reads it straight to its disk (`FactoryExportLink`, `POST
 * /api/factories/<name>/export/link`), what the target's api is sent to file it (`FactoryImportWrite`, `POST
 * /api/factories/<name>/import`), which names the export as a File sent there first, and what that answers (`FactoryImported`). Runs never
 * travel. The factory's file travels as its text, its folder packed as the store packs an archive (base64) with what belongs to the
 * source's store left out (`stays`), its template as a request gives one (`TemplateGiven`), and its cards in play that no run has started,
 * each by its name and its text; a card that has a run stays, said with why (`left`). Plain Schemas of JSON.
 */
import { Schema } from 'effect';
import { TemplateGiven } from './factory.ts';

/** A card that follows its factory: its name on the source and its file's text as the source holds it. */
export const FactoryExportCard = Schema.Struct({
  name: Schema.String.annotate({ description: 'Its name on the source.' }),
  source: Schema.String.annotate({ description: "Its file's text as the source holds it." }),
});
export type FactoryExportCard = typeof FactoryExportCard.Type;

/** A card of the factory that stays on the source, and why: a run started from it, which does not move. */
export const FactoryExportLeft = Schema.Struct({
  name: Schema.String.annotate({ description: "The card's name." }),
  why: Schema.String.annotate({ description: 'Why it stays: a run started from it, which does not move.' }),
});
export type FactoryExportLeft = typeof FactoryExportLeft.Type;

/**
 * One factory as the source's store holds it, for another store to file (`GET /api/factories/<name>/export?cards=follow|stay`): its
 * `name`, its `file`'s text, its folder packed (`folder.archive`, base64) but for the folders named in `stays`, its template as it
 * travels (none for a hand-made factory), its instruction's words where they are kept at a path outside its repositories, the cards that
 * follow it and those left behind. Nothing of the source is written by it.
 */
export const FactoryExport = Schema.Struct({
  name: Schema.String.annotate({ description: 'The factory.' }),
  file: Schema.String.annotate({ description: "The factory's file, as text." }),
  folder: Schema.Struct({
    archive: Schema.String.annotate({ description: "The factory's folder packed as the store packs an archive, in base64." }),
  }).annotate({ description: "The factory's folder, packed but for the folders named in stays." }),
  template: Schema.optionalKey(
    TemplateGiven.annotate({ description: 'The template it was made from, as a request gives one; absent for a hand-made factory.' }),
  ),
  instruction: Schema.optionalKey(
    Schema.Struct({
      path: Schema.String.annotate({ description: 'The path the instruction is kept at, outside its repositories.' }),
      words: Schema.String.annotate({ description: "The instruction's words." }),
    }).annotate({ description: "The instruction's words where they are kept at a path outside its repositories; absent otherwise." }),
  ),
  cards: Schema.Array(FactoryExportCard).annotate({ description: 'The cards in play that no run has started, which follow it.' }),
  left: Schema.Array(FactoryExportLeft).annotate({ description: 'The cards that stay on the source, each with why.' }),
  stays: Schema.Array(Schema.String).annotate({
    description: "The folders of the factory left out of the packed folder, which belong to the source's store.",
  }),
});
export type FactoryExport = typeof FactoryExport.Type;

/** Whether a factory's cards follow it to another store (`follow`, the default) or stay on the source (`stay`). */
export const MOVE_CARDS = ['follow', 'stay'] as const;
export type MoveCards = (typeof MOVE_CARDS)[number];

/** What a link to a factory's export is asked with: whether its cards follow it, and the address the link is made under. */
export const FactoryExportLinkRequest = Schema.Struct({
  cards: Schema.optionalKey(
    Schema.Literals(MOVE_CARDS).annotate({
      description: "Whether the factory's cards follow it to another store (follow, the default) or stay on the source (stay).",
    }),
  ),
  base: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'The http or https address you reach this api at, https://nemia.example.org, which the link is made under. Left out, the address this request came by; give it where a proxy in front hides its public name and the link answered is one you cannot reach.',
    }),
  ),
}).annotate({ identifier: 'FactoryExportLinkRequest', description: "What a link to a factory's export is asked with." });
export type FactoryExportLinkRequest = typeof FactoryExportLinkRequest.Type;

/** A link that reads one factory's export, answered once: where it is, when it lapses, the command line that saves it, and what stays. */
export const FactoryExportLink = Schema.Struct({
  url: Schema.String.annotate({
    description:
      'Where the export is read, once, by GET with no token: the address carries its own secret, and whoever holds it can read it.',
  }),
  expiresAt: Schema.String.annotate({ description: 'When the link lapses, as an ISO 8601 time.' }),
  command: Schema.String.annotate({
    description: 'The command line that saves the export as a file: put a path in place of <path>. A refusal leaves no file.',
  }),
  left: FactoryExport.fields.left,
  stays: FactoryExport.fields.stays,
}).annotate({ identifier: 'FactoryExportLink', description: "A link that reads one factory's export, once, before it lapses." });
export type FactoryExportLink = typeof FactoryExportLink.Type;

/**
 * A factory filed on this store from another's export (`POST /api/factories/<name>/import`): the `file` the export was sent here as, by
 * its id among the files of `default`, the value given for each volume by its name, or by its path on the source where it has no name
 * (`volumes`: a git URL to clone or a folder of this machine by its whole path, writable or read-only as the volume's record says), and
 * `from`, the store it came from, as the moved cards' line names it. All of it is decided before anything is written, and a filing
 * that fails leaves no factory, folder or card; a repository it cloned stays, and the next import of it uses that clone.
 */
export const FactoryImportWrite = Schema.Struct({
  file: Schema.String.annotate({
    description:
      "The id, file_…, of the File that holds the export as the source answered it, sent first to this store's namespace default: the factory's own namespace is not there yet.",
  }),
  volumes: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.String).annotate({
      description:
        'The value for each volume by its name, or by its path on the source where it has no name: a git URL to clone or a folder of this machine by its whole path, writable or read-only as the volume says.',
    }),
  ),
  from: Schema.String.annotate({ description: "The store the factory came from, as the moved cards' line names it." }),
});
export type FactoryImportWrite = typeof FactoryImportWrite.Type;

/** A volume as the target mounts it: its name (its path on the source where it has none) and its path on this machine. */
export const FactoryImportedVolume = Schema.Struct({
  name: Schema.String.annotate({ description: 'Its name, or its path on the source where it has none.' }),
  path: Schema.String.annotate({ description: 'Its path on this machine.' }),
});
export type FactoryImportedVolume = typeof FactoryImportedVolume.Type;

/** A card filed on the target: its name here, and the name it had on the source. */
export const FactoryImportedCard = Schema.Struct({
  name: Schema.String.annotate({ description: 'Its name here.' }),
  was: Schema.String.annotate({ description: 'The name it had on the source.' }),
});
export type FactoryImportedCard = typeof FactoryImportedCard.Type;

/**
 * What an import filed: the factory, where it is kept (its record's key), its repositories on this machine, the URLs cloned for it, its
 * volumes, its cards with the name each had, and its places a harness does not trust: every one, since trusting them is the person's
 * (`nemia factory trust <name>`).
 */
export const FactoryImported = Schema.Struct({
  name: Schema.String.annotate({ description: 'The factory filed.' }),
  file: Schema.String.annotate({ description: "Where it is kept: its record's key." }),
  repos: Schema.Array(Schema.String).annotate({ description: 'Its repositories on this machine.' }),
  cloned: Schema.Array(Schema.String).annotate({ description: 'The URLs cloned for it.' }),
  volumes: Schema.Array(FactoryImportedVolume).annotate({ description: 'Its volumes.' }),
  cards: Schema.Array(FactoryImportedCard).annotate({ description: 'Its cards, each with the name it had.' }),
  untrusted: Schema.Array(Schema.String).annotate({
    description: "Its places a harness does not trust: every one, since trusting them is the person's.",
  }),
});
export type FactoryImported = typeof FactoryImported.Type;
