/**
 * The stats in words, off `GET /api/stats`' answer, its groups read by `objects`' `StatsGroup` and its health by `StatsHealth`: the tiles,
 * a row per day, a row per change to what the runs froze, a row per step, a row per workflow step's memory peaks against what
 * it asks, a row per long-lived session's memory, a row per call a step was refused, a row per skill a step loaded, a
 * row per rule a step's skills declare, a row per day and count a step declares (`tally:`), and the one line the morning recap quotes. A
 * number with nothing measured under it reads `—`, never 0. Pure.
 */
import {
  memoryBytesWord,
  type StatsActivity,
  type StatsGroup,
  type StatsHeadline,
  type StatsHealth,
  type StatsIdle,
  type StatsSession,
  type StatsStepRow,
} from 'objects';

/** The stats as this file reads them: the answer's keys, its groups and health decoded. */
export type StatsRead = {
  readonly from: string | null;
  readonly to: string;
  readonly by: string | null;
  readonly filters: Readonly<Record<string, string>>;
  readonly all: StatsGroup;
  readonly groups: readonly (StatsGroup & { readonly key: string | null })[];
  readonly sessions: readonly StatsSession[];
  readonly unreadable: readonly string[];
  readonly health: StatsHealth;
};

const NONE = '—';

const or = <T>(v: T | null, word: (v: T) => string) => (v === null ? NONE : word(v));
const oneDecimal = (n: number) => (Math.round(n * 10) / 10).toString();
/** A rate per try to two decimals, or to one significant figure under 0.01, so a rate above 0 never reads as 0. */
const perTry = (n: number) => `${n > 0 && n < 0.01 ? Number(n.toPrecision(1)) : Math.round(n * 100) / 100}/try`;
/** Dollars as a person reads them: `$0.42`, and three figures under a cent. */
const dollars = (usd: number) => `$${usd > 0 && usd < 0.01 ? Number(usd.toPrecision(3)) : usd.toFixed(2)}`;

/**
 * A span of time in its two largest units: `45s`, `3m05s`, `2h07m`, `1d03h`.
 * @param ms The span, in ms; below zero reads as none.
 */
