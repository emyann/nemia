/**
 * What `GET /api/stats` answers for each view but the whole read (`view` of `all`, `Stats`' first member): a light `headline`,
 * `factories` (every factory side by side and the machine), and one for each tab of a factory's Stats page. Each compares its range
 * with the same number of UTC days just before it (`before`), and carries no tallies. A figure of the window before is null where that
 * window counted nothing, so it shows no change; a number nothing measured is null, never 0. A row is keyed by the names the facts
 * carry, never by a name of this repository's team. Pure.
 */
import { Schema } from 'effect';
import { describedNumber } from './meta.ts';
import { STATS_ACTIVITIES, STATS_INSIGHT_ACTIONS, STATS_INSIGHT_KINDS, STATS_INSIGHT_RULES, STATS_SESSION_KINDS } from './words.ts';
import { STATS_MARK_KINDS, StatsHeadline, StatsHealth } from './stats-read.ts';

const text = (description: string) => Schema.String.annotate({ description });
const count = describedNumber;
const measured = (description: string) => Schema.NullOr(Schema.Number).annotate({ description });
const verdicts = (description: string) =>
  Schema.Struct({
    passed: count('Its tries whose check passed.'),
    refused: count('Its tries whose check refused.'),
    unfinished: count('Its tries whose check had not ended.'),
  }).annotate({ description });
const list = <S extends Schema.Top>(item: S, description: string) => Schema.Array(item).annotate({ description });

/** The head every view carries: the range, the filters kept and the runs left out. */
const head = <V extends string>(view: V) => ({
  view: Schema.Literal(view).annotate({ description: 'The view this answer is of.' }),
  from: Schema.NullOr(Schema.String).annotate({ description: 'The first day of the range, as YYYY-MM-DD; null where no fact has a day.' }),
  to: text('The last day of the range, as YYYY-MM-DD.'),
  filters: Schema.Record(Schema.String, Schema.String).annotate({
    description: 'The filters the facts were kept by, each a name and its value.',
  }),
  unreadable: list(Schema.String, 'The ids of the runs that did not read.'),
});

/** What a tab view adds to the head: the window before the range, null where the range has no first day. */
const compared = {
  before: Schema.NullOr(
    Schema.Struct({ from: text('The first day of the window before.'), to: text('The last day of the window before.') }),
  ).annotate({
    description: 'The same number of UTC days just before the range, both ends included; null where the range has no first day.',
  }),
};

/** A change to what a run froze, in the range. */
export const StatsMark = Schema.Struct({
  day: text('The UTC day of the run that froze it.'),
  kind: Schema.Literals(STATS_MARK_KINDS).annotate({ description: 'What changed: a step, an agent or a skill.' }),
  name: text('The name of what changed.'),
  run: text('The run that froze it.'),
  since: text('The run it is compared with.'),
});
export type StatsMark = typeof StatsMark.Type;

const marks = { marks: list(StatsMark, 'The changes to what runs froze on the days of the range, by day.') };

/** `view=headline`: the range's headline numbers and its marks, what a small reader of the board draws. */
export const StatsHeadlineView = Schema.Struct({
  ...head('headline'),
  total: StatsHeadline.annotate({ description: 'The headline numbers of every fact kept over the range.' }),
  ...marks,
});
export type StatsHeadlineView = typeof StatsHeadlineView.Type;

/** What the quota windows and the factory's counts are in the overview. */
const Factory = Schema.Struct({
  workflows: count('How many workflows the factory has.'),
  agents: count('How many agents the factory has.'),
});

/** A finding of the overview, worked out by a fixed rule over the range and the window before it. */
export const StatsInsight = Schema.Struct({
  rule: Schema.Literals(STATS_INSIGHT_RULES).annotate({ description: 'The fixed rule that found it.' }),
  kind: Schema.Literals(STATS_INSIGHT_KINDS).annotate({ description: 'What it is of: access, speed or quality.' }),
  action: Schema.Literals(STATS_INSIGHT_ACTIONS).annotate({ description: 'What it offers to do about it.' }),
  finding: text('What was found, in a sentence.'),
  detail: text('Why, in a sentence: the figures behind it.'),
  agent: Schema.NullOr(Schema.String).annotate({ description: 'The agent it is about; null where it is about none.' }),
  step: Schema.NullOr(Schema.String).annotate({ description: 'The step it is about; null where it is about none.' }),
  call: Schema.NullOr(Schema.String).annotate({ description: 'The call it is about; null where it is about none.' }),
});
export type StatsInsight = typeof StatsInsight.Type;

