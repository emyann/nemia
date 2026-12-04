/**
 * The words of the pause of all factories on the board (`PauseButton`): whether they run, are Pausing while each working session stops at
 * its current tool call's end, or are Paused once nothing does, as the package says it (`pausedWords`), read off `GET /api/pause` on each
 * poll and never kept. Pure: the time is handed in. The board neither shows nor sets a pause's timeout: it pauses with the store's, and
 * says only when what finishes is cut.
 *
 * The sentences copy the package's (`pausedWords`, `pausingWords`, its pause's three effects in agent-orchestrator's `pause/pause.ts`): a
 * copy that stays, since `GET /api/pause` answers the pause's facts (`objects`' `Paused`) and none of its sentences, and the board says
 * them with its own clock (`clockWord`) and the time handed in. Served sentences would be an addition to `Paused` first.
 */
import type { Finishing, Interrupt, Parked, Pause, Paused, PauseHeld } from './api/pause.ts';
import { durationWords } from './duration.ts';
import { clockWord } from './quota.ts';
import { troubleOf } from './api/read.ts';

/** What a timed pause does, the package's words: each working session stops at its call's end, cut once the timeout passes. */
export const PAUSE_PARKS =
  'nothing new starts, and each working session stops when its current tool call ends, cut once the timeout passes';

/** What a pause at once does (its timeout 0, the board's Stop now), the package's words: each working session is cut at once and parks. */
const PAUSE_CUTS = 'nothing new starts, and each working session is cut at once and parks';

/** What a pause with no timeout does (a restart's take-over), the package's words: each working session runs on. */
const PAUSE_RUNS_ON = 'nothing new starts, and each working session runs on to its end';

/**
 * What `pause` does, as the package says it: `PAUSE_CUTS` under a timeout of 0, `PAUSE_PARKS` under another,
 * `PAUSE_RUNS_ON` under none.
 */
const pauseDoes = ({ timeoutMs }: Pause) => (timeoutMs === 0 ? PAUSE_CUTS : timeoutMs !== undefined ? PAUSE_PARKS : PAUSE_RUNS_ON);

/** The same words opening a sentence. */
const opening = (words: string) => `${words.charAt(0).toUpperCase()}${words.slice(1)}`;

/** What the button shows: all factories run, a pause stands while tasks still finish, or nothing runs under it; or nothing is read yet. */
export type PauseState = 'running' | 'pausing' | 'paused' | 'reading';

/** What the pause's popover offers and shows in a state: its heading, the actions it lists, and the trigger's icon. */
export type PauseOffers = {
  heading: string;
  pause: boolean;
  stopNow: boolean;
  resume: boolean;
  stands: boolean;
  firstRead: boolean;
  icon: 'pause' | 'play';
};

/** What the popover offers and shows in each state of the pause. */
export const PAUSE_OFFERS: Record<PauseState, PauseOffers> = {
  running: { heading: 'Running', pause: true, stopNow: true, resume: false, stands: false, firstRead: false, icon: 'pause' },
  pausing: { heading: 'Pausing', pause: false, stopNow: true, resume: true, stands: true, firstRead: false, icon: 'pause' },
  paused: { heading: 'Paused', pause: false, stopNow: false, resume: true, stands: true, firstRead: false, icon: 'play' },
  reading: { heading: 'Reading', pause: false, stopNow: false, resume: false, stands: true, firstRead: true, icon: 'pause' },
};

/**
 * The pause in words: its `state`; `text`, the button's short form (`Pausing · 2`, `Paused`, none while all factories run); `label`, the
 * button's name; `line`, the whole sentence, its `title` and the popover's first line; and each task finishing, session parked
 * and check held, a sentence each.
 */
export type PauseWords = {
  state: PauseState;
  text: string | null;
  label: string;
  line: string;
  finishing: string[];
  parked: string[];
  held: string[];
};

/** Since when, by whom and why: `since 4:40 PM by ann: merging by hand`, and what the file no longer says, said so. */
function pauseSince(pause: Pause, now: Date) {
  const at = Number.isNaN(Date.parse(pause.at)) ? 'a time its file no longer says' : clockWord(new Date(pause.at), now);
  return `since ${at} by ${pause.by || 'someone its file no longer names'}${pause.why ? `: ${pause.why}` : ''}`;
}

/**
 * A task still finishing under the pause, in a sentence: its run, its step, and what of it is at work; or, once asked to stop, that it is
 * stopping, and tried again on the resume only where a pause at once's ask names it (`resumed`); a session in a tool call names the tool.
 */
