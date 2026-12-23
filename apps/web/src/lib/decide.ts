/**
 * What the board works out from a run's decision, without React: when to ask for it, a group's
 * bar, and what a line of a diff is. Pure. The words themselves are the api's, which are the CLI `decide`'s.
 */
import type { DecideShownOf } from '../../contracts/decide-shown.contract.ts';
import type { Decidable, Group, RunDecision, Touched } from './api/decision.ts';
import type { RunView } from './api/judged.ts';
import { stepState } from './status.ts';
import type { Frozen } from './frozen.ts';

/**
 * Whether a run has something to decide, as its page and the list read it: `assess` says it finished, or a step waits
 * on a person — and nobody called it off. The api has the last word (`isDecidable`); this only says when to ask.
 * @param run The run: its status, when it was called off (null where it was not) and the steps that wait on you.
 */
export const decidableRun = (run: Frozen<Pick<RunView, 'status' | 'cancelledAt' | 'waitingOnYou'>>) =>
  run.cancelledAt === null && run.status !== 'cancelled' && (run.status !== 'running' || run.waitingOnYou.length > 0);

/**
 * Whether the api's answer is a decision to show, rather than `running` or `nothing`.
 * @param decision The api's answer for the run, or undefined while none has come.
 */
export const isDecidable = (decision: RunDecision | undefined): decision is Decidable => Boolean(decision && 'touched' in decision);

/**
 * What the Decide section draws, by where its read stands: there is nothing to decide only once the api has said so of the run as it is
 * now, and a decision kept from an earlier state of the run is marked as being read again.
 * @param read Whether the run was asked about, whether the read failed, and the answer held, null while none has come.
 */
export const decideShown: DecideShownOf = (read) => {
  const { asked, failed, answer } = read;
  if (!asked) return 'nothing';
  if (failed) return 'trouble';
  if (answer === null) return 'reading';
  if (answer.current) return answer.decision ? 'decision' : 'nothing';
  return answer.decision ? 'rereading' : 'reading';
};

/**
 * The run's state for the decision's cache: where the run stands, who it waits on, what a hold on it says, and each step's task and
 * settled word. A decision is read again only when one of those moves: a hold written, lifted, or whose runs have succeeded.
 * A run without `holding` is stamped as one nobody holds. A step's word is read as on a run nobody holds, so a gate in flight or not
 * is one stamp either way: the hold is stamped on its own.
 *
 * A filed step still in flight is one word, whatever the engine calls it: `working`, `quiescent`,
 * `starting`, `between-attempts`, a session its harness blocked and `pending` flip between polls while nothing the decision says has moved,
 * and each flip would ask the api — an observation per task, and `git diff` — again. A step that signs off, a check that
 * settles, a try filed (a new task) all move it.
 * @param run The run: its status, when it was called off, who it waits on, its hold where it has one, and its steps.
 */
export const decisionStamp = (
  run: Frozen<
    Pick<RunView, 'status' | 'cancelledAt' | 'waitingOnYou'> & { holding?: RunView['holding'] } & {
      steps: ReadonlyArray<Pick<RunView['steps'][number], 'name' | 'taskId' | 'phase' | 'reason' | 'on' | 'via' | 'message'>>;
    }
  >,
) =>
  JSON.stringify([
    run.status,
    run.waitingOnYou,
    run.holding?.word ?? null,
    run.steps.map((s) => {
      const state = stepState(s, run.cancelledAt !== null, false);
      const inFlight = s.taskId !== null && (state === 'working' || state === 'asks-in-session' || state === 'waiting');
      return [s.name, s.taskId, inFlight ? 'in flight' : s.message];
    }),
  ]);

/**
 * A group's +/− bar, as a percentage of the track each part fills: the group with the most lines changed on the branch
 * fills it, and the others in proportion. A group of binary files only has no lines, and no bar.
 * @param group The group's added and removed lines.
 * @param most The most lines any group on the branch changed (`mostLines`); zero or less gives no bar.
 */
export function barOf(group: Pick<Group, 'added' | 'removed'>, most: number) {
  if (most <= 0) return { added: 0, removed: 0 };
  const pct = (n: number) => Math.round((n / most) * 10_000) / 100;
  return { added: pct(group.added), removed: pct(group.removed) };
}

/**
 * The most lines any of these groups changed: what `barOf` measures a bar against.
 * @param groups The groups of a branch's radius.
 */
export const mostLines = (groups: readonly Group[]) => Math.max(0, ...groups.map((g) => g.added + g.removed));

/**
 * A file's lines in the diff, off the branch's radius — both ends of a rename — when git counted it.
 * @param touched What the branch touched, or undefined where it is not known; a radius that could not be read gives undefined.
 * @param file The file's path as the diff names it, or `from → to` for a rename.
 */
export function changeOf(touched: Touched | undefined, file: string) {
  if (!touched || 'error' in touched.radius) return undefined;
  return touched.radius.changes.find((c) => c.path === file || (c.from && `${c.from} → ${c.path}` === file));
}