/** `view=overview`. */
export const StatsOverview = Schema.Struct({
  ...head('overview'),
  ...compared,
  range: StatsHeadline.annotate({ description: 'The headline numbers over the range.' }),
  previous: Schema.NullOr(StatsHeadline).annotate({
    description: 'The headline numbers over the window before; null where it counted nothing.',
  }),
  days: list(
    Schema.Struct({ ...StatsHeadline.fields, day: text('The UTC day.') }),
    'A headline for each day from the window before through the range.',
  ),
  steps: list(
    Schema.Struct({
      step: text('The step.'),
      agent: Schema.NullOr(Schema.String).annotate({ description: "The step's agent; null where it names none." }),
      tries: count('Its tries in the range.'),
      costUsd: measured('What they cost, in US dollars; null where none was measured.'),
      checks: verdicts('Its tries by the verdict of their checks.'),
    }),
    'A row per step and agent over the range.',
  ),
  agents: list(
    Schema.Struct({
      agent: Schema.NullOr(Schema.String).annotate({ description: 'The agent; null for a step that names none.' }),
      tries: count('Its tries in the range.'),
      deniedPerTry: measured('The mean calls refused a try, those nobody judged left out; null where none was measured.'),
      before: measured(
        'The mean calls refused a try, those nobody judged left out, over the window before; null where that counted nothing.',
      ),
    }),
    'A row per agent over the range.',
  ),
  ...marks,
  insights: list(
    StatsInsight,
    'What fixed rules find over the range and the window before: at most three for each rule, in the order of the rules, strongest first.',
  ),
  quota: list(
    Schema.Struct({
      harness: text('The harness that reported the window.'),
      window: text('The window, as the harness names it.'),
      latest: count('The latest use of it, in percent.'),
      peak: count('The highest use of it over the range, in percent.'),
    }),
    'Each harness quota window the system reported over the range.',
  ),
  factory: Schema.NullOr(Factory).annotate({
    description: "The factory's workflow and agent counts; null where the read is not of one factory.",
  }),
});
export type StatsOverview = typeof StatsOverview.Type;

/** `view=factories`: every factory side by side against the window before, and the machine they share. */
export const StatsFactories = Schema.Struct({
  ...head('factories'),
  ...compared,
  range: StatsHeadline.annotate({ description: 'The headline numbers of every factory together over the range.' }),
  previous: Schema.NullOr(StatsHeadline).annotate({
    description: 'The headline numbers of every factory together over the window before; null where it counted nothing.',
  }),
  days: list(
    Schema.Struct({ ...StatsHeadline.fields, day: text('The UTC day.') }),
    'A headline of every factory together for each day from the window before through the range.',
  ),
  factories: list(
    Schema.Struct({
      factory: text('The factory, by the name its facts carry.'),
      range: StatsHeadline.annotate({ description: "The factory's headline numbers over the range." }),
      before: Schema.NullOr(StatsHeadline).annotate({
        description: "The factory's headline numbers over the window before; null where it had no run and no try there.",
      }),
    }),
    'A row per factory with a run or a try in the range or the window before, the most spent first, then by name; a factory whose spend was not measured last.',
  ),
  machine: StatsHealth.annotate({
    description: 'The system the factories share: its load, its queue and each quota window, over the range.',
  }),
});
export type StatsFactories = typeof StatsFactories.Type;

/** A refused call, with its count: a call nobody judged is in none. */
const Denial = Schema.Struct({
  call: text('The call refused; one nobody judged is not counted.'),
  count: count('How many times.'),
  runs: count('In how many runs.'),
});

/** The memory of a set of sessions over the range, a step's tries or a long-lived session's attempts, each summarised the same way. */
const SessionsMemory = Schema.Struct({
  tries: count('How many tries ran a session of their own; for a long-lived session, how many of its attempts ended.'),
  measured: count('How many of those had a peak measured.'),
  medianBytes: measured('The median peak, in bytes.'),
  p90Bytes: measured('The 90th percentile of the peaks, in bytes.'),
  maxBytes: measured('The highest peak, in bytes.'),
  askedBytes: measured('What admission counted the latest at, in bytes.'),
  aboveAsked: count('How many peaked above what they were counted at.'),
  inUse: Schema.Struct({
    measured: count('How many of those had the most they held in use measured, file cache left out.'),
    medianBytes: measured('The median of the most each held in use, in bytes.'),
    p90Bytes: measured('The 90th percentile of the most each held in use, in bytes.'),
    maxBytes: measured('The most any held in use, in bytes.'),
    aboveAsked: count('How many held more in use than they were counted at.'),
  }).annotate({ description: 'The same of the memory each session held in use, file cache left out.' }),
});

