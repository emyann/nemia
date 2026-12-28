/**
 * What a reader of `GET /api/stats` reads off a group and the health it answers as JSON (`Stats`' `all`, `groups` and `health`): the
 * headline numbers, a row per day, per step, per change and per tally, each workflow
 * step's memory peaks, and the system's health over the range; and bytes as a person writes a memory quantity (`memoryBytesWord`),
 * which the peaks are said in here and on a step's filing. `nemia stats` decodes its answer's groups by these to print them; the `Stats`
 * answer keeps them as JSON, so these say what a reader takes of it and never narrow what the api sends. A number nothing measured is
 * null, never 0. Pure.
 */
import { Schema } from 'effect';
import { describedNumber } from './meta.ts';
import { RunClock } from './run-frame.ts';

const KI = 1024;
const MI = KI * KI;
const GI = MI * KI;

/**
 * A number of bytes as a Kubernetes binary quantity a person can type back into `memory:`: a whole number of `Gi` as `4Gi`, one decimal at
 * or past 1Gi (`3.7Gi`), whole `Mi` below that, rounded, and whole `Ki` below 1Mi, rounded up.
 * @param n The number of bytes.
 */
export const memoryBytesWord = (n: number) => {
  if (n >= GI) return Number.isInteger(n / GI) ? `${n / GI}Gi` : `${(Math.round((n / GI) * 10) / 10).toString()}Gi`;
  if (n >= MI) return `${Math.round(n / MI)}Mi`;
  return `${Math.ceil(n / KI)}Ki`;
};

/** A number, or null where nothing measured it. */
const Measured = Schema.NullOr(Schema.Number);

/** The numbers of a group, a day or a tile: runs, merges, rounds, cost and time per merged run, tries and waits. */
export const StatsHeadline = Schema.Struct({
  runs: describedNumber('The runs that finished on the days counted.'),
  merged: Measured.annotate({ description: 'How many of them merged; null where none recorded whether it merged.' }),
  rounds: Measured.annotate({ description: 'The mean rounds a loop took to its approval; null where no loop ended.' }),
  costPerMerged: Measured.annotate({ description: 'The mean cost of a merged run, in US dollars; null where none was measured.' }),
  timePerMerged: Measured.annotate({
    description: 'The mean ms a merged run was at work, its sessions and its checks; null where none was measured.',
  }),
  tries: describedNumber('The tries that ended on the days counted.'),
  refused: describedNumber('How many of those had a check that refused.'),
  gateWaitMs: Measured.annotate({ description: 'The mean ms a try waited at a gate for a person; null where none was measured.' }),
  deniedPerTry: Measured.annotate({
    description: 'The mean calls refused a try, those nobody judged left out; null where no try measured them.',
  }),
  skillsPerTry: Measured.annotate({ description: 'The mean skills a try loaded; null where no try measured them.' }),
  spentUsd: Measured.annotate({
    description: 'What the tries in range cost, in US dollars: the sum of those measured; null where none was.',
  }),
  costPerRun: Measured.annotate({ description: 'The mean cost of a finished run in range, in US dollars; null where none was measured.' }),
  timePerRun: Measured.annotate({
    description: 'The mean ms a finished run in range was at work, its sessions and its checks; null where none was measured.',
  }),
  clock: Schema.NullOr(RunClock).annotate({
    description: 'Where the wall time of the finished runs in range went, the mean of each part; null where none was measured.',
  }),
});
export type StatsHeadline = typeof StatsHeadline.Type;

/** A tile: a headline over the days from `from` to `to`: the range, or the same number of days just before it. */
const StatsTile = Schema.Struct({ ...StatsHeadline.fields, from: Schema.String, to: Schema.String });

/** The kinds of what a run froze that a change mark names. */
export const STATS_MARK_KINDS = ['step', 'agent', 'skill'] as const;

/**
 * A step and agent's row: its tries, their time and cost, its checks' verdicts, its gate wait, the calls it was refused (those nobody
 * judged left out) and its skills.
 */
