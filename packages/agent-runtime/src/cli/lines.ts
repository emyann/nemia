/**
 * The lines `ae` prints for a person: a task, an attempt, a journal entry, a usage, and the limits a task was filed with.
 */
import { denialText, type Attempt, type Denial, type Event, type State, type TaskView, type Usage } from '../index.ts';

/**
 * The sessions a pass left running, by harness, as `ae tick` and `ae up` print them: `claude:2 codex:1`, or empty where none runs.
 * @param running How many sessions run, by harness name.
 */
export const runningText = (running: Readonly<Record<string, number>>) =>
  Object.entries(running)
    .map(([h, n]) => `${h}:${n}`)
    .join(' ');

/** `text` up to its first line break, or the whole of it where there is none. */
const firstLine = (text: string) => {
  const at = text.indexOf('\n');
  return at === -1 ? text : text.slice(0, at);
};

/**
 * What `ae show` says of the limits a task was filed with: its spend cap and its context window, each only when it has one.
 * @param state The task's state, whose `config` holds the limits.
 */
export const limitLines = (state: Pick<State, 'config'>) => [
  ...(state.config?.budgetUsd !== undefined ? [`budget: $${state.config.budgetUsd} an attempt`] : []),
  ...(state.config?.contextTokens !== undefined
    ? [`context: ${state.config.contextTokens} tokens a session, compacted past about it`]
    : []),
];

/** A count for a person: 20400 → 20.4k, 1234567 → 1.2M. */
const count = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n));

/**
 * What an attempt consumed, for a person — and when its runner measured nothing, saying so. A zero
 * would read as "cost nothing"; the truth is "nobody counted".
 * Exported only for the tests that import it.
 * @param u What the attempt consumed, or null where its runner measured nothing.
 */
export const usageLine = (u: Usage | null) => (u ? `${countsLine(u)} · ${costLine(u)}${readLine(u)}` : 'usage not measured');

/** What an attempt has consumed so far, for a person, with no cost: a long-lived attempt's is written only at its end. */
const runningLine = (u: Usage) => `${countsLine(u)}${readLine(u)}`;

/** An attempt's responses, tool calls and tokens, for a person, each one its runner could not see named not measured. */
const countsLine = (u: Usage) => {
  const tokens =
    u.inputTokens !== undefined && u.outputTokens !== undefined
      ? ` · ${count(u.inputTokens)} in · ${count(u.outputTokens)} out`
      : ' · tokens not measured';
  const responses = u.responses !== undefined ? `${u.responses} responses` : 'responses not measured';
  const calls = u.toolCalls !== undefined ? `${u.toolCalls} tool calls` : 'tool calls not measured';
  return `${responses} · ${calls}${tokens}`;
};

/**
 * What an attempt read, by class, and how large its context got — after its cost, since the classes are what the cost is
 * made of: ` · read 21.4M · wrote 412.0k · uncached 1.2k · peak 167.0k`, and how often it compacted, which happens well
 * short of its window, so its peak alone never says it got there. Nothing for an attempt whose runner counted no
 * tokens, which already says so; a class or a peak its runner could not see is named not measured.
 */
const readLine = (u: Usage) => {
  if (u.inputTokens === undefined) return '';
  const classes =
    u.cacheReadTokens !== undefined && u.cacheWriteTokens !== undefined && u.uncachedTokens !== undefined
      ? `read ${count(u.cacheReadTokens)} · wrote ${count(u.cacheWriteTokens)} · uncached ${count(u.uncachedTokens)}`
      : 'cache not measured';
  const peak = u.peakContextTokens !== undefined ? `peak ${count(u.peakContextTokens)}` : 'peak not measured';
  const compacted = u.compactions ? ` · compacted ${u.compactions === 1 ? 'once' : `${u.compactions} times`}` : '';
  return ` · ${classes} · ${peak}${compacted}`;
};

/**
 * Dollars for a person, to the cent: $3.01. Under a cent is `<$0.01` — `$0.00` would read as free.
 * Exported only for the tests that import it.
 * @param n The amount, in dollars.
 */