function durationWord(ms: number) {
  const s = Math.floor(Math.max(0, ms) / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m${two(s % 60)}s`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h${two(m % 60)}m`;
  return `${Math.floor(h / 24)}d${two(h % 24)}h`;
}

/** A headline's numbers in words, by the name each is printed under. */
const wordsOf = (h: StatsHeadline) =>
  ({
    runs: String(h.runs),
    merged: or(h.merged, String),
    rounds: or(h.rounds, oneDecimal),
    'cost/merged': or(h.costPerMerged, dollars),
    'time/merged': or(h.timePerMerged, durationWord),
    tries: String(h.tries),
    refused: String(h.refused),
    'gate wait': or(h.gateWaitMs, durationWord),
    denied: or(h.deniedPerTry, perTry),
    skills: or(h.skillsPerTry, perTry),
  }) satisfies Record<string, string> as Record<string, string>;

/** Rows of cells in columns, each as wide as its widest cell, two spaces apart. */
function table(rows: readonly string[][]) {
  const widths = (rows[0] ?? []).map((_, i) => Math.max(...rows.map((r) => r[i]?.length ?? 0)));
  return rows.map((r) =>
    r
      .map((cell, i) => cell.padEnd(widths[i] ?? 0))
      .join('  ')
      .trimEnd(),
  ) satisfies string[];
}

/** The tiles: each headline number over the range, beside the same over the same number of days just before it. */
function tileLines(g: StatsGroup) {
  const { last, before } = g.tiles;
  const now = wordsOf(last);
  const then = before === null ? null : wordsOf(before);
  return [
    before === null
      ? `${last.from} → ${last.to}, with nothing counted in the same number of days before`
      : `${last.from} → ${last.to}, against the same number of days before (${before.from} → ${before.to})`,
    ...table(Object.entries(now).map(([name, word]) => [`  ${name}`, word, `(${then?.[name] ?? '—'})`])),
  ];
}

/** A row per day, under a header: a day with nothing that happened on it is left out of the words. */
function dayLines(g: StatsGroup) {
  const days = g.days.filter((d) => d.tries || d.runs);
  if (!days.length) return [];
  const names = Object.keys(wordsOf(g.total));
  return table([['day', ...names], ...days.map((d) => [d.day, ...Object.values(wordsOf(d))])]);
}

/** A row per change: its day, what changed, the run that changed it and the run it is compared with; none without a change. */
function markLines(marks: StatsGroup['marks']) {
  if (!marks.length) return [];
  return table([['day', 'changed', 'run', 'since'], ...marks.map((m) => [m.day, `${m.kind} ${m.name}`, m.run, m.since])]);
}

/** A count over a step's measured tries in words, and how many were, where not all. */
const ofTries = (count: number | null, measured: number, tries: number, word: (n: number) => string = String) =>
  count === null ? NONE : measured === tries ? word(count) : `${word(count)} (${measured} of ${tries})`;

/** A row per step and agent: its tries, run time, checks' time and cost, verdicts, gate wait, calls refused and skills loaded. */
function stepLines(steps: readonly StatsStepRow[]) {
  if (!steps.length) return [];
  return table([
    ['step', 'agent', 'tries', 'ran', 'checks', 'cost', 'passed', 'refused', 'unfinished', 'gate wait', 'denied', 'skills'],
    ...steps.map((s) => [
      s.step,
      s.agent ?? NONE,
      String(s.tries),
      or(s.ranMs, durationWord),
      or(s.checkMs, durationWord),
      ofTries(s.costUsd, s.costTries, s.tries, dollars),
      String(s.checks.passed),
      String(s.checks.refused),
      String(s.checks.unfinished),
      or(s.gateWaitMs, durationWord),
      ofTries(s.deniedCalls, s.deniedTries, s.tries),
      ofTries(s.skillLoads, s.skillTries, s.tries),
    ]),
  ]);
}

/**
 * A row per workflow step whose tries ran a session: the tries, how many had a peak measured, the median, p90 and highest peak, what it
 * asks, and how many peaked above it, each quantity as `memoryRequest:` takes it back; and, where a row measured none, one line saying
 * when a peak is kept. None where no try ran a session.
 * @param memory The group's memory rows, absent from an answer an older api gave.
 */
function memoryLines(memory: StatsGroup['memory']) {
  if (!memory?.length) return [];
  const unmeasured = memory.some((m) => m.measured < m.tries);
  return [
    "memory each step peaked at, against what it asks (set a step's memoryRequest: from these; Nemia sets none)",
    ...table([
      ['workflow', 'step', 'tries', 'measured', 'median', 'p90', 'max', 'asks', 'above it'],
      ...memory.map((m) => [
        m.workflow,
        m.step,
        String(m.tries),
        String(m.measured),
        or(m.medianBytes, memoryBytesWord),
        or(m.p90Bytes, memoryBytesWord),
        or(m.maxBytes, memoryBytesWord),
        or(m.askedBytes, memoryBytesWord),
        m.measured ? `${m.aboveAsked} of ${m.measured}` : NONE,
      ]),
    ]),
    ...(unmeasured
      ? ["a peak is kept only for a session run under a memory limit (WF_MEMORY_LIMIT, or the step's memory:), on a kernel from 5.19"]
      : []),
    ...inUseLines(memory),
  ];
}

/**
 * The memory each step's sessions held in use, file cache left out, beside the peaks the kernel counts it in: a row per step, — where
 * none was measured; none where no row measured any.
 * @param memory The group's memory rows, each with its in-use summary.
 */
function inUseLines(memory: NonNullable<StatsGroup['memory']>) {
  if (!memory.some((m) => m.inUse.measured > 0)) return [];
  return [
    '',
    'memory each step held in use, file cache left out (what a session needs: sampled, so a lower bound)',
    ...table([
      ['workflow', 'step', 'measured', 'median', 'p90', 'max', 'asks', 'above it'],
      ...memory.map((m) => [
        m.workflow,
        m.step,
        String(m.inUse.measured),
        or(m.inUse.medianBytes, memoryBytesWord),
        or(m.inUse.p90Bytes, memoryBytesWord),
        or(m.inUse.maxBytes, memoryBytesWord),
        or(m.askedBytes, memoryBytesWord),
        m.inUse.measured ? `${m.inUse.aboveAsked} of ${m.inUse.measured}` : NONE,
      ]),
    ]),
  ];
}

/**
 * A row per long-lived session: its attempts that ended, the median, p90 and highest of the most each held in use, how many held more than
 * it asks, the highest peak with file cache in it, and what it asks; none where none ended.
 * @param sessions The long-lived sessions of the range.
 */
function sessionLines(sessions: StatsRead['sessions']) {
  if (!sessions.length) return [];
  return [
    'memory the long-lived sessions held in use, file cache left out, each attempt counted once it ended (sampled, so a lower bound)',
    ...table([
      ['session', 'kind', 'factory', 'attempts', 'median', 'p90', 'max', 'above it', 'peak', 'asks'],
      ...sessions.map(({ name, kind, factory, memory: m }) => [
        name,
        kind,
        factory ?? NONE,
        String(m.tries),
        or(m.inUse.medianBytes, memoryBytesWord),
        or(m.inUse.p90Bytes, memoryBytesWord),
        or(m.inUse.maxBytes, memoryBytesWord),
        m.inUse.measured ? `${m.inUse.aboveAsked} of ${m.inUse.measured}` : NONE,
        or(m.maxBytes, memoryBytesWord),
        or(m.askedBytes, memoryBytesWord),
      ]),
    ]),
  ];
}

/** A row per call each step and agent was refused, with how many times; none where no step was refused a call. */
function denialLines(steps: readonly StatsStepRow[]) {
  const rows = steps.flatMap((s) => s.denials.map((d) => [s.step, s.agent ?? NONE, d.call, String(d.count), String(d.runs)]));
  return rows.length ? table([['step', 'agent', 'denied', 'calls', 'runs'], ...rows]) : [];
}

/**
 * A row per skill each step and agent was offered, loaded or touched the paths of, and a line of how full its listing is where
 * its budget is measured.
 */
function skillLines(steps: readonly StatsStepRow[]) {
  const rows = steps.flatMap((s) =>
    s.skills.map((k) => [
      s.step,
      s.agent ?? NONE,
      k.skill,
      or(k.offered, String),
      String(k.count),
      String(k.tries),
      k.touched === null ? NONE : `${k.loadedWhenTouched} of ${k.touched}`,
      or(k.perTurn, String),
    ]),
  );
  const listings = steps.flatMap((s) =>
    s.listing.budget === null ? [] : [`${s.step} listing ${s.listing.tokens} of ${s.listing.budget} tokens`],
  );
  return [
    ...(rows.length ? table([['step', 'agent', 'skill', 'offered', 'loads', 'tries', 'when touched', 'per turn'], ...rows]) : []),
    ...listings,
  ];
}

/** A row per rule each step and agent's skills declare, kept and broken over its measured tries; none where no step has one. */
function ruleLines(steps: readonly StatsStepRow[]) {
  const rows = steps.flatMap((s) => s.rules.map((r) => [s.step, s.agent ?? NONE, r.skill, r.rule, String(r.kept), String(r.broken)]));
  return rows.length ? table([['step', 'agent', 'skill', 'rule', 'kept', 'broken'], ...rows]) : [];
}

/** A tally's cell in words: its sum, to two decimals, `—` where no try was measured; and how many were. */
const tallyCells = (c: { readonly sum: number | null; readonly tries: number }) => [
  or(c.sum, (n) => String(Math.round(n * 100) / 100)),
  String(c.tries),
];

/**
 * A row per day something happened on and count a step declares, then a row per count over the whole range, and a row per step and tally
 * key the answer kept only the most counted values of, saying how many more it left out and their sum; none where none.
 */
function tallyLines(g: StatsGroup) {
  if (!g.tallies.length) return [];
  const days = g.days.filter((d) => d.tries || d.runs).map((d) => d.day);
  return table([
    ['day', 'step', 'tally', 'sum', 'tries'],
    ...days.flatMap((day) =>
      g.tallies.map((row) => [day, row.step, row.tally, ...tallyCells(row.days.find((d) => d.day === day) ?? { sum: null, tries: 0 })]),
    ),
    ...g.tallies.map((row) => ['all', row.step, row.tally, ...tallyCells(row.total)]),
    ...(g.talliesLeft ?? []).map((left) => [
      'all',
      left.step,
      `${left.key}=… and ${left.values} more`,
      or(left.sum, (n) => String(Math.round(n * 100) / 100)),
      '',
    ]),
  ]);
}

/** A load in words, to two decimals: the share of the cores at work. */
const loadWord = (n: number) => (Math.round(n * 100) / 100).toString();

/**
 * The system's health over the days in words, a line each, or none where the series kept nothing over them.
 * @param h The system's health over the days, as the stats answer it.
 */
export function healthLines(h: StatsHealth) {
  const lines = [
    h.pass.p50 === null ? null : `a pass: ${h.pass.p50.toFixed(1)} ms (p50), ${or(h.pass.p95, (n) => n.toFixed(1))} ms (p95)`,
    h.runs === null ? null : `runs in the store: ${h.runs} at most; journal reads a pass: ${or(h.reads, oneDecimal)} (p95)`,
    h.queued === null ? null : `sessions queued: ${h.queued} at most, waiting ${or(h.waitMs, durationWord)} at longest`,
    h.load.max === null
      ? null
      : `load: ${or(h.load.p95, loadWord)} (p95), ${loadWord(h.load.max)} at most; checks filed at ${or(h.checkLoad, loadWord)} (p50)`,
    ...h.quota.map((q) => `quota ${q.harness} ${q.window}: ${Math.round(q.latest)}% used, ${Math.round(q.peak)}% at most`),
  ].filter((line): line is string => line !== null);
  return lines.length ? ['system', ...lines.map((line) => `  ${line}`)] : [];
}

/** `lines` after a blank line, or nothing where there are none. */
const block = (lines: readonly string[]) => (lines.length ? ['', ...lines] : []);

/**
 * What `nemia stats` prints, in the order its help says, the runs left out last.
 * @param s The stats as the api answers them.
 */
export function statsLines(s: StatsRead) {
  const filtered = Object.entries(s.filters).map(([k, v]) => `${k} ${v}`);
  const groups = s.by ? s.groups.flatMap((g) => ['', `${s.by} ${g.key ?? NONE}`, ...dayLines(g)]) : ['', ...dayLines(s.all)];
  return [
    ...(filtered.length ? [`only ${filtered.join(', ')}`] : []),
    ...tileLines(s.all),
    '',
    s.from ? `${s.from} → ${s.to}` : 'no try has ended, and no run has finished',
    ...groups,
    ...block(markLines(s.all.marks)),
    ...block(stepLines(s.all.steps)),
    ...block(memoryLines(s.all.memory)),
    ...block(sessionLines(s.sessions)),
    ...block(denialLines(s.all.steps)),
    ...block(skillLines(s.all.steps)),
    ...block(ruleLines(s.all.steps)),
    ...block(tallyLines(s.all)),
    ...block(healthLines(s.health)),
    ...(s.unreadable.length ? ['', `left out, a journal of each not reading (nemia get runs says why): ${s.unreadable.join(', ')}`] : []),
  ];
}

/**
 * The one line the morning recap quotes (`nemia stats --line`): the range, and the same number of days before it in brackets.
 * @param s The stats as the api answers them, whose tiles hold the range and the days just before it.
 */
export function statsLine(s: StatsRead) {
  const now = wordsOf(s.all.tiles.last);
  const { last, before } = s.all.tiles;
  const then = before === null ? null : wordsOf(before);
  const was = (name: string) => `${now[name]} (${then?.[name] ?? '—'})`;
  return (
    `stats, ${last.from} → ${last.to}${before === null ? '' : ` (${before.from} → ${before.to})`}: ${was('runs')} runs finished, ${was('merged')} merged, ` +
    `${was('rounds')} rounds, ${was('cost/merged')} and ${was('time/merged')} per merged run, ${was('tries')} tries, ` +
    `${was('refused')} checks refused, ${was('gate wait')} at a gate, ${was('denied')} calls denied, ${was('skills')} skills loaded`
  );
}

/** What a factory is doing, in words. */
const DOING: Readonly<Record<StatsActivity, string>> = {
  busy: 'at work',
  empty: 'nothing queued',
  person: 'waiting on you',
  outside: 'waiting outside',
  held: 'held',
};

/**
 * A factory's idle time in one line: how long, its share of the time measured, each reason that took any of it, and what it does now.
 * @param name What the line is of.
 * @param of Its figures and its state now.
 */
const idleLineOf = (name: string, { range, now }: Pick<StatsIdle['total'], 'range' | 'now'>) => {
  const reasons = [
    [DOING.empty, range.emptyMs],
    [DOING.person, range.personMs],
    [DOING.outside, range.outsideMs],
    [DOING.held, range.heldMs],
  ] as const;
  const why = reasons.flatMap(([word, ms]) => (ms > 0 ? [`${word} ${durationWord(ms)}`] : []));
  const idle = range.share === null ? `idle ${NONE}` : `idle ${durationWord(range.idleMs)} (${oneDecimal(range.share * 100)}%)`;
  const standing = now === null ? 'now: not seen' : `now: ${DOING[now.state]} since ${now.since}`;
  return [name, idle, ...why, standing].join(' · ');
};

/**
 * The idle time in words: the days, all the factories together, and a line per factory.
 * @param s The answer of `view=idle`.
 */
export const idleLines = (s: StatsIdle) => [
  `${s.from} to ${s.to}, of the time measured`,
  idleLineOf('all together', s.total),
  ...s.factories.map((f) => idleLineOf(f.factory, f)),
];
