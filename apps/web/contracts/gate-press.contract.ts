/**
 * What a gate's one press says it will do (src/lib/gatePress.ts), read from what the person has said so far and never from a step's or a
 * field's name: how each listed change stands (`standingOf`), and from those the words of the press (`pressOf`): "Approve", "Approve and
 * file 2 cards", "Answer and approve", "Approve and make 1 change". The count is of what the approval leaves standing as a yes, so the
 * press never says more or less than the approval's body (`approvalBody`) has the applying nodes carry out.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ChangeAction, ChangeKind } from 'objects';

/** How a listed change stands before the approval: it will be carried out, it is declined, or nobody has said (a widening one). */
export type Standing = 'yes' | 'no' | 'open';

const standingOfSpec = spec<(widens: boolean, declined: boolean, accepted: boolean) => Standing>({
  requires: ({ input: [widens, declined, accepted] }) => !(declined && accepted) && (widens || !accepted),
  ensures: {
    declinedIsNo: {
      description: 'A change stands as a no exactly where the person declined it',
      condition: ({ input: [, declined], output }) => (output === 'no') === declined,
    },
    wideningWaitsForAWord: {
      description: 'A change is open exactly where it widens access and the person has neither accepted nor declined it',
      condition: ({ input: [widens, declined, accepted], output }) => (output === 'open') === (widens && !declined && !accepted),
    },
  },
});

/** `standingOf`'s type, which src/lib/gatePress.ts takes. */
export type StandingOf = Implementation<typeof standingOfSpec>;

/** A listed change as the press reads it: what it acts on, what it does to it, and how it stands. */
export type PressChange = { readonly kind: ChangeKind; readonly action: ChangeAction; readonly standing: Standing };

/**
 * What the press says: whether it answers questions, and what it carries out beside approving — nothing, cards filed, or changes made —
 * with how many (0 with nothing).
 */
export type GatePress = { readonly answers: boolean; readonly act: 'none' | 'file' | 'change'; readonly count: number };

/** Whether a change will be carried out as things stand. */
const stands = (c: PressChange) => c.standing === 'yes';

/** Whether a change files a new card. */
const files = (c: PressChange) => c.kind === 'Card' && c.action === 'create';

const pressOfSpec = spec<(asks: boolean, changes: readonly PressChange[]) => GatePress>({
  ensures: {
    answersWhereAsked: {
      description: 'The press says it answers exactly where the step asks questions',
      condition: ({ input: [asks], output }) => output.answers === asks,
    },
    countsWhatStands: {
      description: 'The press counts each change that stands as a yes, and no declined or unanswered one',
      condition: ({ input: [, changes], output }) => output.count === changes.filter(stands).length,
    },
    nothingWhereNoneStands: {
      description: 'The press says it only approves exactly where no change stands as a yes',
      condition: ({ input: [, changes], output }) => (output.act === 'none') === !changes.some(stands),
    },
    filesOnlyNewCards: {
      description: 'The press says it files exactly where something stands as a yes and all that does is a new card',
      condition: ({ input: [, changes], output }) =>
        (output.act === 'file') === (changes.some(stands) && changes.every((c) => !stands(c) || files(c))),
    },
  },
});

/** `pressOf`'s type, which src/lib/gatePress.ts takes. */
export type PressOf = Implementation<typeof pressOfSpec>;
