/**
 * What the Factory works out about the runs, without React Flow: which are in flight, what a card
 * says, where a card goes, and how many cells an open card takes. Pure.
 */
import type { AtWork, RunToDecide } from './api/judged.ts';
import type { RunView } from './api/judged.ts';
import { durationWords } from './duration.ts';
import { instantWhole } from './instant.ts';
import { ENDED, STANDING } from './words.ts';
import type { Frozen } from './frozen.ts';

/**
 * Whether a run is in flight: `assess` has it `running`, or it still moves — the engine holds a task of
 * it, or a tick would still file one (the api's `moving`).
 *
 * Nothing here reads a step's words. The status alone is not enough: `assess` reads a fan-out as failed once one step is final without
 * letting its followers run, while a sibling's session still works. A run is finished once it has stopped moving without running:
 * succeeded; failed at a refused check or a step signed off blocked, whose followers read `pending` and will never be filed; or cancelled,
 * its stop took effect. A run such a stop leaves waiting on a person is read by `waitsOnYou`; the rest are in
 * Runs' finished list.
 *
 * A run started `--after` runs that have not succeeded is in flight while each may still succeed: it moves, since the tick files its
 * roots when
 * they do, and its row says so until it starts. Not once one never will without a person (`waiting.waitingOnYou`) — no
 * such run, a failed or cancelled one — though `assess`, which knows nothing of the gate, still calls it running: nothing of it moves
 * until a person acts, and it waits on them.
 *
 * So is a run a person holds until runs succeed (the CLI's `hold`), and on the same terms. `assess` calls a held run running whatever its
 * steps say, and the tick lifts the hold when those runs succeed, though nothing of it is filed before then. Not once only a person
 * lifts it
 * (`holding.waitingOnYou`): then it waits on them (`waitsOnYou`). A listing without `holding` is read as holding nothing.
 *
 * So is a run that asks something of a person (`asksOfAPerson`) that someone has in hand (`assignee`): it is theirs, not the person's.
 * @param run The run: its status, whether it moves, what it waits on, who holds it, what it asks and who has it in hand, where the
 * listing says them.
 */
export const inFlight = (run: Frozen<Pick<RunView, 'status' | 'moving'> & Held & { waitingOnYou?: RunView['waitingOnYou'] }>) =>
  run.moving ||
  (Boolean(run.assignee) && asksOfAPerson({ ...run, cancelledAt: run.cancelledAt ?? null, waitingOnYou: run.waitingOnYou ?? [] })) ||
  (run.status === 'running' && !run.waiting?.waitingOnYou && !run.holding?.waitingOnYou);

/**
 * The runs of the light answer as one list: those that wait on a person, then those in flight, each run once. Every run the board calls
 * in flight (`inFlight`) is among them, a run at its gate that still moves with the waiting.
 * @param open The light answer's rows: those that wait on a person, and those in flight.
 */
export const openRows = <T>(open: { waiting: readonly T[]; inFlight: readonly T[] }) => [...open.waiting, ...open.inFlight];

/** What `inFlight` and `waitsOnYou` read beside their own fields, each read as absent where a listing lacks it. */
type Held = {
  waiting?: RunView['waiting'];
  holding?: RunView['holding'];
  assignee?: RunView['assignee'];
  cancelledAt?: string | null;
};

/**
 * What a person has to decide about the run's result, off the api's `toDecide`: a step's gate, or a branch nobody merged. Null
 * while there is nothing — and for a listing without `toDecide`, read tolerantly as `onYouOf` is, since the Factory polls the list and a
 * refusal would take the whole floor down for a word.
 * @param run The run, by the api's `toDecide`; absent or null where there is nothing to decide.
 */
export const toDecideOf = (run: { toDecide?: Frozen<RunToDecide> | null }) => run.toDecide ?? null;

/**
 * Whether anything of the run is asked of a person, whoever has it in hand: a step does (`waitingOnYou`) — at its gate anywhere in
 * the run, or signed off blocked — or a run it waits on never succeeds without one — what the CLI's `ls` prints `→ waiting on you` for,
 * either way — or a hold on it only a person lifts (`holding.waitingOnYou`: a run it is held until is cancelled, gone, or not there).
 * Not once it is cancelled: a cancelled run waits on nobody, whatever its steps last said.
 * @param run The run: the steps that wait on you, when it was called off, and what it waits on and who holds it.
 */
const asksOfAPerson = (run: Frozen<Pick<RunView, 'waitingOnYou' | 'cancelledAt'> & Held>) =>
  !run.cancelledAt && (run.waitingOnYou.length > 0 || Boolean(run.waiting?.waitingOnYou) || Boolean(run.holding?.waitingOnYou));

/**
 * Whether the run waits on you, the package's one decider mirrored (`waitsOnYou`, the orchestrator's phase.ts): it asks something of a
 * person (`asksOfAPerson`) and nobody has it in hand (`assignee`). A run someone has in hand is in flight (`inFlight`), its asks still
 * offered to anyone who may answer them.
 * @param run The run: the steps that wait on you, when it was called off, what it waits on, who holds it and who has it in hand.
 */