export const StatsStepRow = Schema.Struct({
  step: Schema.String,
  agent: Schema.NullOr(Schema.String),
  tries: Schema.Number,
  ranMs: Measured,
  checkMs: Measured,
  costUsd: Measured,
  costTries: Schema.Number,
  checks: Schema.Struct({ passed: Schema.Number, refused: Schema.Number, unfinished: Schema.Number }),
  gateWaitMs: Measured,
  deniedCalls: Measured,
  deniedTries: Schema.Number,
  denials: Schema.Array(
    Schema.Struct({
      call: Schema.String,
      count: Schema.Number,
      runs: Schema.Number.annotate({ description: 'The distinct runs the call was refused in.' }),
      commands: Schema.Array(
        Schema.Struct({
          command: Schema.String.annotate({
            description:
              'The refused command, with assignment values, secret-named flags, URL credentials and auth headers removed, cut at 300 characters.',
          }),
          count: Schema.Number.annotate({ description: 'How many times it was refused.' }),
          runs: Schema.Number.annotate({ description: 'The distinct runs it was refused in.' }),
        }),
      ).annotate({ description: 'The three most frequent commands refused under the call, most first.' }),
    }),
  ),
  skillLoads: Measured,
  skillTries: Schema.Number,
  skills: Schema.Array(
    Schema.Struct({
      skill: Schema.String,
      count: Schema.Number,
      tries: Schema.Number,
      offered: Measured.annotate({
        description: 'How many tries were offered the skill; null where no try measured the skills it was offered.',
      }),
      listed: Measured.annotate({
        description:
          "The tokens of the skill's name and description in the step's listing, on its latest try in range; null where not read.",
      }),
      perTurn: Measured.annotate({ description: 'The tokens the skill costs each turn of a session offered it; null where not read.' }),
      touched: Measured,
      loadedWhenTouched: Measured,
    }),
  ),
  listing: Schema.Struct({
    tokens: Schema.Number.annotate({ description: "The tokens of the step's skill listing on its latest try in range." }),
    unread: Schema.Number.annotate({
      description: 'How many of the skills it was offered could not be read, and are left out of `tokens`.',
    }),
    budget: Measured.annotate({
      description:
        'The tokens its harness lets the listing fill before descriptions are cut; null where the harness declares none or no context window was filed.',
    }),
  }).annotate({ description: "How full the step's skill listing is against its harness's own budget." }),
  rules: Schema.Array(Schema.Struct({ skill: Schema.String, rule: Schema.String, kept: Schema.Number, broken: Schema.Number })),
  pictures: Schema.optionalKey(
    Schema.NullOr(
      Schema.Struct({
        handed: Schema.Number.annotate({ description: 'How many pictures its first tries were handed.' }),
        shown: Schema.Number.annotate({ description: 'How many of them were shown in the first message of their sessions.' }),
      }),
    ).annotate({
      description: 'The pictures handed to its first tries and those shown in their first message, summed; null where none was handed.',
    }),
  ),
});
export type StatsStepRow = typeof StatsStepRow.Type;

/** A tally's cell: its sum, null where no try measured it, and the tries it was measured on. */
const TallyCell = Schema.Struct({
  sum: Measured,
  tries: Schema.Number,
  runs: Schema.Number.annotate({ description: 'The distinct runs whose measured value is above 0.' }),
});

