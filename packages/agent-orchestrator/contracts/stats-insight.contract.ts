/**
 * Whether one signal of a factory's stats is an Insight, and of what kind and action (agent-orchestrator, src/stats/insights.ts,
 * `insightOf`): an agent refused far more calls a try than in the window before, runs taking much longer than before, a step's checks
 * refusing most of its tries, one call refused many times in one step. Each rule reads only the figures its signal carries and the
 * bars it is handed (`InsightBars`, the code's `INSIGHT_BARS`), never a name of a workflow, step, agent or check, so every factory is
 * judged alike. A rule that compares with the window before is quiet where that window has no figure: nothing counted shows no change.
 * Every figure and bar is a whole number (a count, a time in ms, a ratio in percent, a rise in hundredths of a call): tsverify proves
 * arithmetic only where a double holds the result exactly, which it asks of whole numbers, so the code rounds the stats' figures to
 * them first.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { StatsInsightAction, StatsInsightKind } from 'objects';

/**
 * An agent's refused calls and measured tries over the range and over the window before: only the tries whose refused calls were
 * measured count, so a rate is the calls over those tries, and a window with none has no rate.
 */
export type AgentBlockedSignal = {
  readonly rule: 'agent-blocked-more';
  readonly tries: number;
  readonly denied: number;
  readonly beforeTries: number;
  readonly beforeDenied: number;
};

/** The runs finished in the range and in the window before, and the whole ms each was at work on average (its sessions and its
 * checks), null where nothing measured it. */
export type RunsSlowerSignal = {
  readonly rule: 'runs-slower';
  readonly runs: number;
  readonly timePerRun: number | null;
  readonly beforeRuns: number;
  readonly beforeTimePerRun: number | null;
};

/** A step's tries in the range whose checks came to a verdict, and how many of those refused. */
export type ChecksFailSignal = { readonly rule: 'checks-fail'; readonly verdicts: number; readonly refused: number };

/**
 * One call refused in one step over the range: how many times, in how many runs, over how many days, and whether the call names what it
 * ran (a program, a path), so that allowing it allows that alone.
 */
export type CallBlockedSignal = {
  readonly rule: 'call-blocked-often';
  readonly count: number;
  readonly runs: number;
  readonly days: number;
  readonly narrow: boolean;
};

/** A signal of the stats, one per rule. */
export type InsightSignal = AgentBlockedSignal | RunsSlowerSignal | ChecksFailSignal | CallBlockedSignal;

/** The bars each rule is judged by, each a whole number. */
export type InsightBars = {
  /** The fewest tries in the range an agent is judged on. */
  readonly minTries: number;
  /** The percent of the window before's calls refused a try that the range's must reach. */
  readonly blockedPercent: number;
  /** How many hundredths of a call more a try than the window before the range's must reach. */
  readonly blockedRise: number;
  /** The fewest runs finished in each window that runs are compared on. */
  readonly minRuns: number;
  /** The percent of the window before's time a run that the range's must reach. */
  readonly slowerPercent: number;
  /** The fewest verdicts a step's checks are judged on. */
  readonly minVerdicts: number;
  /** The percent of verdicts, from 0 to 99, the refusals must be more than. */
  readonly failingPercent: number;
  /** The refusals of one call a day of the range it must reach. */
  readonly callsADay: number;
  /** The fewest runs one call must have been refused in. */
  readonly minCallRuns: number;
};

/** What a signal is when it is an Insight: its kind and its action; null where it is none. */
export type InsightVerdict = { readonly kind: StatsInsightKind; readonly action: StatsInsightAction } | null;

/** A count: a whole number from 0, far below any count a store holds, so its arithmetic is exact. */
const aCount = (n: number) => Number.isInteger(n) && n >= 0 && n <= 4_000_000_000;

/** A measure: a whole number from 0, up to 4,000,000,000 (46 days in ms), so that its product with a bar is exact. */
const aMeasure = (n: number) => aCount(n);

/** A tally of an agent's tries or calls: a whole number up to 1,000,000, so that the products of two and a bar are exact. */
const aTally = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1_000_000;

/** A measure, or null where nothing measured it. */
const aMeasureOrNone = (n: number | null) => n === null || aMeasure(n);

/** Whether a signal's figures are what the stats can hand: counts whole, measures from 0, a part never more than its whole. */
const aSignal = (s: InsightSignal) => {
  switch (s.rule) {
    case 'agent-blocked-more':
      return aTally(s.tries) && aTally(s.denied) && aTally(s.beforeTries) && aTally(s.beforeDenied);
    case 'runs-slower':
      return aCount(s.runs) && aCount(s.beforeRuns) && aMeasureOrNone(s.timePerRun) && aMeasureOrNone(s.beforeTimePerRun);
    case 'checks-fail':
      return aCount(s.verdicts) && aCount(s.refused) && s.refused <= s.verdicts;
    default:
      return aCount(s.count) && aCount(s.runs) && aCount(s.days) && s.days >= 1 && s.runs <= s.count;
  }
};

/** A bar: a whole number from 0 up to 1,000, so that its product with figures is exact. */
const aBar = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1_000;

/** Whether the bars can be met and missed: whole numbers, counts at least 1, percents of ratios at least 100, a share under 100. */
const someBars = (b: InsightBars) =>
  aBar(b.minTries) &&
  b.minTries >= 1 &&
  aBar(b.blockedPercent) &&
  b.blockedPercent >= 100 &&
  aBar(b.blockedRise) &&
  b.blockedRise > 0 &&
  aBar(b.minRuns) &&
  b.minRuns >= 1 &&
  aBar(b.slowerPercent) &&
  b.slowerPercent > 100 &&
  aBar(b.minVerdicts) &&
  b.minVerdicts >= 1 &&
  aBar(b.failingPercent) &&
  b.failingPercent < 100 &&
  aBar(b.callsADay) &&
  b.callsADay > 0 &&
  aBar(b.minCallRuns) &&
  b.minCallRuns >= 1;

