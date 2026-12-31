/**
 * Whether what a review signed off with holds together (`reviewRound` of `packages/templates/sdlc/carried/review-round.ts`, which the
 * review step of build and of quick runs as its check on its own closeout): a review sends the work back exactly when one of its findings
 * is serious, whatever the count of the others, and one that lets the work go on files one follow-up card exactly when one of its findings
 * is minor. The script narrows the closeout to these facts and says the words of a refusal, which are its own: this decides only which
 * refusal is due. A refused closeout goes back to the reviewer's own session, never to the engineer.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** How serious a finding is: `serious` sends the work back, `minor` is worth a follow-up card, `nit` is worth neither. */
export type Severity = 'serious' | 'minor' | 'nit';

/**
 * One change the review asks for once the work has landed, as the script narrows it:
 * - `files`: it files a new card, and is no edit or removal of one, nor a proposal;
 * - `starts`: its labels are the ones that start a card on their own;
 * - `whole`: its text names the run and the place of every finding of the round.
 */
export type FollowUp = { readonly files: boolean; readonly starts: boolean; readonly whole: boolean };

/** What the review signed off with: whether it asks for another round, how serious each finding is, and its follow-ups. */
export type RoundSaid = { readonly again: boolean; readonly severities: readonly Severity[]; readonly followUps: readonly FollowUp[] };

/**
 * Why a closeout is refused: `passes-serious` (a serious finding and no round asked), `sends-back-for-less` (a round asked and no serious
 * finding), `undue` (a follow-up where the work goes back, or where no finding is minor), `missing` (a minor finding let go with no
 * follow-up), `several` (more than one), `not-a-new-card`, `starts` (the card would start on its own), `partial` (its text leaves out the
 * run or a finding).
 */
export type RoundRefusal =
  | 'passes-serious'
  | 'sends-back-for-less'
  | 'undue'
  | 'missing'
  | 'several'
  | 'not-a-new-card'
  | 'starts'
  | 'partial';

/** A closeout that holds together, or one refused and why. */
export type RoundVerdict = { readonly kind: 'fit' } | { readonly kind: 'refused'; readonly reason: RoundRefusal };

const serious = (r: RoundSaid) => r.severities.some((s) => s === 'serious');
const minor = (r: RoundSaid) => r.severities.some((s) => s === 'minor');
const refusedFor = (v: RoundVerdict, reason: RoundRefusal) => v.kind === 'refused' && v.reason === reason;

/** The round is the one the severities ask for. */
const roundHolds = (r: RoundSaid) => r.again === serious(r);

/** The work goes on, and a finding of it is worth a card. */
const cardDue = (r: RoundSaid) => !serious(r) && minor(r);

/** The round holds, a card is due and one follow-up is given: what is left to judge is that follow-up. */
const oneGiven = (r: RoundSaid) => roundHolds(r) && cardDue(r) && r.followUps.length === 1;

const reviewRoundSpec = spec<(said: RoundSaid) => RoundVerdict>({
  ensures: {
    seriousNeverPasses: {
      description: 'A review with a serious finding that asks for no round is refused for it',
      condition: ({ input: [r], output }) => (serious(r) && !r.again) === refusedFor(output, 'passes-serious'),
    },
    onlySeriousSendsBack: {
      description: 'A review that asks for a round with no serious finding, however many others it holds, is refused for it',
      condition: ({ input: [r], output }) => (!serious(r) && r.again) === refusedFor(output, 'sends-back-for-less'),
    },
    noCardWhereNoneIsDue: {
      description: 'A follow-up beside work sent back, or where no finding is minor, is refused as undue',
      condition: ({ input: [r], output }) => (roundHolds(r) && !cardDue(r) && r.followUps.length > 0) === refusedFor(output, 'undue'),
    },
    minorIsNeverLost: {
      description: 'A minor finding let go with no follow-up is refused as missing its card',
      condition: ({ input: [r], output }) => (roundHolds(r) && cardDue(r) && r.followUps.length === 0) === refusedFor(output, 'missing'),
    },
    oneCardARun: {
      description: 'More than one follow-up where one is due is refused',
      condition: ({ input: [r], output }) => (roundHolds(r) && cardDue(r) && r.followUps.length > 1) === refusedFor(output, 'several'),
    },
    followUpIsANewCard: {
      description: 'A follow-up that edits or removes a card, or proposes a change to definitions, is refused',
      condition: ({ input: [r], output }) => (oneGiven(r) && r.followUps.some((f) => !f.files)) === refusedFor(output, 'not-a-new-card'),
    },
    followUpIsNeverStarted: {
      description: 'A new card whose labels would start it is refused',
      condition: ({ input: [r], output }) => (oneGiven(r) && r.followUps.some((f) => f.files && f.starts)) === refusedFor(output, 'starts'),
    },
    followUpHoldsEveryFinding: {
      description: 'A new card at rest whose text leaves out the run or a finding is refused',
      condition: ({ input: [r], output }) =>
        (oneGiven(r) && r.followUps.some((f) => f.files && !f.starts && !f.whole)) === refusedFor(output, 'partial'),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type ReviewRound = Implementation<typeof reviewRoundSpec>;
