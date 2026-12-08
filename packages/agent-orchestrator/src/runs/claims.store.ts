/**
 * A card's claim in the keyspace (`/registry/claims/<card>`, `contracts/card-claim.contract.ts`): how its text reads, the release a card
 * node writes (`releasedClaim`) and the list of every claim (`claimsHeld`). The Run door's writes alone make or take over a claim
 * (`createdRun`, `records.store.ts`).
 */
import { Effect, Option, Schema } from 'effect';
import type { RunStore } from '../record/record.ts';
import type { RunId } from '../record/record.model.ts';
import type { DoorOf } from '../door/door.store.ts';
import type { CardClaim } from '../../contracts/card-claim.contract.ts';
import { create, overwrite, racedOn, type Held, type Opened } from './marks.store.ts';
import { claimKey, runKey } from './run-keys.ts';

type Shape = DoorOf<RunStore, RunId>;

const claimIn = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ run: Schema.String, released: Schema.optional(Schema.Boolean) })),
);
const fromCardIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({ from: Schema.Struct({ inbox: Schema.String }) })));

/**
 * The run a claim's text names, or undefined where it does not read as a claim.
 * @param text The claim's text.
 */
export const claimedBy = (text: string) => Option.getOrUndefined(claimIn(text))?.run;

/**
 * A claim's text as a claim: the run it names and whether that run sent the card back; undefined where it does not read as one.
 * @param text The claim's text.
 */
export const claimOf = (text: string) => {
  const read = Option.getOrUndefined(claimIn(text));
  return read === undefined ? undefined : ({ run: read.run, released: read.released === true } satisfies CardClaim);
};

/**
 * The card a record's text says its run was started from, or undefined.
 * @param text The run record's text.
 */
export const cardIn = (text: string) => Option.getOrUndefined(fromCardIn(text))?.from.inbox;

/**
 * A card node's release of the claim its run `id` holds on the card the run was started from: written `released`, the run it names kept,
 * in one transaction, where the claim names the run unreleased or no claim stands at all (a store from before claims). False where the run
 * has no card or the claim is released already or another run's.
 * @param open The keyspace the Run door writes in.
 */
export function releasedClaim(open: Opened) {
  const method: Shape['runs']['release'] = (id) =>
    Effect.flatMap(open, (ks) =>
      racedOn(
        ks.within((tx) =>
          Effect.gen(function* () {
            const record = yield* tx.get(runKey(id));
            const card = record === undefined ? undefined : cardIn(record.value);
            if (card === undefined) return false;
            const held = yield* tx.get(claimKey(card));
            const claim = held === undefined ? undefined : claimOf(held.value);
            if (held !== undefined && (claim === undefined || claim.released || claim.run !== id)) return false;
            const text = JSON.stringify({ run: id, released: true });
            yield* tx.write(claimKey(card), held === undefined ? create(text) : overwrite(text));
            return true;
          }),
        ),
      ),
    );
  return method;
}

/**
 * Every card's claim the keyspace holds, by card: the run it names and whether that run sent the card back.
 * @param held The keyspace the Run door reads, where there is one.
 */
export const claimsHeld = (held: Held) => {
  const method: Shape['runs']['claims'] = () =>
    Effect.gen(function* () {
      const ks = yield* held;
      const claims = new Map<string, CardClaim>();
      if (ks === undefined) return claims;
      for (const record of (yield* ks.list(claimKey(''))).records) {
        const claim = claimOf(record.value);
        if (claim !== undefined) claims.set(record.key.slice(claimKey('').length), claim);
      }
      return claims;
    });
  return method;
};
