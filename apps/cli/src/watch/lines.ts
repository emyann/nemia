/**
 * How `nemia watch` prints, ported from the in-process watch so the two print the same: a feed line (`watchedLine`, over `feedLineWords`),
 * the bookmark of where it has read to (`bookmarkLine`), the pause standing (`pausedWords`), and the liveness of the api it follows
 * (`livenessWords`), said when its stream drops or cannot connect and when it opens again. Pure.
 */
import { type EventBlocker, type FeedStreamLine, lineDecidedWords, type Paused } from 'objects';

/** How the watch prints: as JSON (`--json`), else in words. */
export type Watched = { json?: boolean };

/**
 * What blocks, at the end of a line: each recommended fix by its name, and the command that says the reason whole, so the
 * line stays one. Empty where nothing blocks.
 * @param blockers What the line says blocks, or undefined where it says none.
 * @param run The id of the run the line is about.
 */
const blockersLine = (blockers: readonly Pick<EventBlocker, 'remedy'>[] | undefined, run: string) => {
  if (blockers === undefined || blockers.length === 0) return '';
  const fixes = blockers.flatMap(({ remedy }) => (remedy === undefined ? [] : [remedy]));
  return `${fixes.length > 0 ? `  · fix: ${fixes.join(', ')}` : ''}  · in full: nemia get runs/${run} -o yaml`;
};

/**
 * What one line of the feed says, without its time: a run's, the store's, a factory's, a proposal's, or a daemon's. A step's that says what
 * blocks it ends with the fix's name and the command that says the reason whole (`blockersLine`); an answer's says whose
 * decision it was, or that nobody said (`lineDecidedWords`).
 * @param l The feed's line, decoded by `FeedStreamLine`.
 */
const feedSaidWords = (l: FeedStreamLine) => {
  const store = l.store !== undefined ? l : undefined;
  const who = store?.by ? ` by ${store.by}` : '';
  const notes = [store?.why, l.note, lineDecidedWords(l)].filter((n) => n);
  const head =
    l.run !== undefined
      ? `${l.run}  ${l.step ?? '—'}`
      : l.store !== undefined
        ? `${l.store}  —`
        : l.factory !== undefined
          ? `${l.factory}  —`
          : l.proposal !== undefined
            ? `${l.proposal}  —`
            : `pid ${l.daemon}`;
  const blocks = l.run === undefined ? '' : blockersLine(l.blockers, l.run);
  return `${head}  ${l.word}${who}${notes.map((n) => `  · ${n}`).join('')}${blocks}`;
};

/**
 * One line of the feed, for a person: `10:02:13  r-1  plan  awaiting approval  · approve it: …`.
 * @param l The feed's line, decoded by `FeedStreamLine`.
 */
const feedLineWords = (l: FeedStreamLine) => `${l.at.slice(11, 19)}  ${feedSaidWords(l)}`;

/**
 * A line as the watch prints it, `line` as the stream's event decoded it and `cursor` the cursor of its row: in words, or the line whole
 * with its cursor as one JSON object.
 * @param line The line, decoded by `FeedStreamLine`: every key it carries kept.
 * @param cursor The cursor of the line's row, as the stream sent it.
 * @param how How the watch prints: as JSON where `json` is set, else in words.
 */
export const watchedLine = (line: FeedStreamLine, cursor: string, how: Watched) =>
  how.json === true ? JSON.stringify({ ...line, cursor }) : feedLineWords(line);

/**
 * The bookmark at `cursor`: under `--json` a line carrying the cursor alone; in words, nothing.
 * @param cursor The cursor read to, as the stream sent it.
 * @param how How the watch prints: as JSON where `json` is set, else in words.
 */
export const bookmarkLine = (cursor: string, how: Watched) => (how.json === true ? JSON.stringify({ cursor }) : undefined);

/** The verb that resumes a paused store. */
const RESUME_LINE = 'nemia resume';