export const waitsOnYou = (run: Frozen<Pick<RunView, 'waitingOnYou' | 'cancelledAt'> & Held>) => asksOfAPerson(run) && !run.assignee;

/**
 * Who a run waits on, as the CLI's `ls` names them after `→ waiting on you:` — `approve plan` for a step at its gate — off the api's
 * `waitingOnYouWords`; and for a run given without `waitingOnYouWords`, the steps by name (`waitingOnYou`).
 *
 * Without the step whose gate the to-decide line already says, as the CLI's `ls` prints it (cli/main.ts): that line is above, it
 * names the step and the command, and the same step is not asked for twice. A run may then wait on you with nothing here to name — the
 * whole of what is asked is the decision — so a caller that says `waiting on you:` asks whether there is anything to say first.
 * @param run The run: the steps that wait on you, the api's words for them where it gave them, and what it has to decide.
 */
export const onYouOf = (
  run: Frozen<Pick<RunView, 'waitingOnYou'> & { waitingOnYouWords?: readonly string[]; toDecide?: RunToDecide | null }>,
) => {
  const said = run.waitingOnYouWords ?? run.waitingOnYou;
  const decide = toDecideOf(run);
  return decide?.kind === 'approve' ? said.filter((one) => one !== `approve ${decide.step}`) : said;
};

/**
 * Where a run stands, in a word (`STANDING`), as the start form offers it to wait on: cancelled; waiting, on you (`waitsOnYou`) — a run
 * that waits on a run that never succeeds is one, though it has filed nothing and is not in flight; running; or finished.
 * @param run The run as the api lists it.
 */
export const standingOf = (run: Pick<RunView, 'cancelledAt' | 'status' | 'moving' | 'waitingOnYou' | 'waiting'>) =>
  run.cancelledAt ? ENDED.cancelled.word : waitsOnYou(run) ? STANDING.waiting : inFlight(run) ? STANDING.running : STANDING.finished;

type Clocked = Frozen<
  Pick<RunView, 'createdAt' | 'startedAt' | 'cancelledAt'> & Held & { waitingOnYou?: RunView['waitingOnYou']; atWork?: AtWork | null }
>;

/**
 * How long a run waited before it started — created to its first filing — or null while nothing of it is filed.
 * @param run The run: when it was created, and when it started (null while nothing of it is filed).
 */
export const waitedMs = (run: Pick<RunView, 'createdAt' | 'startedAt'>) =>
  run.startedAt === null ? null : Math.max(0, Date.parse(run.startedAt) - Date.parse(run.createdAt));

/**
 * Whether a run's clock still counts, second by second: the time at work of a run a task of which still runs (`AtWork.since`), and the
 * wait of a run nothing of which is filed yet and nobody called off — `finished` on the floor for one that waits on a run that never
 * lands, and waiting all the same. A run without the api's time at work counts while it is in flight, as `finished` says.
 * @param run The run's times: created, started, called off, and its time at work where the api gives it.
 * @param finished Whether the floor reads the run as finished, not in flight.
 */
export const clockCounts = (run: Clocked, finished: boolean) => {
  if (run.startedAt === null) return run.cancelledAt === null;
  return run.atWork ? run.atWork.since !== null : !finished;
};

/** A run's time at work at `now`: what ran and ended (`AtWork.ms`), and the time since what still runs started. */
const atWorkMs = (atWork: AtWork, now: number) => atWork.ms + (atWork.since === null ? 0 : Math.max(0, now - Date.parse(atWork.since)));

/**
 * Whether a run is over, for its clock: nothing of it runs (`AtWork.since`), and it is called off, or `finished` and waiting on nobody
 * (`waitsOnYou`) — a run at a gate has only stopped until a person answers.
 */
const isOver = (run: Clocked & { atWork: AtWork }, finished: boolean) =>
  run.atWork.since === null && (run.cancelledAt !== null || (finished && !waitsOnYou({ ...run, waitingOnYou: run.waitingOnYou ?? [] })));

/** An ISO instant whole, as a clock's title says it in the browser's time zone (`instantWhole`). */
const whole = (iso: string) => instantWhole(new Date(iso));

/** The sentence a clock's title ends on for a run that waited a second or more before its first filing (`waitedMs`); else nothing. */
const waitedSentence = (run: Pick<RunView, 'createdAt' | 'startedAt'>) => {
  const waited = waitedMs(run) ?? 0;
  return waited >= 1000
    ? ` Created ${whole(run.createdAt)}, and waited ${durationWords(waited, 'second')} before its first step was filed.`
    : '';
};

