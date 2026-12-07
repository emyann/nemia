/**
 * What the sweep of the frozen store does with each thing it finds (agent-orchestrator, src/frozen/frozen-keys.ts, `frozenLetGo`), asked
 * by the Frozen door's `pruned` (src/frozen/frozen.store.ts) of every record under `/registry/frozen/` and every folder under
 * `<WF_ROOT>/frozen/`. Content is shared by every run that froze it, and a run's record points to each frozen key it names, so whether
 * content is still named is the keyspace's to judge: a delete it refuses (`referenced`) keeps the content. This decides only what is
 * tried. A start writes its content, then the run's record that points to it, so content is kept its grace (`keptFor`) from when it was
 * last kept, named or not. Bytes no record names are what a write cut off between its bytes and its record left, or what a sweep moved
 * aside after it deleted the record: they go once their grace has passed, or at once when moved aside. The laws speak of the verdict,
 * never of how the store is read.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * One thing the sweep finds in the frozen store: a live record of `/registry/frozen/<hex>` and when its content was last kept (`record`,
 * `keptAt`, in milliseconds); a folder under `frozen/` that no live record names, and when it was last written (`stray`: content a write
 * left before its record, or a sibling a write left half done); or a folder the sweep moved aside once it had deleted its record
 * (`aside`).
 */
export type FrozenSeen =
  | { readonly kind: 'record'; readonly keptAt: number }
  | { readonly kind: 'stray'; readonly writtenAt: number }
  | { readonly kind: 'aside' };

/**
 * What the sweep does with one thing: leaves it (`keep`); deletes its record through the keyspace, which refuses while a run points to it,
 * and only once deleted moves its folder aside and removes it (`delete`); or removes the folder (`remove`).
 */
export type FrozenVerdict = 'keep' | 'delete' | 'remove';

/** Whether a time is a whole number of milliseconds since the epoch, as the sweep reads one. */
const aTime = (at: number) => Number.isSafeInteger(at) && at >= 0;

/** When the thing was kept or written, or undefined for a folder moved aside. */
const stampOf = (seen: FrozenSeen) => (seen.kind === 'record' ? seen.keptAt : seen.kind === 'stray' ? seen.writtenAt : undefined);

/** Whether the grace `keptFor` from `at` has passed at `now`. */
const past = (at: number, now: number, keptFor: number) => now - at >= keptFor;

const frozenLetGoSpec = spec<(seen: FrozenSeen, now: number, keptFor: number) => FrozenVerdict>({
  requires: ({ input: [seen, now, keptFor] }) => {
    const at = stampOf(seen);
    return (at === undefined || aTime(at)) && aTime(now) && Number.isSafeInteger(keptFor) && keptFor > 0;
  },
  ensures: {
    aRecordKeepsItsGrace: {
      description: 'Content kept within its grace stays, named or not: a start writes it before the run record that points to it',
      condition: ({ input: [seen, now, keptFor], output }) =>
        seen.kind === 'record' && !past(seen.keptAt, now, keptFor) ? output === 'keep' : true,
    },
    aRecordPastItsGraceIsTried: {
      description: 'Content past its grace has its record deleted through the keyspace, which refuses while any run names it',
      condition: ({ input: [seen, now, keptFor], output }) =>
        seen.kind === 'record' && past(seen.keptAt, now, keptFor) ? output === 'delete' : true,
    },
    aRecordsBytesGoOnlyWithIt: {
      description: 'The folder of content that has a record is never removed but after the keyspace let its record go',
      condition: ({ input: [seen], output }) => (seen.kind === 'record' ? output !== 'remove' : true),
    },
    aStrayKeepsItsGrace: {
      description: 'A folder no record names, written within its grace, stays: its record may be on its way',
      condition: ({ input: [seen, now, keptFor], output }) =>
        seen.kind === 'stray' && !past(seen.writtenAt, now, keptFor) ? output === 'keep' : true,
    },
    aStrayPastItsGraceIsRemoved: {
      description: 'A folder no record names, written longer ago than its grace, is removed: a write cut off left it',
      condition: ({ input: [seen, now, keptFor], output }) =>
        seen.kind === 'stray' && past(seen.writtenAt, now, keptFor) ? output === 'remove' : true,
    },
    onlyARecordIsDeleted: {
      description: 'Only a record is deleted: a folder no record names has none to delete',
      condition: ({ input: [seen], output }) => (output === 'delete' ? seen.kind === 'record' : true),
    },
    anAsideIsRemoved: {
      description: 'A folder moved aside after its record was deleted is removed, whatever its age',
      condition: ({ input: [seen], output }) => (seen.kind === 'aside' ? output === 'remove' : true),
    },
  },
});

/** `frozenLetGo`'s type, which `src/frozen/frozen-keys.ts` takes: what the sweep does with one thing it finds in the frozen store. */
export type FrozenLetGo = Implementation<typeof frozenLetGoSpec>;