export const usd = (n: number) => (n > 0 && n < 0.01 ? '<$0.01' : `$${n.toFixed(2)}`);

/** What an attempt cost, for a person: dollars, or that nobody measured it — and why, when the harness said. */
const costLine = (u: Usage | null | undefined) =>
  u?.costUsd !== undefined ? usd(u.costUsd) : u?.unpricedModel ? 'cost not measured (a model without a price)' : 'cost not measured';

/** A length of time for a person: 42s, 4m 59s, 1h 02m. */
const duration = (ms: number) => {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
  return `${Math.floor(s / 3600)}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m`;
};

/**
 * When an attempt ran, read off the record: start → end (how long), in UTC as the journal lines
 * above it are. One still running has no end to print, and a length up to now would need a clock
 * this line is not handed.
 */
const ranLine = (a: Attempt) =>
  a.endedAt === null
    ? `since ${a.startedAt.slice(11, 19)}`
    : `${a.startedAt.slice(11, 19)} → ${a.endedAt.slice(11, 19)} (${duration(Date.parse(a.endedAt) - Date.parse(a.startedAt))})`;

/**
 * `succeeded (no statement)` for an end whose task asked for a closing statement and was given none (`closedOut: false`): the fact
 * the runtime records. What it means for the work is the layer above's to say; `ae` says only what happened.
 */
const noStatement = (closedOut: boolean | undefined) => (closedOut === false ? ' (no statement)' : '');

/** The calls a session was refused: those judged as `denied`, then those nobody judged as `not checked`; nothing where it has none. */
const refusedLine = (denials: readonly Denial[]) => {
  const said = (word: string, some: readonly Denial[]) => (some.length ? `  ${word}: ${some.map(denialText).join(', ')}` : '');
  const judged = denials.filter((d) => d.unchecked === undefined);
  const unjudged = denials.filter((d) => d.unchecked !== undefined);
  return said('denied', judged) + said('not checked', unjudged);
};

/**
 * One attempt, for `ae show`: how it ended, when it ran, how its process exited if it has one, what it consumed. A session
 * its harness ended at its spend cap says so as `failed (budget)`, the limit beside the end; what the harness denied the
 * session is said as the rules a person would write to allow it: the calls it went on without, a running attempt's so far. A call
 * nobody judged is said apart (`not checked`), since no rule would have let it run.
 * @param a The attempt, as the task's record holds it.
 */
export const attemptLine = (a: Attempt) => {
  const when = ranLine(a);
  const denied = refusedLine(a.denials ?? []);
  if (a.ended === null) return `attempt ${a.n}  running ${when}${denied}`;
  if (a.reason === 'unstartable')
    return `attempt ${a.n}  ${a.ended} (unstartable)  ${when}  ${a.error === undefined ? '' : firstLine(a.error)}`.trimEnd();
  const how = `${a.ended}${a.reason === 'lost' ? ' (lost)' : a.limit ? ` (${a.limit})` : noStatement(a.closedOut)}`;
  const exit = a.exitCode !== null ? `  exit ${a.exitCode}` : '';
  const failedCall = a.error ? `  — the spawn call failed: ${firstLine(a.error)}` : '';
  return `attempt ${a.n}  ${how}  ${when}${exit}  ${usageLine(a.usage)}${denied}${failedCall}`;
};

/**
 * One task, for `ae ls`: `queued` while it waits for `ae admit`, and its latest attempt's cost beside its responses
 * — `$3.01 · 12r`, or `cost not measured` — once it has an attempt. An attempt still running has none yet: Claude
 * Code writes a session's cost as its process exits. A long-lived attempt's responses are those journalled as it grows, its
 * cost the one recorded at its end. A task held open and answered says which turn it is on — `turn 1`.
 * @param v The task as the engine lists it: its state, its phase, its admission and its latest usage.
 */