/** The clock's title past the start: the time at work, the start, the end or that it still goes, the wall time, and the wait before. */
function workedTitle(run: Clocked & { startedAt: string; atWork: AtWork }, now: number, over: boolean) {
  const started = Date.parse(run.startedAt);
  const { endedAt } = run.atWork;
  const end = !over
    ? `still going: ${durationWords(now - started, 'second')} from start to now`
    : endedAt === null
      ? 'and no session or check of it ran'
      : `ended ${whole(endedAt)}: ${durationWords(Date.parse(endedAt) - started, 'second')} from start to end`;
  return `At work ${durationWords(atWorkMs(run.atWork, now), 'second')}. Started ${whole(run.startedAt)}, ${end}.${waitedSentence(run)}`;
}

/** Where a run's clock is drawn: on a card of the Factory's floor or a run's page, or in a row of the runs page's tables. */
type ClockPlace = 'card' | 'row';

/** What a run's clock says in a table's column, where there is room for one short fact: the time at work, to the minute. */
const rowWords = (run: Clocked, now: number) => {
  if (run.startedAt === null) return 'not started';
  return run.atWork ? durationWords(atWorkMs(run.atWork, now), 'minute') : 'not judged';
};

/**
 * What a run's clock says, wherever the board says how long a run has been going: `words` on the Factory's card, `at` the instant they
 * count from, and `title` the times in full. `finished` is the card's: not in flight. `place` is where the words are drawn — a card says
 * a sentence (`waiting for 56m`, `1h 05m at work`), a row of a table one short fact and nothing it says twice (`rowWords`): `1h 05m`,
 * `not started` for a run nothing of which is filed yet, whose minutes since it was created are not time at work and whose Created
 * column already says them, and `not judged` for a run the api gives no time at work of. Either way the `title` is the whole of it.
 *
 * Its time at work (`AtWork`), the api's: how long any session or check of it ran, two at once counted once, a wait at a gate, a hold or
 * a slot counted for nothing. A run that is over took it (`took 2h 10m`); any other is at work (`1h 05m at work`), the time since what
 * still runs started added as `now` moves. The title gives the start, the end or that it still goes, and the wall time between.
 *
 * Counted from when it started (`startedAt`, its first filing), never from when it was created: a run started `--after` runs is created,
 * then waits, doing nothing, until they succeed, and that wait is not time at work. Until it starts it says it is waiting, for as long
 * as it
 * has — what it waits on is the card's line above (`waiting.word`), and the title's — and a run called off before it started never did.
 * A run the api could not judge has no time at work, and says when it started.
 * @param run The run's times: created, started, called off, and its time at work where the api gives it.
 * @param now The instant the clock reads, in ms since the epoch.
 * @param finished Whether the floor reads the run as finished, not in flight.
 * @param place Where the words are drawn: on a card, the default, or in a row of a table.
 */
export function runClock(run: Clocked, now: number, finished: boolean, place: ClockPlace = 'card') {
  const said = (words: string) => (place === 'row' ? rowWords(run, now) : words);
  if (run.startedAt === null) {
    const created = `Created ${whole(run.createdAt)}.`;
    const since = durationWords(now - Date.parse(run.createdAt), 'second');
    return run.cancelledAt !== null
      ? { words: said(`created ${since} ago`), at: run.createdAt, title: `${created} Called off before anything of it was filed.` }
      : {
          words: said(`waiting for ${since}`),
          at: run.createdAt,
          title: `${created} Nothing of it is filed yet${run.waiting ? `: ${run.waiting.word}` : ''}.`,
        };
  }
  const { startedAt, atWork } = run;
  if (atWork) {
    const over = isOver({ ...run, atWork }, finished);
    const worked = durationWords(atWorkMs(atWork, now), 'second');
    return {
      words: said(over ? `took ${worked}` : `${worked} at work`),
      at: startedAt,
      title: workedTitle({ ...run, startedAt, atWork }, now, over),
    };
  }
  const since = durationWords(now - Date.parse(startedAt), 'second');
  const title = `Started ${whole(startedAt)}.${waitedSentence(run)}`;
  return { words: said(finished ? `started ${since} ago` : `${since} since it started`), at: startedAt, title };
}

/**
 * A card's title: the brief's first line with words on it, without a heading's hashes; else the run id.
 * @param run The run, by its id and its brief.
 */
export const titleOf = (run: Pick<RunView, 'id' | 'brief'>) =>
  run.brief
    .split('\n')
    .map((line) => line.replace(/^\s*#+\s*/, '').trim())
    .find(Boolean) ?? run.id;

/**
 * The repo by its folder's name, which is what a person calls it; the full path is for machines.
 * @param repo The repository's path.
 */
export const repoName = (repo: string) =>
  repo
    .split(/[\\/]+/)
    .filter(Boolean)
    .at(-1) ?? repo;

/**
 * Oldest first, so a run that starts takes the next free cell and moves no card already down.
 * @param runs The runs, by their ids and when each was created; ties go by id.
 */
export const byAge = <T extends Pick<RunView, 'id' | 'createdAt'>>(runs: readonly T[]) =>
  [...runs].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