/**
 * An agent refused far more calls a try than in the window before: by the ratio and the rise both, over enough measured tries. Compared
 * as cross-products of the counts, so no rate is rounded before it meets a bar.
 */
const blockedFarMore = (s: AgentBlockedSignal, b: InsightBars) =>
  s.tries >= b.minTries &&
  s.beforeTries > 0 &&
  100 * s.denied * s.beforeTries >= b.blockedPercent * s.beforeDenied * s.tries &&
  100 * (s.denied * s.beforeTries - s.beforeDenied * s.tries) >= b.blockedRise * s.tries * s.beforeTries;

/** Runs taking much longer than in the window before, each window with enough runs and a time measured. */
const muchSlower = (s: RunsSlowerSignal, b: InsightBars) =>
  s.runs >= b.minRuns &&
  s.beforeRuns >= b.minRuns &&
  s.timePerRun !== null &&
  s.beforeTimePerRun !== null &&
  s.beforeTimePerRun > 0 &&
  100 * s.timePerRun >= b.slowerPercent * s.beforeTimePerRun;

/** A step's checks refusing more than the share of its verdicts, over enough verdicts. */
const mostlyFailing = (s: ChecksFailSignal, b: InsightBars) =>
  s.verdicts >= b.minVerdicts && 100 * s.refused > b.failingPercent * s.verdicts;

/** One call refused at least the bar a day of the range, in enough runs. */
const refusedOften = (s: CallBlockedSignal, b: InsightBars) => s.count >= b.callsADay * s.days && s.runs >= b.minCallRuns;

const insightSpec = spec<(signal: InsightSignal, bars: InsightBars) => InsightVerdict>({
  requires: ({ input: [signal, bars] }) => aSignal(signal) && someBars(bars),
  ensures: {
    agentBlockedAtItsBar: {
      description:
        'An agent is an Insight exactly when it was refused far more calls a try than in the window before, by the ratio and the rise both, over enough tries',
      condition: ({ input: [s, b], output }) => s.rule !== 'agent-blocked-more' || (output !== null) === blockedFarMore(s, b),
    },
    runsSlowerAtItsBar: {
      description:
        'Runs are an Insight exactly when they took the ratio or more of the time a run of the window before took, each window with enough runs',
      condition: ({ input: [s, b], output }) => s.rule !== 'runs-slower' || (output !== null) === muchSlower(s, b),
    },
    checksFailAtItsBar: {
      description: "A step's checks are an Insight exactly when they refused more than the share of their verdicts, over enough verdicts",
      condition: ({ input: [s, b], output }) => s.rule !== 'checks-fail' || (output !== null) === mostlyFailing(s, b),
    },
    callBlockedAtItsBar: {
      description: 'A call refused in a step is an Insight exactly when it was refused the bar a day of the range or more, in enough runs',
      condition: ({ input: [s, b], output }) => s.rule !== 'call-blocked-often' || (output !== null) === refusedOften(s, b),
    },
    noChangeWithoutABefore: {
      description:
        'A rule that compares with the window before says nothing where that window has no figure: nothing counted shows no change',
      condition: ({ input: [s], output }) =>
        output === null ||
        (s.rule === 'agent-blocked-more' ? s.beforeTries > 0 : s.rule === 'runs-slower' ? s.beforeTimePerRun !== null : true),
    },
    blockingIsAccess: {
      description: 'An agent refused more often, and a call refused many times, are of access',
      condition: ({ input: [s], output }) =>
        output === null || (s.rule !== 'agent-blocked-more' && s.rule !== 'call-blocked-often') || output.kind === 'access',
    },
    slowRunsAreSpeed: {
      description: 'Runs taking longer are of speed',
      condition: ({ input: [s], output }) => output === null || s.rule !== 'runs-slower' || output.kind === 'speed',
    },
    failingChecksAreQuality: {
      description: "A step's checks failing are of quality",
      condition: ({ input: [s], output }) => output === null || s.rule !== 'checks-fail' || output.kind === 'quality',
    },
    anAgentBlockedMoreIsReviewed: {
      description: "An agent refused more often asks a person to review that agent's access",
      condition: ({ input: [s], output }) => output === null || s.rule !== 'agent-blocked-more' || output.action === 'review-access',
    },
    slowRunsAreSeen: {
      description: 'Runs taking longer link to the runs',
      condition: ({ input: [s], output }) => output === null || s.rule !== 'runs-slower' || output.action === 'see-runs',
    },
    failingChecksAreSeen: {
      description: "A step's checks failing link to the checks",
      condition: ({ input: [s], output }) => output === null || s.rule !== 'checks-fail' || output.action === 'see-checks',
    },
    aNarrowCallIsAllowed: {
      description: 'A call refused many times that names what it ran is offered to be allowed, that alone',
      condition: ({ input: [s], output }) => output === null || s.rule !== 'call-blocked-often' || !s.narrow || output.action === 'allow',
    },
    aBroadCallIsNeverAllowedWhole: {
      description: 'A call refused many times that names nothing it ran is never offered to be allowed whole: its access is reviewed',
      condition: ({ input: [s], output }) =>
        output === null || s.rule !== 'call-blocked-often' || s.narrow || output.action === 'review-access',
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type InsightOf = Implementation<typeof insightSpec>;
