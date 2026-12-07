/**
 * What a listed proposal's line counts are set against (objects, src/proposal-diff.ts, `countedAgainst`): the side the counts of each
 * object it changes compare its proposed spec with, the same side its page diffs against, so the `+n −n` a list serves is the page's.
 *
 * A proposal the person or the machinery put aside (declined, stale, dropped) or that failed midway carries no counts: its objects were
 * never written as proposed, and a count against the definition as it stands today would mean nothing. Any other proposal that kept the
 * objects as they stood before it applied (`status.before`) is counted against them, as its page sets it. One that has not applied yet
 * (waiting, approved for its run's end, applying) and keeps none is counted against the definition as it stands now. An applied proposal
 * that kept none, a record from before `before` was written, carries none: what it changed is no longer readable.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import { PROPOSAL_NOT_YET_APPLIED, PROPOSAL_PUT_ASIDE, type ProposalPhase } from '../src/words.ts';

/** The side a listed proposal's counts are set against: the objects it kept from before it applied, the definitions now, or none. */
export type LinesAgainst = 'before' | 'now' | 'none';

/** What the side is read from: the proposal's phase, and whether it kept the objects as they stood before it applied. */
export type LinesFacts = { readonly phase: ProposalPhase; readonly beforeKept: boolean };

/** Whether `phase` is one whose proposal was put aside or failed, so its objects were never written as proposed. */
const putAside = (phase: ProposalPhase) => PROPOSAL_PUT_ASIDE.includes(phase);

/** Whether `phase` is one whose proposal has not applied yet, and may still: it waits, is approved, or is being written. */
const notYetApplied = (phase: ProposalPhase) => PROPOSAL_NOT_YET_APPLIED.includes(phase);

const countedAgainstSpec = spec<(facts: LinesFacts) => LinesAgainst>({
  ensures: {
    asideCarriesNone: {
      description: 'A declined, stale, dropped or failed proposal carries no counts, whatever it kept',
      condition: ({ input: [facts], output }) => !putAside(facts.phase) || output === 'none',
    },
    keptBeforeIsTheSide: {
      description: 'A proposal not put aside that kept the objects as they stood before it applied is counted against them',
      condition: ({ input: [facts], output }) => putAside(facts.phase) || !facts.beforeKept || output === 'before',
    },
    unappliedCountedAgainstNow: {
      description: 'A proposal that has not applied yet and kept nothing is counted against the definitions as they stand now',
      condition: ({ input: [facts], output }) => !notYetApplied(facts.phase) || facts.beforeKept || output === 'now',
    },
    appliedWithoutBeforeCarriesNone: {
      description: 'An applied proposal that kept nothing of before carries no counts',
      condition: ({ input: [facts], output }) =>
        putAside(facts.phase) || notYetApplied(facts.phase) || facts.beforeKept || output === 'none',
    },
    beforeOnlyWhereKept: {
      description: 'The counts are set against before only where the proposal kept it',
      condition: ({ input: [facts], output }) => output !== 'before' || facts.beforeKept,
    },
    nowOnlyBeforeApplying: {
      description: 'The counts are set against the definitions now only for a proposal that has not applied yet',
      condition: ({ input: [facts], output }) => output !== 'now' || notYetApplied(facts.phase),
    },
  },
});

/** `countedAgainst`'s type, which `src/proposal-diff.ts` takes. */
export type CountedAgainst = Implementation<typeof countedAgainstSpec>;
