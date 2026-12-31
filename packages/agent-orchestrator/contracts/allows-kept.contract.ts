/**
 * The allow rules the keeper keeps for Nemia's sessions once the person answered one prompt (agent-orchestrator, src/nemia/nemia.ts,
 * `allowsKept`): those kept already, and those of the prompt where they chose Always allow. The keeper asks it of each answer before it
 * marks the answer carried, so an answer may be read twice, after a beat cut between the two.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One prompt the person answered: whether they chose Always allow, and the rules its ask said that choice keeps. */
export type AllowAnswered = { readonly always: boolean; readonly saves: readonly string[] };

const allowsKeptSpec = spec<(kept: readonly string[], answered: AllowAnswered) => string[]>({
  ensures: {
    nothingKeptIsLost: {
      description: 'A rule kept already stays',
      condition: ({ input: [kept], output }) => kept.every((rule) => output.includes(rule)),
    },
    anAlwaysIsKept: {
      description: 'Each rule of a prompt the person answered Always allow is kept',
      condition: ({ input: [, answered], output }) => !answered.always || answered.saves.every((rule) => output.includes(rule)),
    },
    nothingThePersonDidNotAllow: {
      description: 'No rule is kept but one kept already or one the person answered Always allow to',
      condition: ({ input: [kept, answered], output }) =>
        output.every((rule) => kept.includes(rule) || (answered.always && answered.saves.includes(rule))),
    },
    anAnswerReadTwiceAddsNothing: {
      description: 'An answer whose rules are all kept already adds nothing',
      condition: ({ input: [kept, answered], output }) =>
        answered.saves.every((rule) => kept.includes(rule)) ? output.length === kept.length : true,
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type AllowsKept = Implementation<typeof allowsKeptSpec>;