export const taskLine = (v: TaskView) => {
  const turn = v.state.inputs.length;
  const turnText = turn ? `turn ${turn}` : '';
  const u = v.usage ?? v.state.attempts.at(-1)?.usage ?? undefined;
  const queued = v.admission === 'queued' ? '  queued' : '';
  const meter = v.state.attempts.length ? `  ${[costLine(u), ...(u?.responses !== undefined ? [`${u.responses}r`] : [])].join(' · ')}` : '';
  return `${v.id}  ${(v.state.harness ?? 'claude').padEnd(9)} ${v.phase.padEnd(18)}${turnText ? ` ${turnText}` : ''}${queued}${meter}  ${firstLine(v.state.brief).slice(0, 44)}`;
};

/** The word each kind of journal entry is printed with. */
const KINDS: Record<string, string> = {
  filed: 'filed',
  starting: 'starting',
  spawned: 'started',
  ended: 'ended',
  measured: 'measured',
  exited: 'exited',
  counted: 'counted',
  denied: 'denied',
  image: 'image',
  settled: 'SETTLED',
  'stop-requested': 'stop asked',
  said: 'said',
  input: 'answered',
  closed: 'closed',
  admitted: 'admitted',
  waits: 'waits',
  'records-let-go': 'records let go',
};

/** Bytes as a person reads a memory size: in GiB to one place. */
const gib = (bytes: number) => `${(bytes / 2 ** 30).toFixed(1)}Gi`;

/** What follows each kind of journal entry's word, for a person; nothing for a kind not named. */
const EXTRAS: { [K in Event['kind']]?: (event: Extract<Event, { kind: K }>) => string } = {
  settled: (e) => `  ${e.outcome}`,
  measured: (e) => `  attempt ${e.attempt}: ${costLine(e.usage)}`,
  exited: (e) => `  attempt ${e.attempt}: exit ${e.exitCode}`,
  counted: (e) => `  attempt ${e.attempt}: ${runningLine(e.usage)}`,
  denied: (e) => `  attempt ${e.attempt}: ${e.unchecked === undefined ? '' : 'not checked: '}${denialText(e)}`,
  image: (e) => `  attempt ${e.attempt}: ${[e.image, e.harnessVersion, e.ranIn && `in ${e.ranIn}`].filter(Boolean).join(', ')}`,
  ended: (e) =>
    `  ${e.observed}${e.limit ? ` (${e.limit})` : e.reason === 'harness' ? noStatement(e.closedOut) : ` (${e.reason})`}${e.error ? `: ${firstLine(e.error).slice(0, 160)}` : ''}`,
  spawned: (e) => (e.error ? `  but the call failed: ${firstLine(e.error).slice(0, 160)}` : ''),
  said: (e) => `  ${e.ahead ? 'kept for' : 'to'} attempt ${e.attempt}: ${firstLine(e.text.trim()).slice(0, 160)}`,
  waits: ({ wait }) =>
    wait === undefined
      ? '  no longer judged: admission has no ceiling'
      : wait.for === 'unschedulable'
        ? '  for the engine to be schedulable again: it admits nothing into the pool while unschedulable'
        : wait.for === 'slot'
          ? `  for a slot of ${wait.pool}: ${wait.ceiling} at work (maxConcurrent)`
          : `  for memory: needs ${gib(wait.needBytes)}, ${gib(wait.roomBytes)} free${wait.keptBytes === undefined ? '' : `, ${gib(wait.keptBytes)} kept (keptRoom)`}`,
  input: (e) =>
    `  ${firstLine(e.text.trim()).slice(0, 160)}${e.config?.budgetUsd !== undefined ? `  (budget $${e.config.budgetUsd})` : ''}${e.priority !== undefined ? `  (priority ${e.priority})` : ''}`,
};

/**
 * One journal entry, for a person. Shared by `feed`, `show` and `watch` so the same event does not
 * read three different ways depending on which verb printed it.
 * @param taskId The id of the task the entry is journalled under.
 * @param event The journal entry.
 */
export const entryLine = (taskId: string, event: Event) => {
  const extra = (EXTRAS[event.kind] as ((e: Event) => string) | undefined)?.(event) ?? '';
  return `${event.at.slice(11, 19)}  ${taskId.padEnd(34)} ${(KINDS[event.kind] ?? event.kind).padEnd(10)}${extra}`;
};
