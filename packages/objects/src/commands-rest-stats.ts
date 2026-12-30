/**
 * The words of `nemia stats`: the flow numbers of every run in the store. Its check refuses what the stats' query refuses of a command
 * line before anything is read, in the flags' names: a value left out, a key to go by that is none, a day that is none, days out of
 * order. A label query's grammar is the api's to judge. Pure.
 */
import type { Args, CommandWords } from './command.ts';
import { PRINTS, selectorFlag } from './commands-flags.ts';
import { STATS_BY, STATS_VIEWS } from './words.ts';

/** A key of what `nemia stats` is given a flag for: the days, the key to go by, and a filter per key. */
type StatsKey = 'view' | 'from' | 'to' | 'by' | 'tally' | (typeof STATS_BY)[number];

/** The value flags `nemia stats` takes, by the query key each sets, and what each takes. */
const TAKES: Readonly<Record<StatsKey, string>> = {
  view: `what to answer: ${STATS_VIEWS.join(', ')}; all by default, and only all takes --by and --tally`,
  from: 'a day, YYYY-MM-DD in UTC: the first day counted',
  to: 'a day, YYYY-MM-DD in UTC: the last day counted',
  by: `what the rows go by: ${STATS_BY.join(', ')}`,
  tally: 'a tally key, such as workedOut.topic: every value of it, not only the 10 most counted',
  agent: "an agent's name: only the steps it fills",
  step: "a step's name: only that step",
  factory: "a factory's name: only its runs",
  workflow: "a workflow folder's name: only its runs",
  repo: "a repository's path, as a run's record names it: only its runs",
};

/** The query keys `nemia stats` takes a flag for, in the order its help says them. */
export const STATS_KEYS = Object.keys(TAKES) as readonly StatsKey[];

/** A `nemia stats` flag's refusal of a value left out, empty, or given apart as a flag. */
const statsTakes = (key: string) => `--${key} takes ${TAKES[key as StatsKey] ?? 'a value'}`;

/** What `nemia stats --help` prints: what it counts, each flag and what it takes, and how it prints. */
export const STATS_MANUAL = `nemia stats [--view <view>] [--from <day>] [--to <day>] [--by <key>] [--tally <key>] [--agent|--step|--factory|--workflow|--repo <value>] [-l <key>=<value>] [--line|--json]

The flow numbers of every run in the store, of every factory and repository: the runs finished and merged, the rounds
a loop took to its approval, the share of merged runs that merged on their first try, the cost and time of a merged
run, and per step its tries, their time and cost, its checks' verdicts and its waits at a gate. It prints tiles, the
range (--from, the first day with a fact by default, to --to, today by default) against the same number of days just before it, a row per UTC day, and a row per
step and agent. --view asks for one view instead: headline, factories (every factory side by side, with the machine), or a tab of the Stats page (overview, steps, agents,
skills, checks), printed as JSON, each against the days before it; the overview carries the Insights its fixed rules find.
--view idle says how long no session and no check was at work, all factories together and each on its own, and why: nothing queued,
waiting on a person, waiting outside (CI, a program, another run) or held (paused, or short of memory). Its share is of the time
measured, so time the daemon was down is in neither; only --factory filters it, and it is printed in words, a line per factory. A number nothing measured is
absent, "—" in words and null in JSON, never 0. A tally that counts each value of a key keeps the 10 most counted
values of each step, and says how many it left out; --tally answers one key whole, and only the whole read (--view all)
carries tallies.

${STATS_KEYS.map((key) => `  --${key.padEnd(10)}${TAKES[key]}`).join('\n')}
  -l          the runs whose labels it takes, given again for another (-l team=core)
  --line      one line, for a recap
  --json      the whole answer, as GET /api/stats gives it`;

/** The text under `key`, or undefined where none was given. */
const textIn = (args: Args, key: string) => {
  const value = args[key];
  return typeof value === 'string' ? value : undefined;
};

