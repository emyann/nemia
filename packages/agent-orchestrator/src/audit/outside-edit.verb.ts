/**
 * The edits of factories' files made outside Nemia, noticed: a look over every factory (`outsideEditsNoticed`), and the daemon's loop over
 * it (`outsideEditSweep`). Level-triggered: a look reads the ledger and the files as they stand, so an edit made while the daemon was
 * stopped is found by its first. The loop wakes on no write, since what it reads are files an editor writes.
 */
import { Duration, Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { paced } from '../pace/paced.verb.ts';
import { factoryLooked, ledgersForgotten } from './ledger.store.ts';

/** How often the daemon looks at the factories' files. */
const LOOK_EVERY = '5 seconds';

/** How long files are to have been still before a change of them is recorded: an editor's saves in a row are one entry. */
const STILL_ASKED = '10 seconds';

/**
 * One look over the factories of the store `StoreRoot` names: each edit made outside is recorded in the audit log and taken into the
 * ledger, and the ledger of a factory no longer there is dropped. Answers how many entries it recorded.
 * @param asked How long a factory's files are to have been still, and, for a loop, the prints each look leaves the next (`seen`).
 */
export const outsideEditsNoticed = Effect.fn('outsideEditsNoticed')(function* (asked: {
  readonly stillAsked: Duration.Input;
  readonly seen?: Map<string, string>;
}) {
  const home = yield* StoreRoot;
  const stillAsked = Duration.toMillis(Duration.fromInputUnsafe(asked.stillAsked));
  const names = (yield* (yield* FactoryDoor).factories.listed()).map((factory) => factory.name);
  yield* ledgersForgotten(home, names);
  let recorded = 0;
  for (const name of names) {
    const looked = yield* factoryLooked(home, name, { stillAsked, was: asked.seen?.get(name) });
    recorded += looked.recorded;
    if (looked.print === undefined) asked.seen?.delete(name);
    else asked.seen?.set(name, looked.print);
  }
  return recorded;
});

/** `outsideEditsNoticed` for as long as the daemon runs (`paced`), a factory whose files did not move read no further than their times. */
export const outsideEditSweep = () =>
  Effect.suspend(() => {
    const seen = new Map<string, string>();
    return paced(() => outsideEditsNoticed({ stillAsked: STILL_ASKED, seen }), {
      every: LOOK_EVERY,
      words: 'The factories’ files could not be looked at for edits made outside Nemia',
    });
  });
