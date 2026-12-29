/**
 * What a factory has added from the store's library, and what each add is (agent-orchestrator, src/library/library.ts): four pure
 * deciders over what the verbs and the pass read afresh, carrying nothing between passes.
 *
 * `libraryAddsOf`: a factory's adds are its record's (`factories/<name>/library.json`) where it has one, and else those its workflows
 * resolve from the library today (`derived`, read on every call and never written by a read), so a factory filed before the library had
 * adds keeps every item it runs with, and no store is migrated by a write. The first add or removal writes the record whole from what this
 * answers, and from then on the record alone says.
 *
 * `libraryAddState`: an add is `resolved` where the library holds its name and nothing of the factory's comes first, `shadowed` where the
 * factory's own tree or its repository holds the name too (and wins it, as the lookup reads `factory · repo · user · builtin`), and
 * `missing` where the library no longer holds it — a builtin an upgrade dropped, or the person's removed by hand — which the factory's
 * page and the feed say, with the fix. A local MCP server is added as a copy, at the version the add was shown with, since it is a program
 * the factory's steps start: the add is `behind` where the library holds something else than what the factory runs, or the factory has no
 * copy to run, until it is added again.
 *
 * `addedServerFrom`: which server an add hands the factory's steps: its own copy where it has one, else the library's remote server,
 * read live; never a local server the factory did not add as it is.
 *
 * `libraryAddRefusal`: an add of a name the library does not hold is NotFound; an add again of one added goes on (the write is whole and
 * idempotent); a removal of one not added is NotFound, and of one added goes on, missing or not, so a dropped builtin can always be taken
 * out. Its kind is the api's answer; its words are nobody's law.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { DefinitionOrigin, LibraryAddStateWord, LibraryAddKind } from 'objects';

/**
 * The kinds a factory adds from the library by name. A workflow is added by `nemia edit factories/<factory>`, the factory's
 * `workflows`, as today, and a skill is a row of the factory's skill list (`skill-reach.contract.ts`): neither is an add of this record.
 */
export type LibraryKind = LibraryAddKind;

/** One add: the kind and the name of a library item. */
export type LibraryRef = { readonly kind: LibraryKind; readonly name: string };

/** Where a definition is read from: `objects`' `DEFINITION_ORIGINS`. */
export type Origin = DefinitionOrigin;

/** What an add is in its factory: resolved, shadowed by the factory's own, missing from the library or behind it (`LIBRARY_ADD_STATES`). */
export type LibraryAddState = LibraryAddStateWord;

/** What an add or a removal of an add does. */
export type LibraryAddWrite = 'add' | 'remove';

/** A refusal of an add or a removal: its kind, and its words. */
export type LibraryAddRefused = { readonly kind: 'NotFound'; readonly message: string };

/** Whether `a` and `b` are the same adds, in the same order. */
const sameRefs = (a: readonly LibraryRef[], b: readonly LibraryRef[]) =>
  a.length === b.length && a.every((ref, i) => ref.kind === b.at(i)?.kind && ref.name === b.at(i)?.name);

/** Whether `held` holds an origin of the library: the person's, or a builtin. */
const inLibrary = (held: readonly Origin[]) => held.includes('user') || held.includes('builtin');

/** Whether `held` holds an origin of the factory's own: its tree, or its repository. */
const ownFirst = (held: readonly Origin[]) => held.includes('factory') || held.includes('repo');

const libraryAddsOfSpec = spec<(recorded: readonly LibraryRef[] | undefined, derived: readonly LibraryRef[]) => readonly LibraryRef[]>({
  ensures: {
    theRecordSays: {
      description: 'A factory with a record of its adds has exactly those',
      condition: ({ input: [recorded], output }) => recorded === undefined || sameRefs(output, recorded),
    },
    unrecordedKeepsWhatItRuns: {
      description: 'A factory with no record has every library item its workflows resolve today',
      condition: ({ input: [recorded, derived], output }) => recorded !== undefined || sameRefs(output, derived),
    },
  },
});