/** Whether `text` is a real day, `YYYY-MM-DD`, in UTC. */
const isDay = (text: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().slice(0, 10) === text;

/** The filters the idle time cannot be kept by: no run, step or agent has one. */
const IDLE_KEEPS_NOT = ['agent', 'step', 'workflow', 'repo', 'selector'] as const;

/**
 * What `--view` refuses: a view that is none, a flag only the whole read takes given with another view, and a filter the idle time takes
 * none of.
 * @param args The command line's arguments, by key.
 */
function viewRefusal(args: Args) {
  const view = textIn(args, 'view');
  if (view === undefined) return null;
  if (!(STATS_VIEWS as readonly string[]).includes(view))
    return `--view takes one of ${STATS_VIEWS.join(', ')}, not ${JSON.stringify(view)}.`;
  if (view === 'all') return null;
  const dropped = (['by', 'tally'] as const).find((key) => textIn(args, key) !== undefined) ?? (args.line === true ? 'line' : undefined);
  if (dropped) return `--${dropped} goes with the whole read: drop it, or drop --view ${view}.`;
  if (view !== 'idle') return null;
  const kept = IDLE_KEEPS_NOT.find((key) => args[key] !== undefined);
  return kept ? `--${kept} does not go with the idle time, which is a factory's: drop it, or keep one with --factory.` : null;
}

/**
 * What `nemia stats` refuses of its flags before anything is read, or null: a value empty or starting `--`, in what the flag takes; a key
 * to go by that is not one of `STATS_BY`; a day that is not a real `YYYY-MM-DD`; a `--from` after the `--to`.
 * @param args The command line's arguments, by key.
 */
export function statsRefusal(args: Args) {
  const left = STATS_KEYS.find((key) => {
    const value = textIn(args, key);
    return value !== undefined && (!value || value.startsWith('--'));
  });
  if (left) return statsTakes(left);
  const viewRefused = viewRefusal(args);
  if (viewRefused) return viewRefused;
  const by = textIn(args, 'by');
  if (by !== undefined && !(STATS_BY as readonly string[]).includes(by))
    return `--by takes one of ${STATS_BY.join(', ')}, not ${JSON.stringify(by)}.`;
  for (const key of ['from', 'to'] as const) {
    const day = textIn(args, key);
    if (day !== undefined && !isDay(day))
      return `--${key} takes a day as YYYY-MM-DD, in UTC, such as 2026-09-30 — not ${JSON.stringify(day)}.`;
  }
  const [from, to] = [textIn(args, 'from'), textIn(args, 'to')];
  if (from && to && from > to) return `--from ${from} is after --to ${to}: give the earlier day first.`;
  return null;
}

/** `nemia stats`: the flow numbers of every run in the store, as tiles and a row per day, one line (`--line`), or JSON (`--json`). */
export const STATS_WORDS = {
  name: 'stats',
  served: [{ endpoint: 'server.stats' }],
  usage:
    '[--view <view>] [--from <day>] [--to <day>] [--by agent|step|factory|workflow|repo] [--tally <key>] [--agent|--step|--factory|--workflow|--repo <v>] [-l <key>=<value>] [--line|--json]',
  help: [
    'what every run in the store adds up to, by UTC day: rounds to',
    'acceptance of each loop: step, cost and time per merged run,',
    "and each step's",
    'tries, time, cost, checks and gate waits; first the range against',
    'the same number of days before it. --view: one tab of the Stats',
    'page, as JSON, or idle: how long each factory sat idle, and why.',
    'A number nothing measured reads —, never 0.',
    '--line: one line, for a recap; --json: the whole answer; -l: the',
    'runs whose labels it takes, as nemia get runs -l takes them',
  ],
  manual: STATS_MANUAL,
  spec: {
    positionals: [],
    flags: [
      ...STATS_KEYS.map((key) => ({
        flag: `--${key}`,
        kind: 'text' as const,
        key,
        takes: statsTakes(key),
        twice: `nemia stats takes --${key} once.`,
        ...(key === 'factory' ? { port: { keys: ['ofFactory'] as const } } : key === 'repo' ? { port: { keys: ['ofRepo'] as const } } : {}),
      })),
      selectorFlag('nemia stats'),
      { flag: '--line', kind: 'switch', key: 'line', port: PRINTS },
      { flag: '--json', kind: 'switch', key: 'json', port: PRINTS },
    ],
    unknown: (arg) =>
      `nemia stats does not take ${arg}. It takes ${STATS_KEYS.map((k) => `--${k}`).join(', ')}, -l <key>=<value>, and --line or --json.`,
    apart: (_value, flag) => (flag === '-l' ? selectorFlag('nemia stats').takes : undefined) ?? statsTakes(flag.slice(2)),
  },
  check: statsRefusal,
  writes: false,
  class: 'read',
} as const satisfies CommandWords;
