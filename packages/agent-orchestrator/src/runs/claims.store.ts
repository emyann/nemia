/**
 * A card's claim, a row of `card_claims` (`contracts/card-claim.contract.ts`): how a claim's text reads (what an import and the move
 * read), the release a card node writes (`releasedClaim`) and the list of every claim (`claimsHeld`). The Run door's writes alone make or
 * take over a claim (`createdRun`, `records.store.ts`).
 */
import { Effect, Option, Schema } from 'effect';
import type { RunStore } from '../record/record.ts';
import type { RunId } from '../record/record.model.ts';
import type { DoorOf } from '../door/door.store.ts';
import type { CardClaim } from '../../contracts/card-claim.contract.ts';
import { racedOn, type Held, type Opened } from './marks.store.ts';
import type { KeyTxn } from '../keyspace/keyspace.store.ts';
import type { RowReads } from './rows.store.ts';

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

/** A claim as its row holds it. */
type ClaimRow = { readonly run: string; readonly released: number };

/**
 * The claim on `card` as its row holds it, in `tx`, or undefined where none stands.
 * @param tx The transaction.
 * @param card The card's name.
 */
export const claimRowOf = (tx: RowReads, card: string) =>
  Effect.map(tx.rows.all<ClaimRow>("SELECT run, released FROM card_claims WHERE namespace = '' AND name = ?", [card]), (rows) =>
    rows[0] === undefined ? undefined : ({ run: rows[0].run, released: rows[0].released === 1 } satisfies CardClaim),
  );

/**
 * The claim on `card` written, in `tx`: made where none stands, else written over.
 * @param tx The transaction.
 * @param card The card's name.
 * @param claim The run it names and whether that run sent the card back.
 * @param there Whether a row stands for the card.
 */
export const claimPut = (tx: KeyTxn, card: string, claim: CardClaim, there: boolean) =>
  tx.put('card_claims', {
    verb: there ? 'update' : 'create',
    namespace: '',
    name: card,
    expected: null,
    columns: {
      run: claim.run,
      released: claim.released ? 1 : 0,
      doc: JSON.stringify(claim.released ? { run: claim.run, released: true } : { run: claim.run }),
    },
    files: [],
  });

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
            const [row] = yield* tx.rows.all<{ readonly card: string | null }>("SELECT card FROM runs WHERE namespace = '' AND name = ?", [
              id,
            ]);
            const card = row?.card ?? undefined;
            if (card === undefined) return false;
            const claim = yield* claimRowOf(tx, card);
            if (claim !== undefined && (claim.released || claim.run !== id)) return false;
            yield* claimPut(tx, card, { run: id, released: true }, claim !== undefined);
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
      for (const row of yield* ks.rows.all<ClaimRow & { readonly name: string }>(
        "SELECT name, run, released FROM card_claims WHERE namespace = '' ORDER BY name",
      ))
        claims.set(row.name, { run: row.run, released: row.released === 1 });
      return claims;
    });
  return method;
};
