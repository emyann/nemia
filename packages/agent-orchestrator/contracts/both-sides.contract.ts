/**
 * Which side of an upgrade's conflict reworded the base, where the other side kept it (agent-orchestrator,
 * src/factory/upgrade/both-sides.ts): what a person may take both sides of, the rewording put in place of the base lines inside the side
 * that kept them. It is offered only where that place is certain, and none is answered everywhere else. Whether the two texts agree with
 * each other is the person's to judge: this says what may be offered, never what is taken.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One side of a conflict: how many `lines` it has, and how many times it holds the base's lines whole, one after the other (`holds`). */
export type SideHeld = { readonly lines: number; readonly holds: number };

const rewordedSideSpec = spec<(base: number, ours: SideHeld, theirs: SideHeld) => 'ours' | 'theirs' | undefined>({
  requires: ({ input: [base, ours, theirs] }) => base >= 0 && ours.lines >= 0 && ours.holds >= 0 && theirs.lines >= 0 && theirs.holds >= 0,
  ensures: {
    addedAtOnePlaceOffersNone: {
      description: 'Where the base has no line, both sides added text at one place, and neither reworded anything',
      condition: ({ input: [base], output }) => base > 0 || output === undefined,
    },
    deletedIsNoRewording: {
      description: 'A side left with no line deleted the base, and is never the one that reworded it',
      condition: ({ input: [, ours, theirs], output }) =>
        (ours.lines > 0 || output !== 'ours') && (theirs.lines > 0 || output !== 'theirs'),
    },
    heldIsNoRewording: {
      description: 'A side that still holds the base lines is never the one that reworded them',
      condition: ({ input: [, ours, theirs], output }) =>
        (ours.holds === 0 || output !== 'ours') && (theirs.holds === 0 || output !== 'theirs'),
    },
    onePlaceForIt: {
      description: 'The side that did not reword the base holds its lines exactly once, so the rewording has one place to go',
      condition: ({ input: [, ours, theirs], output }) =>
        (output !== 'theirs' || ours.holds === 1) && (output !== 'ours' || theirs.holds === 1),
    },
    templateReworded: {
      description:
        "Where the factory's side holds the base once and the template's holds other text in its place, the template reworded it",
      condition: ({ input: [base, ours, theirs], output }) =>
        base === 0 || ours.holds !== 1 || theirs.holds !== 0 || theirs.lines === 0 || output === 'theirs',
    },
    factoryReworded: {
      description: "Where the template's side holds the base once and the factory's holds other text in its place, the factory reworded it",
      condition: ({ input: [base, ours, theirs], output }) =>
        base === 0 || theirs.holds !== 1 || ours.holds !== 0 || ours.lines === 0 || output === 'ours',
    },
  },
});
/** `rewordedSide`'s type, which `src/factory/upgrade/both-sides.ts` takes. */
export type RewordedSide = Implementation<typeof rewordedSideSpec>;
