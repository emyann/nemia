/**
 * What applying one object does (objects, src/apply.ts, `applyOf` and `wholeOf`), as `kubectl apply` says it, the same at a shell (`nemia
 * apply`) and on the MCP port (`apply`): the object read first where it is served, then made where it is missing (`create`), written where
 * what was sent differs from what is served (`update`), and left alone where it does not (`unchanged`). What the kind takes over the api
 * decides the rest: a kind that cannot be made is refused for a missing object (`no-create`), and one that cannot be written for a changed
 * object (`no-update`). A kind whose write makes a missing object (`upsert`: a PUT of one that creates, as the McpServer's, the Schedule's
 * and the Hire's do) is written where it has no create.
 *
 * What the kind takes is the one table of the kinds apply writes (`APPLY_RULES`, src/apply.ts), never a guess from a word; whether the
 * object is the same is its `spec` and its labels compared with the served object's, the caller's to say.
 *
 * An object copied from a list is no object to write: a list never carries a file's content (`LISTED_WITHOUT`), so its spec lacks what a
 * read of one holds, and a write of it would make or overwrite the object with its files left empty. Such an object (`whole` false) is
 * refused (`partial`) whatever its read found, before anything else is judged; every other law of `applyOf` speaks of a whole object.
 * `wholeOf` says which object is whole, from the object alone and what is served, since a caller that sends one object cannot say whether
 * it was read from a list, nor from a write's answer, which leaves the same content out.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What the read before the write found: no object of that name, or one, and whether it is the same as the one sent. */
export type ApplyFound = { readonly exists: false } | { readonly exists: true; readonly same: boolean };

/** What the kind takes over the api: a create, an update, and whether its update makes an object that is missing. */
export type ApplyWrites = { readonly create: boolean; readonly update: boolean; readonly upsert: boolean };

/** What apply does with the object, or why it does nothing: the kind takes no create, or no update, or the object is a list's copy. */
export type ApplyAction = 'create' | 'update' | 'unchanged' | 'no-create' | 'no-update' | 'partial';

/** Whether the read found the object and it differs from the one sent. */
const changed = (found: ApplyFound) => found.exists && !found.same;

/** Whether the kind can make a missing object at all: a create, or an update that makes one. */
const makes = (writes: ApplyWrites) => writes.create || (writes.upsert && writes.update);

const applyOfSpec = spec<(found: ApplyFound, writes: ApplyWrites, whole: boolean) => ApplyAction>({
  ensures: {
    partialExactlyWhenNotWhole: {
      description: "An object copied from a list, lacking its files' content, is refused as partial, and no whole object is",
      condition: ({ input: [, , whole], output }) => (output === 'partial') === !whole,
    },
    unchangedExactlyWhenSame: {
      description: 'A whole object served as it was sent is left alone, and nothing else is',
      condition: ({ input: [found, , whole], output }) => (output === 'unchanged') === (whole && found.exists && found.same),
    },
    createOnlyWhatIsMissing: {
      description: 'An object is made only where none is served, whole, by a kind that takes a create',
      condition: ({ input: [found, writes, whole], output }) => output !== 'create' || (whole && !found.exists && writes.create),
    },
    updateOnlyWhole: {
      description: 'An object is written only where it was sent whole',
      condition: ({ input: [, , whole], output }) => output !== 'update' || whole,
    },
    missingMadeByCreate: {
      description: 'A missing whole object of a kind that takes a create is made by the create',
      condition: ({ input: [found, writes, whole], output }) => !whole || found.exists || !writes.create || output === 'create',
    },
    missingUpserted: {
      description: 'A missing whole object of a kind with no create, whose update makes one, is written by the update',
      condition: ({ input: [found, writes, whole], output }) =>
        !whole || found.exists || writes.create || !writes.upsert || !writes.update || output === 'update',
    },
    missingWithNoWayRefused: {
      description: 'A missing whole object of a kind that can make none is refused as taking no create',
      condition: ({ input: [found, writes, whole], output }) => !whole || found.exists || makes(writes) || output === 'no-create',
    },
    changedUpdated: {
      description: 'A served object that was sent changed, and whole, is written, where the kind takes an update',
      condition: ({ input: [found, writes, whole], output }) => !whole || !changed(found) || !writes.update || output === 'update',
    },
    changedWithNoUpdateRefused: {
      description: 'A served object that was sent changed, and whole, of a kind that takes no update, is refused as taking none',
      condition: ({ input: [found, writes, whole], output }) => !whole || !changed(found) || writes.update || output === 'no-update',
    },
  },
});

/** `applyOf`'s type, which src/apply.ts takes. */
export type ApplyOf = Implementation<typeof applyOfSpec>;

/**
 * What an object sent says of its files' content, at the paths its kind's list leaves out of its spec: whether it carries the `status` the
 * api served it with, whether it lacks one of those paths, and whether it holds one.
 */
export type SentContent = { readonly status: boolean; readonly lacks: boolean; readonly holds: boolean };

/** What the object served holds at those paths: there is no such object (`missing`), it holds none (`none`), or it holds some (`some`). */
export type ServedContent = 'missing' | 'none' | 'some';

const wholeOfSpec = spec<(sent: SentContent, served: ServedContent) => boolean>({
  ensures: {
    writtenByHandIsWhole: {
      description: 'An object with no status was served by nothing: written by hand, it is whole, whatever content it leaves out',
      condition: ({ input: [sent], output }) => sent.status || output,
    },
    nothingLackingIsWhole: {
      description: 'An object that lacks none of the content a list leaves out is whole',
      condition: ({ input: [sent], output }) => sent.lacks || output,
    },
    anyContentIsWhole: {
      description: 'An object that holds some of that content came from no list: it is whole, whatever other content it leaves out',
      condition: ({ input: [sent], output }) => !sent.holds || output,
    },
    nothingToLoseIsWhole: {
      description: 'An object whose served self holds none of that content is whole: a write of it empties no file',
      condition: ({ input: [, served], output }) => served !== 'none' || output,
    },
    aListsCopyIsNotWhole: {
      description:
        'An object the api served, lacking the content and holding none, is not whole where a write of it would lose or leave out a file',
      condition: ({ input: [sent, served], output }) => !sent.status || !sent.lacks || sent.holds || served === 'none' || !output,
    },
  },
});

/** `wholeOf`'s type, which src/apply.ts takes. */
export type WholeOf = Implementation<typeof wholeOfSpec>;