/** A group of runs' stats: its headline, a row per day, per step, the tiles, the change marks, and the tallies. */
export const StatsGroup = Schema.Struct({
  total: StatsHeadline,
  days: Schema.Array(Schema.Struct({ ...StatsHeadline.fields, day: Schema.String })),
  steps: Schema.Array(StatsStepRow),
  tiles: Schema.Struct({
    last: StatsTile,
    before: Schema.NullOr(StatsTile).annotate({
      description: 'The same over the days just before the range; null where they counted no run and no try.',
    }),
  }),
  marks: Schema.Array(
    Schema.Struct({
      day: Schema.String,
      kind: Schema.Literals(STATS_MARK_KINDS),
      name: Schema.String,
      run: Schema.String,
      since: Schema.String,
    }),
  ),
  tallies: Schema.Array(
    Schema.Struct({
      step: Schema.String,
      tally: Schema.String,
      total: TallyCell,
      days: Schema.Array(Schema.Struct({ ...TallyCell.fields, day: Schema.String })),
    }),
  ),
  talliesLeft: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        step: Schema.String.annotate({ description: 'The step whose tally key it is.' }),
        key: Schema.String.annotate({ description: 'The tally key, its values named <key>=<value> in tallies.' }),
        values: Schema.Number.annotate({ description: 'How many of its values tallies leaves out.' }),
        sum: Measured.annotate({ description: 'The sums of the values left out, added up; null where none was measured.' }),
      }),
    ).annotate({
      description:
        'Each step and tally key with more values than tallies keeps (its 10 most counted): how many it leaves out and their sum. Ask the key with tally to get every value.',
    }),
  ),
  checks: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        workflow: Schema.String.annotate({ description: 'The workflow whose step the check is of.' }),
        step: Schema.String.annotate({ description: 'The step the check is of.' }),
        check: Schema.String.annotate({ description: "The check's name: check for a step's check: line." }),
        count: Schema.Number.annotate({ description: 'How many tries ran it to a verdict.' }),
        medianMs: Schema.NullOr(Schema.Number).annotate({ description: 'The median ms it ran; null where none was measured.' }),
        p90Ms: Schema.NullOr(Schema.Number).annotate({
          description: 'The 90th percentile of the ms it ran, nearest rank; null where none was measured.',
        }),
        refused: Schema.Number.annotate({ description: 'The share of those tries it refused, from 0 to 1.' }),
      }),
    ).annotate({
      description: 'Each check of each step the tries ran, by name: its count, its median and p90 time, and how often it refused.',
    }),
  ),
  memory: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        workflow: Schema.String.annotate({ description: 'The workflow whose step the sessions ran.' }),
        step: Schema.String.annotate({ description: 'The step whose sessions ran.' }),
        tries: Schema.Number.annotate({ description: 'How many tries ran a session of their own.' }),
        measured: Schema.Number.annotate({
          description: 'How many of those had a peak measured: a peak is kept only for a session run under a memory limit.',
        }),
        medianBytes: Schema.NullOr(Schema.Number).annotate({ description: 'The median peak, in bytes; null where none was measured.' }),
        p90Bytes: Schema.NullOr(Schema.Number).annotate({
          description: 'The 90th percentile of the peaks, nearest rank, in bytes; null where none was measured.',
        }),
        maxBytes: Schema.NullOr(Schema.Number).annotate({ description: 'The highest peak, in bytes; null where none was measured.' }),
        askedBytes: Schema.NullOr(Schema.Number).annotate({
          description:
            'What admission counted the latest of those sessions at, in bytes: its request, else its limit; null where it does not say.',
        }),
        aboveAsked: Schema.Number.annotate({ description: 'How many measured sessions peaked above what admission counted them at.' }),
        inUse: Schema.Struct({
          measured: Schema.Number.annotate({
            description:
              'How many of those had the most they held in use measured, file cache left out: kept only for a session run under a memory limit.',
          }),
          medianBytes: Schema.NullOr(Schema.Number).annotate({
            description: 'The median of the most each held in use, in bytes; null where none was measured.',
          }),
          p90Bytes: Schema.NullOr(Schema.Number).annotate({
            description: 'The 90th percentile of the most each held in use, nearest rank, in bytes; null where none was measured.',
          }),
          maxBytes: Schema.NullOr(Schema.Number).annotate({
            description: 'The most any held in use, in bytes; null where none was measured.',
          }),
          aboveAsked: Schema.Number.annotate({
            description: 'How many measured sessions held more in use than admission counted them at.',
          }),
        }).annotate({
          description: 'The same of the memory each session held in use, file cache left out: sampled, so a lower bound of what it held.',
        }),
      }),
    ).annotate({
      description:
        "Each workflow step's sessions' memory peaks: the median, p90 and highest, what they ask, and how many passed it. A read: nothing is set from it.",
    }),
  ),
});
export type StatsGroup = typeof StatsGroup.Type;

/** A group of `by`'s, under its key: null where its runs have none. */
export const StatsKeyedGroup = Schema.Struct({ ...StatsGroup.fields, key: Schema.NullOr(Schema.String) });
export type StatsKeyedGroup = typeof StatsKeyedGroup.Type;

/** A measure of the system's health, described: a number, or null where none was kept. */
const said = (description: string) => Measured.annotate({ description });

/** The system's health over the range: a pass's time, the store, the queue, the load, and each quota window. */
export const StatsHealth = Schema.Struct({
  pass: Schema.Struct({
    p50: said("The median ms of a daemon's pass; null where none was kept."),
    p95: said("The 95th percentile of the ms of a daemon's pass; null where none was kept."),
  }).annotate({ description: "How long a daemon's pass took over the range." }),
  runs: said('The most runs the store held over the range; null where none was kept.'),
  reads: said('The 95th percentile of the journal reads a pass made; null where none was kept.'),
  load: Schema.Struct({
    p95: said("The 95th percentile of the machine's load per core; null where none was kept."),
    max: said('The highest load per core the machine reached; null where none was kept.'),
  }).annotate({ description: "The machine's load per core over the range." }),
  queued: said('The most sessions waiting for a slot at once over the range; null where none was kept.'),
  waitMs: said('The longest ms a session waited for a slot over the range; null where none was kept.'),
  checkLoad: said('The median load when a check started; null where none was kept.'),
  quota: Schema.Array(
    Schema.Struct({
      harness: Schema.String.annotate({ description: 'The harness that reported the window.' }),
      window: Schema.String.annotate({ description: 'The window, as the harness names it.' }),
      latest: describedNumber('The latest use of it, in percent.'),
      peak: describedNumber('The highest use of it over the range, in percent.'),
    }),
  ).annotate({ description: 'Each harness quota window the system reported over the range.' }),
});
export type StatsHealth = typeof StatsHealth.Type;
