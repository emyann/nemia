/**
 * How a fix of what blocks stands on the board (apps/web, src/lib/fixStand.ts, `fixStandOf`): what is drawn of it beside its name,
 * and whether it holds a press. A fix is the api's (`ServedRemedy`): commands to run in order, or a hint in words. Its press runs
 * every command with the rights of whoever presses it, so it is greyed as soon as one of them is known to be refused by the roles; where
 * the roles could not be read the press stays, since the call itself is the authority and is refused where it must be.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What the roles say of one command of a fix: the caller may do it (`yes`), may not (`no`), it is not answered yet (`reading`), or it
 * could not be read or cannot be asked (`unread`).
 */
export type MaySay = 'yes' | 'no' | 'reading' | 'unread';

/**
 * A fix as it is judged: whether it is a hint in words (`hint`), whether what blocks may be acted on now (`pressable`, the api's),
 * whether one of its commands has no call and is typed in a terminal (`typed`), what the roles say of each command (`may`), whether a
 * press beside it, or its own, is still out (`out`), and whether every choice is made and every field holds what its command takes
 * (`filled`).
 */
export type FixFacts = {
  readonly hint: boolean;
  readonly pressable: boolean;
  readonly typed: boolean;
  readonly may: readonly MaySay[];
  readonly out: boolean;
  readonly filled: boolean;
};

/**
 * How it stands: `hint`, its words and its link; `offered`, the record of what a try offered; `typed`, its commands to copy; `greyed`, a
 * press that is not the caller's, with the role that can; `held`, a press that waits for the roles or for a press still out; `unfilled`,
 * a press that waits for a choice or a field; `ready`, a press to be made.
 */
export type FixStand = 'hint' | 'offered' | 'typed' | 'greyed' | 'held' | 'unfilled' | 'ready';

const refused = (f: FixFacts) => f.may.some((one) => one === 'no');
const reading = (f: FixFacts) => f.may.some((one) => one === 'reading');
/** Whether it holds a press of the caller's own: commands the board can send, of what blocks now, none refused by the roles. */
const pressed = (f: FixFacts) => !f.hint && f.pressable && !f.typed && !refused(f);

const fixStandSpec = spec<(fix: FixFacts) => FixStand>({
  ensures: {
    aHintIsAlwaysRead: {
      description: 'A hint shows its words and its link, on an earlier try too, and only a hint does',
      condition: ({ input: [f], output }) => (output === 'hint') === f.hint,
    },
    anEarlierTryIsARecord: {
      description: 'Commands offered for what no longer blocks are a record, with no press',
      condition: ({ input: [f], output }) => (output === 'offered') === (!f.hint && !f.pressable),
    },
    aCommandWithNoCallIsTyped: {
      description: 'A fix with a command the board cannot send is shown to be typed, whole, and never pressed in part',
      condition: ({ input: [f], output }) => (output === 'typed') === (!f.hint && f.pressable && f.typed),
    },
    oneRefusedGreysItWhole: {
      description: 'One command the caller may not do greys the whole fix, so none of it runs',
      condition: ({ input: [f], output }) => (output === 'greyed') === (!f.hint && f.pressable && !f.typed && refused(f)),
    },
    itWaitsForAnAnswer: {
      description: 'A press waits while the roles are read, and while a press is out, so nothing is sent twice',
      condition: ({ input: [f], output }) => (output === 'held') === (pressed(f) && (reading(f) || f.out)),
    },
    itWaitsToBeFilled: {
      description: 'A press waits for every choice and every field',
      condition: ({ input: [f], output }) => (output === 'unfilled') === (pressed(f) && !reading(f) && !f.out && !f.filled),
    },
    unreadRolesTakeNoPressAway: {
      description: 'A fix filled in, that no role is known to refuse, is ready, the roles unread or not',
      condition: ({ input: [f], output }) => (output === 'ready') === (pressed(f) && !reading(f) && !f.out && f.filled),
    },
  },
});

/** `fixStandOf`'s type, which src/lib/fixStand.ts takes. */
export type FixStandOf = Implementation<typeof fixStandSpec>;