const libraryAddStateSpec = spec<(held: readonly Origin[], same: boolean) => LibraryAddState>({
  ensures: {
    missingExactlyWhenTheLibraryHoldsNone: {
      description: 'An add is missing exactly when the library holds its name no longer',
      condition: ({ input: [held], output }) => (output === 'missing') === !inLibrary(held),
    },
    shadowedByTheFactorysOwn: {
      description: "An add the library holds is shadowed exactly when the factory's tree or its repository holds the name too",
      condition: ({ input: [held], output }) => !inLibrary(held) || (output === 'shadowed') === ownFirst(held),
    },
    behindExactlyWhenTheLibraryMoved: {
      description:
        "An add the library holds, and nothing of the factory's holds, is behind exactly when it does not run what the library holds",
      condition: ({ input: [held, same], output }) => !(inLibrary(held) && !ownFirst(held)) || (output === 'behind') === !same,
    },
    resolvedOtherwise: {
      description: "An add that runs what the library holds, and nothing of the factory's holds, is resolved",
      condition: ({ input: [held, same], output }) => !(inLibrary(held) && !ownFirst(held) && same) || output === 'resolved',
    },
  },
});

/** What the library holds under an added server's name now: a remote server, a local one, or none. */
export type LibraryServerHeld = 'remote' | 'local' | 'none';

/** Where an added server is read from: the factory's copy, the library, or nowhere, and nothing is handed. */
export type AddedServerFrom = 'copy' | 'library' | 'none';

const addedServerFromSpec = spec<(copied: boolean, held: LibraryServerHeld) => AddedServerFrom>({
  ensures: {
    aCopyIsWhatRuns: {
      description: 'A factory that has a copy runs it, whatever the library holds since',
      condition: ({ input: [copied], output }) => (output === 'copy') === copied,
    },
    aRemoteServerIsReadLive: {
      description: 'With no copy, a remote server is read from the library',
      condition: ({ input: [copied, held], output }) => (output === 'library') === (!copied && held === 'remote'),
    },
    noProgramUnseen: {
      description: 'With no copy, a local server the library holds is never handed to a step',
      condition: ({ input: [copied, held], output }) => copied || held !== 'local' || output === 'none',
    },
  },
});

const libraryAddRefusalSpec = spec<(does: LibraryAddWrite, held: boolean, added: boolean) => LibraryAddRefused | null>({
  ensures: {
    addOfNothingIsNotFound: {
      description: 'An add of a name the library does not hold is NotFound',
      condition: ({ input: [does, held], output }) => !(does === 'add' && !held) || output?.kind === 'NotFound',
    },
    addOfALibraryItemGoes: {
      description: 'An add of a name the library holds goes on, added already or not',
      condition: ({ input: [does, held], output }) => !(does === 'add' && held) || output === null,
    },
    removalOfWhatIsNotAddedIsNotFound: {
      description: 'A removal of an item the factory has not added is NotFound',
      condition: ({ input: [does, , added], output }) => !(does === 'remove' && !added) || output?.kind === 'NotFound',
    },
    removalOfAnAddGoes: {
      description: 'A removal of an item the factory added goes on, whether the library still holds it or not',
      condition: ({ input: [does, , added], output }) => !(does === 'remove' && added) || output === null,
    },
  },
});

/** `libraryAddsOf`'s type, which `src/library/library.ts` takes. */
export type LibraryAddsOf = Implementation<typeof libraryAddsOfSpec>;

/** `libraryAddState`'s type, which `src/library/library.ts` takes. */
export type LibraryAddStateOf = Implementation<typeof libraryAddStateSpec>;

/** `libraryAddRefusal`'s type, which `src/library/library.ts` takes. */
export type LibraryAddRefusal = Implementation<typeof libraryAddRefusalSpec>;

/** `addedServerFrom`'s type, which `src/library/library.ts` takes. */
export type AddedServerFromOf = Implementation<typeof addedServerFromSpec>;
