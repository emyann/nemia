/**
 * Whether an act's command line says a flag of its command (objects, src/act.ts, `flagSaid`), so that the line, typed, is read as the
 * act's own arguments. A flag with a key says its argument. A flag with none only sets a value (`nemia retry --recheck` sets `mode`), and
 * is said for that value alone: not where the command does so by itself, nor where a flag already said sets the same (`--model`, which is a
 * fresh session by itself), since the two together are refused as two ways.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A flag beside the act's arguments: whether it has a key of its own; whether the act gives that key, by a value, a choice or an open
 * field, a switch given false being not given; whether another flag of the command is the same argument's full spelling (`--namespace` for
 * `-n`); whether every value it sets is what the act gives there; whether the command takes those values with no flag typed; and whether a
 * flag with a key, said on this line, sets them too.
 */
export type FlagFacts = {
  readonly keyed: boolean;
  readonly given: boolean;
  readonly speltByAnother: boolean;
  readonly setsWhatIsGiven: boolean;
  readonly setsTheDefault: boolean;
  readonly setByAnother: boolean;
};

const flagSaidSpec = spec<(flag: FlagFacts) => boolean>({
  ensures: {
    anArgumentIsSaidOnce: {
      description: 'A flag with a key is said exactly when the act gives its argument, under its full spelling alone',
      condition: ({ input: [f], output }) => (f.keyed ? output === (f.given && !f.speltByAnother) : true),
    },
    aValueOnlySetIsSaid: {
      description: 'A flag that only sets a value is said where the act gives that value and nothing else on the line says it',
      condition: ({ input: [f], output }) =>
        !f.keyed && f.setsWhatIsGiven && !f.setsTheDefault && !f.setByAnother ? output : true,
    },
    anotherValueIsNotSaid: {
      description: 'A flag that only sets a value is never said for an act that gives another value, or none',
      condition: ({ input: [f], output }) => (!f.keyed && !f.setsWhatIsGiven ? !output : true),
    },
    whatIsAlreadySoIsNotSaid: {
      description: 'A flag that only sets a value is not said where the command, or another flag of the line, already sets it',
      condition: ({ input: [f], output }) => (!f.keyed && (f.setsTheDefault || f.setByAnother) ? !output : true),
    },
  },
});

/** `flagSaid`'s type, which src/act.ts takes. */
export type FlagSaidOf = Implementation<typeof flagSaidSpec>;