/** A long-lived session of no run, and the memory of its attempts that ended in the range under a memory limit. */
export const StatsSession = Schema.Struct({
  kind: Schema.Literals(STATS_SESSION_KINDS).annotate({
    description: "What it is: an agent, as Nemia's own session, a factory's program, or a task filed with no token of the store's.",
  }),
  name: text("The agent's or the program's name; a task's id."),
  factory: Schema.NullOr(Schema.String).annotate({ description: 'The factory it works in; null for one of no factory.' }),
  memory: SessionsMemory.annotate({ description: "The memory of its attempts, summarised as a step's tries are." }),
});
export type StatsSession = typeof StatsSession.Type;

/** What the whole read and the steps view answer of the long-lived sessions. */
export const statsSessions = list(
  StatsSession,
  'A row per long-lived session of no run whose attempts ended in the range, by kind and name; none where a filter asks for what only a run has.',
);

/** `view=steps`. */
export const StatsSteps = Schema.Struct({
  ...head('steps'),
  ...compared,
  steps: list(
    Schema.Struct({
      step: text('The step.'),
      agent: Schema.NullOr(Schema.String).annotate({ description: "The step's agent; null where it names none." }),
      workflows: list(Schema.String, 'The workflows whose runs it is of.'),
      tries: count('Its tries in the range.'),
      costUsd: measured('What they cost, in US dollars; null where none was measured.'),
      costTries: count('How many of them had a cost measured.'),
      ranMs: measured('Their session and check run time, in ms; null where none was measured.'),
      gateWaitMs: measured('The mean wait for a person at a gate, in ms; null where none was measured.'),
      checks: verdicts('Its tries by the verdict of their checks.'),
      deniedPerTry: measured('The mean calls refused a try, those nobody judged left out; null where none was measured.'),
      denials: list(Denial, 'The five calls refused most, most first; one nobody judged is not counted.'),
      checkRows: list(
        Schema.Struct({
          workflow: text('The workflow.'),
          check: text('The check, by name.'),
          count: count('How many tries ran it to a verdict.'),
          medianMs: measured('The median ms it ran.'),
          p90Ms: measured('The 90th percentile of the ms it ran.'),
          refused: count('The share of those tries it refused, from 0 to 1.'),
        }),
        'Each check of the step.',
      ),
      memory: Schema.NullOr(SessionsMemory).annotate({
        description: "The step's sessions' memory; null where no try ran a session of its own.",
      }),
      before: Schema.NullOr(
        Schema.Struct({
          tries: count('Its tries in the window before.'),
          costUsd: measured('Their cost.'),
          ranMs: measured('Their run time.'),
          gateWaitMs: measured('Their mean gate wait.'),
          deniedPerTry: measured('Their mean calls refused, those nobody judged left out.'),
        }),
      ).annotate({ description: 'The same figures over the window before; null where that counted nothing.' }),
    }),
    'A row per step and agent.',
  ),
  sessions: statsSessions,
});
export type StatsSteps = typeof StatsSteps.Type;

/** `view=agents`. */
export const StatsAgents = Schema.Struct({
  ...head('agents'),
  ...compared,
  agents: list(
    Schema.Struct({
      agent: Schema.NullOr(Schema.String).annotate({ description: 'The agent; null for a step that names none.' }),
      steps: list(Schema.String, 'The steps it fills.'),
      tries: count('Its tries in the range.'),
      costUsd: measured('What they cost, in US dollars; null where none was measured.'),
      deniedPerTry: measured('The mean calls refused a try, those nobody judged left out; null where none was measured.'),
      skillsPerTry: measured('The mean skills a try loaded; null where none was measured.'),
      denials: list(
        Schema.Struct({
          ...Denial.fields,
          commands: list(
            Schema.Struct({
              command: text('The refused command, redacted and cut at 300 characters.'),
              count: count('How many times.'),
              runs: count('In how many runs.'),
            }),
            'The most frequent commands refused under the call.',
          ),
        }),
        'The five calls refused most, with their commands; one nobody judged is not counted.',
      ),
      skills: list(
        Schema.Struct({ skill: text('The skill.'), tries: count('The tries that loaded it.'), offered: measured('The tries offered it.') }),
        'The skills it was offered or loaded.',
      ),
      before: Schema.NullOr(
        Schema.Struct({
          tries: count('Its tries in the window before.'),
          costUsd: measured('Their cost.'),
          deniedPerTry: measured('Their mean calls refused, those nobody judged left out.'),
          skillsPerTry: measured('Their mean skills loaded.'),
        }),
      ).annotate({ description: 'The same figures over the window before; null where that counted nothing.' }),
    }),
    'A row per agent.',
  ),
  ...marks,
});
export type StatsAgents = typeof StatsAgents.Type;

