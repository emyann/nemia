/**
 * Where the one meter puts an amount against its limit (`limitFillOf`, apps/web, src/lib/limitBar.ts), as the owner's board draws it on
 * 24 December (12-Both.dc.html, "An amount against its limit"): the limit is a tick at four fifths of the track, always at the same place,
 * so what is past it is seen running over; the fill is the amount on that scale, stopped at the track's end; and it is over, which is
 * drawn in the failure hue, only once the amount is past its limit.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Where the limit's tick stands, in thousandths of the track. */
const MARK = 800;

/** The whole track, in thousandths. */
const WHOLE = 1000;

/** How much of the track an amount fills, in whole thousandths, and whether it is past its limit. */
export type LimitFill = { readonly fill: number; readonly over: boolean };

/** An amount in whole units of its own (a millionth of a dollar, a byte), never below zero, well within what a double counts. */
const anAmount = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1_000_000_000_000;

const limitFillOfSpec = spec<(value: number, limit: number) => LimitFill>({
  requires: ({ input: [value, limit] }) => anAmount(value) && anAmount(limit) && limit > 0,
  ensures: {
    onTheTrack: {
      description: "The fill is a whole number of thousandths, never below nothing nor past the track's end",
      condition: ({ output }) => Number.isInteger(output.fill) && output.fill >= 0 && output.fill <= WHOLE,
    },
    inProportion: {
      description: "An amount is drawn at its share of the limit's place, to the nearest thousandth, until the track ends",
      condition: ({ input: [value, limit], output }) =>
        MARK * value > WHOLE * limit || 2 * Math.abs(output.fill * limit - MARK * value) <= limit,
    },
    fullOnceFarPast: {
      description: "An amount past the track's end fills the whole of it",
      condition: ({ input: [value, limit], output }) => MARK * value <= WHOLE * limit || output.fill === WHOLE,
    },
    overExactlyPastTheLimit: {
      description: 'An amount is over exactly when it is past its limit: one that reaches it is not',
      condition: ({ input: [value, limit], output }) => output.over === value > limit,
    },
  },
});

/** `limitFillOf`'s type, which src/lib/limitBar.ts takes. */
export type LimitFillOf = Implementation<typeof limitFillOfSpec>;
