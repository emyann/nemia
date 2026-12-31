/**
 * The rules of its factory a session at work is owed (agent-orchestrator, src/rules-told/rules-told.ts, `rulesOwed`): the words it is to
 * be told now, through the engine's `say`, because its system prompt was given others and it cannot read its prompt again. Read on every
 * pass of a run, for each step whose task the run holds, off what the pass finds now; the pass that tells it writes down what the session
 * then holds, so the next owes nothing.
 *
 * The laws are the card's: a change reaches each session at work once; a session that already holds the rules is told nothing, one that
 * started after the change among them; and a factory that keeps its revisions tells a session only what its run took by a refresh.
 *
 * How the change is worded (the lines that moved, or the whole), and that a kill between the words and the record says nothing twice, are
 * no laws here: `rules-told.test.ts` and `rules-told.verb.test.ts` hold them.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a pass reads of one step's session and of the rules it could be told. Rules are their words, trimmed, empty for none. */
export type RulesSeen = {
  /** Whether the step's current task has a session at work, or one filed and not begun, whose prompt is already written. */
  readonly atWork: boolean;
  /** Whether the factory follows revisions, so a filing now would take its rules as they stand. */
  readonly follows: boolean;
  /** The factory's rules as their file reads now, or null where it does not read. */
  readonly file: string | null;
  /** The rules the run holds for the step: what it froze, or took since by a refresh. */
  readonly frozen: string;
  /** The rules the session holds: those of its prompt, or those it was last told. */
  readonly held: string;
  /** The rules its harness has no way to be told, once it refused them for that; null where it refused none. */
  readonly refused: string | null;
};

const rulesOwedSpec = spec<(seen: RulesSeen) => string | null>({
  ensures: {
    aSessionNotAtWorkIsOwedNothing: {
      description: 'A step with no session at work is told nothing: its next filing is given the rules in its prompt',
      condition: ({ input: [seen], output }) => seen.atWork || output === null,
    },
    whatItHoldsIsNotToldAgain: {
      description: 'A session is never told the rules it holds, whether its prompt gave them or it was told them',
      condition: ({ input: [seen], output }) => output === null || output !== seen.held,
    },
    aFollowingFactoryTellsItsRulesNow: {
      description: 'A session at work in a factory that follows revisions is owed the rules as they stand, where it holds others',
      condition: ({ input: [seen], output }) =>
        !(seen.atWork && seen.follows && seen.file !== null) ||
        seen.file === seen.held ||
        seen.file === seen.refused ||
        output === seen.file,
    },
    aFollowingFactoryTellsNothingElse: {
      description: 'A factory that follows revisions tells a session its rules as they stand and no others, and none that do not read',
      condition: ({ input: [seen], output }) => !seen.follows || output === null || output === seen.file,
    },
    aPinnedRunTellsWhatItTook: {
      description:
        'A session at work in a factory that keeps its revisions is owed the rules its run took by a refresh, where it holds others',
      condition: ({ input: [seen], output }) =>
        !seen.atWork || seen.follows || seen.frozen === seen.held || seen.frozen === seen.refused || output === seen.frozen,
    },
    aPinnedRunTellsNothingElse: {
      description: 'An edit of the rules alone tells no session of a factory that keeps its revisions: only what its run took is told',
      condition: ({ input: [seen], output }) => seen.follows || output === null || output === seen.frozen,
    },
    aHarnessWithNoWayInIsAskedOnce: {
      description: 'Rules a session’s harness refused for having no way to tell it are not offered to it again',
      condition: ({ input: [seen], output }) => output === null || output !== seen.refused,
    },
  },
});

/** `rulesOwed`'s type, which `src/rules-told/rules-told.ts` takes: the rules the session is to be told now, or null for none. */
export type RulesOwed = Implementation<typeof rulesOwedSpec>;