/** `view=skills`. */
export const StatsSkills = Schema.Struct({
  ...head('skills'),
  ...compared,
  skills: list(
    Schema.Struct({
      skill: text('The skill.'),
      steps: list(Schema.String, 'The steps whose tries were offered or loaded it.'),
      offered: measured('The tries offered it; null where none measured what was offered.'),
      loaded: count('The tries that loaded it.'),
      loads: count('How many times it was loaded.'),
      loadRate: measured('The share of the tries offered it that loaded it, from 0 to 1; null where it was offered to none.'),
      listed: measured('The tokens of its listing; null where not read.'),
      perTurn: measured('The tokens it costs each turn; null where not read.'),
      rules: list(
        Schema.Struct({
          rule: text('The rule.'),
          says: text('What it says.'),
          kept: count('The tries that kept it.'),
          broken: count('The tries that broke it.'),
        }),
        'Each rule it declares.',
      ),
      before: Schema.NullOr(
        Schema.Struct({ offered: measured('The tries offered it.'), loaded: count('The tries that loaded it.') }),
      ).annotate({
        description: 'The same figures over the window before; null where that counted nothing.',
      }),
    }),
    'A row per skill.',
  ),
  ...marks,
});
export type StatsSkills = typeof StatsSkills.Type;

/** `view=checks`. */
export const StatsChecks = Schema.Struct({
  ...head('checks'),
  ...compared,
  checks: list(
    Schema.Struct({
      workflow: text('The workflow.'),
      step: text('The step.'),
      check: Schema.NullOr(Schema.String).annotate({
        description: "The check's name; null for all the step's checks together, by each try's verdict.",
      }),
      count: count('How many tries ran it to a verdict.'),
      medianMs: measured('The median ms it ran.'),
      p90Ms: measured('The 90th percentile of the ms it ran.'),
      refused: count('The share of those tries it refused, from 0 to 1.'),
      before: Schema.NullOr(
        Schema.Struct({ count: count('Its tries in the window before.'), refused: measured('The share it refused, from 0 to 1.') }),
      ).annotate({
        description: 'The same figures over the window before; null where that counted nothing.',
      }),
    }),
    'A row per check of each step, and one per step for them all.',
  ),
});
export type StatsChecks = typeof StatsChecks.Type;

const idleFigures = {
  measuredMs: count('The ms the daemon saw, at work or idle; time it was down is not in it.'),
  idleMs: count('The ms with no session and no check at work and none queued for a slot: the four reasons together.'),
  share: measured('The idle time over the time measured, from 0 to 1; null where nothing was measured.'),
  emptyMs: count('The idle ms with no run open and nothing queued.'),
  personMs: count('The idle ms with a run that asked something of a person.'),
  outsideMs: count('The idle ms with every open run waiting on something else: CI, a program or another run.'),
  heldMs: count('The idle ms with work kept back by the pause or for memory.'),
};

const idleOf = {
  now: Schema.NullOr(
    Schema.Struct({
      state: Schema.Literals(STATS_ACTIVITIES).annotate({
        description: 'At work (busy), or idle and why: held, waiting on a person, waiting outside, or empty.',
      }),
      since: text('When the idle time began, whatever its reasons since, or when the work did, as an ISO 8601 time.'),
    }),
  ).annotate({ description: 'What it is doing now; null where the daemon has not looked for two minutes.' }),
  range: Schema.Struct(idleFigures).annotate({ description: 'The figures over the range.' }),
  before: Schema.NullOr(Schema.Struct(idleFigures)).annotate({
    description: 'The same figures over the window before; null where nothing was measured there.',
  }),
  days: list(Schema.Struct({ day: text('The UTC day, as YYYY-MM-DD.'), ...idleFigures }), 'The figures of each day of the range.'),
};

/** `view=idle`: how long each factory, and all of them together, sat idle and why. */
export const StatsIdle = Schema.Struct({
  view: Schema.Literal('idle').annotate({ description: 'The view this answer is of.' }),
  from: text('The first day of the range, as YYYY-MM-DD: the first day measured where none was asked.'),
  to: text('The last day of the range, as YYYY-MM-DD.'),
  before: Schema.Struct({
    from: text('The first day of the window before.'),
    to: text('The last day of the window before.'),
  }).annotate({ description: 'The same number of UTC days just before the range, both ends included.' }),
  total: Schema.Struct(idleOf).annotate({
    description: 'All the factories together: idle while none of them was at work, measured on its own and never their sum.',
  }),
  factories: list(Schema.Struct({ factory: text('The factory.'), ...idleOf }), 'A row per factory measured, by name.'),
});
export type StatsIdle = typeof StatsIdle.Type;