export const finishingSentence = ({ run, step, kind, stopping, resumed, calling }: Finishing) =>
  stopping
    ? `${run}'s ${step} is stopping: its ${kind === 'session' ? 'session' : 'check'} was asked to stop${resumed ? ', and is tried again on the resume' : ''}`
    : `${run}'s ${step} is finishing: ${atWork(kind, calling)}`;

/** What of a step is at work, in words: its session, in its call to `calling` where it is in one, its check, or its check. */
const atWork = (kind: Finishing['kind'], calling: string | undefined) => {
  if (kind === 'session') return calling ? `its call to ${calling} runs` : 'its session is at work';
  return 'its check runs';
};

/** A session the pause has parked, in a sentence: its run and step, and the call it stopped after or the call cut (`parkedWords`). */
export const parkedSentence = ({ run, step, after, cut }: Parked) =>
  `${run}'s ${step} is paused${after ? ` after its call to ${after}` : cut ? `, its call to ${cut} cut` : ''}`;

/**
 * How many sessions still finish a tool call and when what is left is cut, after the package's `pausingWords`: "Pausing: 2 sessions
 * finishing a tool call, cut in 1h 30m", `leftMs` to the minute as every duration is said (`durationWords`); "…, cut now" once none is
 * left.
 */
const pausingLine = (sessions: number, leftMs: number) =>
  `Pausing: ${sessions} session${sessions === 1 ? '' : 's'} finishing a tool call, cut ${leftMs > 0 ? `in ${durationWords(leftMs, 'minute')}` : 'now'}`;

/**
 * The head of the Pausing line: under a pause with a timeout while sessions finish, how many and when they are cut (`pausingLine`);
 * otherwise how many tasks finish.
 */
const pausingHead = ({ pause, finishing }: Paused & { pause: Pause }, now: Date) => {
  const sessions = finishing.filter((f) => f.kind === 'session').length;
  return pause.timeoutMs !== undefined && sessions
    ? pausingLine(sessions, Math.min(pause.timeoutMs, Date.parse(pause.at) + pause.timeoutMs - now.getTime()))
    : `Pausing: ${finishing.length} finishing`;
};

/** A task a pause at once would stop, in a few words: its run, then its step's session or check. */
export const interruptSentence = ({ run, step, kind }: Interrupt) => `${run}: ${step}'s ${kind}`;

/** A check the pause holds, in a sentence: whose, and that its check waits on the resume. */
const heldSentence = ({ run, step }: PauseHeld) => `${run}'s ${step} has signed off, and its check waits on the resume`;

/** How many checks the pause holds back: `, 2 checks held`, or nothing for none. */
const heldCount = ({ held }: Paused) => {
  const n = held.length;
  return n ? `, ${n} check${n === 1 ? '' : 's'} held` : '';
};

/**
 * The pause as `paused` says it at `now`: Pausing with how many tasks still finish — under a timeout, how many sessions finish a tool call
 * and when what is left is cut (`pausingHead`) — Paused once none does, each with how many checks it holds back, when any, and each
 * session it parked named; all factories running where no pause stands, and reading while nothing is read; a read that failed says why.
 * @param paused The pause as `GET /api/pause` answered it, or undefined while nothing is read.
 * @param error Why the last read failed, or null where it did not.
 * @param now The instant it is now, against which the pause's start and its cut are said.
 */
export function pauseWords(paused: Paused | undefined, error: Error | null, now: Date) {
  const lists = {
    finishing: (paused?.finishing ?? []).map(finishingSentence),
    parked: (paused?.parked ?? []).map(parkedSentence),
    held: (paused?.held ?? []).map(heldSentence),
  };
  if (!paused) {
    const line = error
      ? `Whether all factories are paused could not be read: ${troubleOf(error).words}`
      : 'Reading whether all factories are paused.';
    return { state: 'reading', text: null, label: 'The pause of all factories, not read', line, ...lists } satisfies PauseWords;
  }
  if (!paused.pause) {
    const line = `Pause all factories: ${PAUSE_PARKS}.`;
    return { state: 'running', text: null, label: 'Pause all factories', line, ...lists } satisfies PauseWords;
  }
  const since = pauseSince(paused.pause, now);
  const count = paused.finishing.length;
  if (count > 0) {
    const head = pausingHead({ ...paused, pause: paused.pause }, now);
    const line = `${head}${heldCount(paused)} — paused ${since}. ${opening(pauseDoes(paused.pause))}.`;
    return { state: 'pausing', text: `Pausing · ${count}`, label: `Pausing, ${count} finishing`, line, ...lists } satisfies PauseWords;
  }
  const line = `Paused ${since}. Nothing runs and nothing new starts${heldCount(paused)}.`;
  return { state: 'paused', text: 'Paused', label: 'Paused: resume all factories', line, ...lists } satisfies PauseWords;
}