/** Since when, by whom and why. */
const sinceWords = ({ at, by, why }: NonNullable<Paused['pause']>) =>
  `since ${at || 'a time its file no longer says'} by ${by || 'someone its file no longer names'}${why ? `: ${why}` : ''}`;

/** How many checks the pause holds back: `, 2 checks held`, or nothing. */
const heldCount = ({ held }: Pick<Paused, 'held'>) => {
  const n = held.length;
  return n ? `, ${n} check${n === 1 ? '' : 's'} held` : '';
};

/** The sessions still in a tool call under a timed pause and when they are cut, as the orchestrator's `pausingWords` says it. */
const pausingWords = (sessions: number, leftMs: number) =>
  `Pausing: ${sessions} session${sessions === 1 ? '' : 's'} finishing a tool call, cut ${leftMs > 0 ? `in ${Math.ceil(leftMs / 60_000)} min` : 'now'}`;

/**
 * What the pause does, as the orchestrator's `pauseDoes` says it: a pause at once cuts each session and parks it; a timed one parks it at
 * its call's end; none runs on.
 */
const pauseDoes = ({ timeoutMs }: NonNullable<Paused['pause']>) =>
  timeoutMs === 0
    ? 'nothing new starts, and each working session is cut at once and parks'
    : timeoutMs !== undefined
      ? 'nothing new starts, and each working session stops when its current tool call ends, cut once the timeout passes'
      : 'nothing new starts, and each working session runs on to its end';

/**
 * The pause as it stands, in one line, or null when none stands.
 * @param paused What the api says of the store's pause: the pause, if one stands, and each task it finishes and holds.
 * @param now The moment the time left of a timed pause is counted from: now where it is left out.
 */
export const pausedWords = (paused: Paused, now: Date = new Date()) => {
  const { pause, finishing } = paused;
  if (!pause) return null;
  const sessions = finishing.filter((f) => f.kind === 'session').length;
  const head =
    pause.timeoutMs !== undefined && sessions
      ? pausingWords(sessions, Math.min(pause.timeoutMs, Date.parse(pause.at) + pause.timeoutMs - now.getTime()))
      : `Pausing: ${finishing.length} finishing`;
  return finishing.length
    ? `${head}${heldCount(paused)} — the store is paused ${sinceWords(pause)}; ${pauseDoes(pause)}; ${RESUME_LINE} resumes it`
    : `Paused ${sinceWords(pause)} — nothing runs and nothing new starts${heldCount(paused)}; ${RESUME_LINE} resumes it`;
};

/** Whether the api the watch follows answers, when it was read, and the sentence beside it. */
export type Liveness = { state: 'up' | 'down'; at: string; text: string };

/**
 * The watch's liveness at `now`: `down` with why the stream dropped and what starts the api, `up` once it opens again at `cursor`.
 * @param state Whether the api answers, `up`, or not, `down`.
 * @param base The api's url the watch follows.
 * @param cursor The cursor the watch reads on from: none, an empty text, for the feed's start.
 * @param now The moment it was read, in ms since the epoch.
 * @param why Why the stream dropped, said beside a `down`; empty where it is left out.
 */
export const livenessOf = (state: Liveness['state'], base: string, cursor: string, now: number, why = '') =>
  ({
    state,
    at: new Date(now).toISOString(),
    text:
      state === 'down'
        ? `daemon: none answers at ${base}${why ? ` (${why})` : ''} — the watch reads on from ${cursor || 'the start'} once one does; start it with nemia service restart, or npm start in apps/api`
        : `daemon: answering at ${base} — reading on from ${cursor || 'the start'}`,
  }) satisfies Liveness;

/**
 * A liveness line as the watch prints it: `12:00:00  daemon down  · <text>`, or one JSON object, which no cursor has.
 * @param l The liveness to print.
 * @param json Whether the watch prints as JSON (`--json`): false where it is left out.
 */
export const livenessWords = (l: Liveness, json = false) =>
  json ? JSON.stringify({ liveness: l.state, at: l.at, note: l.text }) : `${l.at.slice(11, 19)}  daemon ${l.state}  · ${l.text}`;
