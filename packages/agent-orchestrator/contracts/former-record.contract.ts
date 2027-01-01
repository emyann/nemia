/**
 * Which names of a store are records an earlier release kept as files, before the database held them (agent-orchestrator,
 * src/keyspace/former-records.ts). This release reads none of them: the first time it opens a store's database it asks each name of the
 * few folders they were kept in (`src/keyspace/former-records.store.ts`), and refuses the store where one is left, naming the release
 * that imports them. Once a store is opened its database says so, and no name is asked again.
 *
 * The question grew once: a release asked for every record but the runtime's journals, which it still imported. A store that answered it
 * is asked for the journals alone, since a file put in an old folder after that is no record, and no release it can open would import it.
 *
 * The answer is by name alone, never by what the file holds. Whether the name is one the record's own door takes (a card's, a
 * factory's) is the shell's to ask, by that door's own check.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a record kept as a file is of. */
export type FormerKind =
  | 'card'
  | 'card-try'
  | 'session-token'
  | 'standing-token'
  | 'subscription'
  | 'factory'
  | 'upload'
  | 'run'
  | 'journal';

/**
 * What the store was before this open: `new`, with no database yet; `unasked`, with a database whose release asked for no old file; or
 * `asked`, for every record but a journal.
 */
export type StoreBefore = 'new' | 'unasked' | 'asked';

/**
 * A file met in a folder of the store: `folder`, the folder of the store's root it is under; `inside`, the folder of that one it is in,
 * null where it is directly there; and its own `name`.
 */
export type FileMet = { readonly folder: string; readonly inside: string | null; readonly name: string };

/** Whether `name` is something and then `end`, and not hidden. */
const named = (name: string, end: string) => name.length > end.length && name.endsWith(end) && !name.startsWith('.');

/** How long the name of a token's file is: a digest of 64 digits, then `.json`. */
const TOKEN_FILE_LENGTH = 69;

/** How long the name of an upload's record is: `file_`, 32 digits, then `.json`. */
const UPLOAD_FILE_LENGTH = 42;

/** Whether `met` is a file named `<something><end>` directly in the store's folder `folder`. */
const directly = (met: FileMet, folder: string, end: string) => met.folder === folder && met.inside === null && named(met.name, end);

const isToken = (met: FileMet, folder: string) => directly(met, folder, '.json') && met.name.length === TOKEN_FILE_LENGTH;

/** Whether `met` is a factory's own file, or its servers or its status in the factory's folder. */
const isFactory = (met: FileMet) =>
  directly(met, 'factories', '.json') ||
  (met.folder === 'factories' && met.inside !== null && (met.name === 'servers.json' || met.name === 'status.json'));

const isUpload = (met: FileMet) =>
  met.folder === 'files' &&
  met.inside !== null &&
  met.name.startsWith('file_') &&
  met.name.endsWith('.json') &&
  met.name.length === UPLOAD_FILE_LENGTH;

/** Whether `met` is the journal of one of the runtime's tasks, or one of the three files it kept beside them. */
const isJournal = (met: FileMet) =>
  met.folder === 'engine' &&
  ((met.inside === 'tasks' && named(met.name, '.jsonl')) ||
    (met.inside === null && (met.name === 'feed.jsonl' || met.name === 'feed.sealed.jsonl' || met.name === 'settled.jsonl')));

const formerRecordOfSpec = spec<(met: FileMet, store: StoreBefore) => FormerKind | null>({
  ensures: {
    aCard: {
      description: 'A card is a file `<name>.md` directly in `inbox/`, and nothing else is one; it is asked of a store not asked before',
      condition: ({ input: [met, store], output }) => (output === 'card') === (store !== 'asked' && directly(met, 'inbox', '.md')),
    },
    aTryOfACard: {
      description:
        'The last try to start a queued card is a file `<name>.json` directly in `queue/`, and nothing else is one; it is asked of a store not asked before',
      condition: ({ input: [met, store], output }) => (output === 'card-try') === (store !== 'asked' && directly(met, 'queue', '.json')),
    },
    aSessionsToken: {
      description:
        'The token of a session is a file named by its digest directly in `tokens/`, and nothing else is one; it is asked of a store not asked before',
      condition: ({ input: [met, store], output }) => (output === 'session-token') === (store !== 'asked' && isToken(met, 'tokens')),
    },
    aPersonsToken: {
      description:
        'A token a person minted is a file named by its digest directly in `person-tokens/`, and nothing else is one; it is asked of a store not asked before',
      condition: ({ input: [met, store], output }) =>
        (output === 'standing-token') === (store !== 'asked' && isToken(met, 'person-tokens')),
    },
    aSubscription: {
      description:
        'A subscription, or how far it was delivered, is a file directly in `subscriptions/`, and nothing else is one; it is asked of a store not asked before',
      condition: ({ input: [met, store], output }) =>
        (output === 'subscription') === (store !== 'asked' && directly(met, 'subscriptions', '.json')),
    },
    aFactory: {
      description:
        'A factory is a file directly in `factories/`, or its servers or status in its own folder; every other file of a factory’s folder is a person’s or a setting this release reads there; it is asked of a store not asked before',
      condition: ({ input: [met, store], output }) => (output === 'factory') === (store !== 'asked' && isFactory(met)),
    },
    anUpload: {
      description:
        'The record of an upload is a file named by its id beside its bytes, which are no record; it is asked of a store not asked before',
      condition: ({ input: [met, store], output }) => (output === 'upload') === (store !== 'asked' && isUpload(met)),
    },
    aRunOnlyWithNoDatabase: {
      description:
        'A run is a file `<id>.json` directly in `runs/`, and is asked only of a store with no database yet: every database this release opens was written by a release that had imported them',
      condition: ({ input: [met, store], output }) => (output === 'run') === (store === 'new' && directly(met, 'runs', '.json')),
    },
    aJournalInEveryStore: {
      description:
        'A journal is a file `<task>.jsonl` directly in `engine/tasks/`, or the feed, its sealed part or the settled marks directly in `engine/`, and is asked of every store, one already asked for the rest too',
      condition: ({ input: [met], output }) => (output === 'journal') === isJournal(met),
    },
  },
});

/** `formerRecordOf`'s type: what record the file `met` is, if any, by what the store was before this open. */
export type FormerRecordOf = Implementation<typeof formerRecordOfSpec>;
