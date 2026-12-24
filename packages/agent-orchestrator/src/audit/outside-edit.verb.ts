/**
 * The edits of factories' files made outside Nemia, noticed: a look over every factory (`outsideEditsNoticed`), and the daemon's loop over
 * it (`outsideEditSweep`). Level-triggered: a look reads the ledger and the files as they stand, so an edit made while the daemon was
 * stopped is found by its first. The loop wakes on no write, since what it reads are files an editor writes.
 */
import { Duration, Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { paced, whyOf } from '../pace/paced.verb.ts';
import { factoryLooked, ledgersForgotten } from './ledger.store.ts';

/** How often the daemon looks at the factories' files. */
const LOOK_EVERY = '5 seconds';

/** How long files are to have been still before a change of them is recorded: an editor's saves in a row are one entry. */
const STILL_ASKED = '10 seconds';

/**
 * One look over the factories of the store `StoreRoot` names: each edit made outside is recorded in the audit log and taken into the
 * ledger, and the ledger of a factory no longer there is dropped. A factory that cannot be looked at is logged by its name, and the others
 * are still looked at. Answers how many entries it recorded.
 * @param asked How long a factory's files are to have been still, and, for a loop, what each look leaves the next: the files' prints
 * (`seen`), and why a factory could not be looked at (`said`), so the same reason is logged once.
 */
export const outsideEditsNoticed = Effect.fn('outsideEditsNoticed')(function* (asked: {
  readonly stillAsked: Duration.Input;
  readonly seen?: Map<string, string>;
  readonly said?: Map<string, string>;
}) {
  const home = yield* StoreRoot;
  const stillAsked = Duration.toMillis(Duration.fromInputUnsafe(asked.stillAsked));
  const names = (yield* (yield* FactoryDoor).factories.listed()).map((factory) => factory.name);
  yield* ledgersForgotten(home, names);
  let recorded = 0;
  for (const name of names) {
    const looked = yield* factoryLooked(home, name, { stillAsked, was: asked.seen?.get(name) }).pipe(
      Effect.tap(() => Effect.sync(() => asked.said?.delete(name))),
      Effect.catchCause((cause) => {
        const why = whyOf(cause);
        const again = asked.said?.get(name) === why;
        asked.said?.set(name, why);
        const words = `the files of the factory ${name} could not be looked at for edits made outside Nemia: ${why}`;
        return Effect.as(again ? Effect.void : Effect.logWarning(words), { recorded: 0, print: undefined });
      }),
    );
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
    const said = new Map<string, string>();
    return paced(() => outsideEditsNoticed({ stillAsked: STILL_ASKED, seen, said }), {
      every: LOOK_EVERY,
      words: 'The factories’ files could not be looked at for edits made outside Nemia',
    });
  });
