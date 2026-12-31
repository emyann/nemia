/**
 * The condition `turn`, the landing's one slot. First, where the tip of the run's result branch is past the head of its pull request (a
 * commit made since the last push, by a step after it or by a person), the tip is pushed, never forced, whoever holds the slot, and the
 * turn waits until GitHub shows it. Then one run at a time holds it, the one started first of those that wait; every other waits, naming
 * the run it is behind. Where the head lacks the base, the base is merged into it first and pushed, so `ci` judges the very tree that
 * lands. Where the base has a merge queue, only a run whose branch changes a path the factory derives takes the slot, since GitHub builds
 * the merge group itself and nothing can derive a file inside it; every other is given the turn at once, `Parallel`, and is not brought
 * up. The same holds under `landingParallel` on a base with no queue, for a run that derives nothing and does not conflict.
 */
import { pushTo } from '../landing/command.ts';
import { here } from '../landing/here.ts';
import { type Handed, type Judging, answered, orNotRun } from '../landing/hook.ts';
import { turnWrite } from '../landing/land-write.ts';
import { short } from '../landing/landing.ts';
import { lacksBase } from '../landing/refresh.ts';
import { MENDS, mended } from '../landing/remedies.ts';
import { folderOf } from '../landing/served.ts';
import type { Slot } from '../landing/slot.ts';
import type { Given } from './given.ts';
import { aboutOf, pushedPast, queueOf } from './pull.ts';
import { type Standing, broughtUp, landsAlone, personal, readGithub } from './standing.ts';
import type { Written } from './states.ts';

/** How often a run behind another looks whether it still is, in seconds. */
const LOOK_SECONDS = 10;

/** The longest a run behind another goes without its pull request being read, in milliseconds. */
const READ_MS = 30_000;

/**
 * What the program reads of the run's pull request for `turn` beyond `readGithub`: whether the base has a merge queue, whether the
 * run lands alone (`landsAlone`, asked only where it has one), and whether a head that takes the slot lacks the base.
 * Under `landingParallel` a run that derives nothing takes no slot, as under a merge queue, but a conflicting head still takes it, so its
 * refresh refuses the conflict to a person rather than leave it waiting on a merge GitHub cannot make.
 * @param r What was read of the run's pull request.
 * @param given What the factory names.
 */
async function turnFacts(r: Standing, given: Given) {
  const open = r.pr !== undefined && (r.found.pull === 'open' || r.found.pull === 'conflicting');
  const merging = open ? (await queueOf(r.pr!.number)).queue !== 'none' : false;
  const queue = merging || (given.parallel && open && r.found.pull !== 'conflicting');
  const derives = queue && (await landsAlone(r, given));
  const lacks = (!queue || derives) && r.ours && r.pr !== undefined && (await lacksBase(r.onto, r.pr.headRefOid));
  return { queue, merging, derives, lacks };
}

/**
 * The condition written for the turn where the run passes, takes no slot, or waits.
 * @param act What `turnWrite` decided.
 * @param r What was read of the run's pull request.
 * @param holder The run it waits behind, where it waits for the slot.
 * @param queue Runs that derive nothing take no slot.
 * @param merging The base has a merge queue.
 */
function turnSaid(act: 'pass' | 'parallel' | 'wait', r: Standing, holder: string | null, queue: boolean, merging: boolean) {
  if (act === 'parallel')
    return {
      status: 'True' as const,
      reason: 'Parallel' as const,
      message: merging
        ? `the landing's turn, with no slot: \`${r.onto}\` has a merge queue, which tests #${r.pr?.number} on \`${r.onto}\` and the pull requests ahead of it, and its branch changes no path the factory derives`
        : `the landing's turn, with no slot: the factory lands side by side (\`landingParallel\`), #${r.pr?.number} is merged once it is mergeable and green, and its branch changes no path the factory derives`,
    };
  if (act === 'wait') {
    const conflict =
      r.found.pull === 'conflicting'
        ? `. #${r.pr?.number} conflicts with \`${r.onto}\`: once its turn comes, \`${r.onto}\` is merged into it, or it is sent back to the implementer to merge it`
        : '';
    return {
      status: 'Unknown' as const,
      reason: holder !== null ? ('Behind' as const) : ('NoPullRequest' as const),
      message:
        holder !== null
          ? `waiting behind ${holder}, which is landing: ${queue ? 'one run that changes a derived file lands at a time' : 'one run lands at a time'}${conflict}`
          : `no open pull request has a branch of \`wf/${r.id}/\` as its head: the implement step opens it`,
    };
  }
  const merged = r.found.pull === 'merged';
  return {
    status: 'True' as const,
    reason: merged ? ('Merged' as const) : ('Slot' as const),
    message: merged
      ? `#${r.pr?.number} is merged already`
      : `the landing's turn: ${short(r.pr?.headRefOid ?? '')} holds \`${r.onto}\`, and ci judges it`,
  };
}

/**
 * The tip of the run's result branch pushed to its pull request's branch, never forced, a commit made since the head GitHub shows:
 * Unknown with the tip pushed, for GitHub to show and `ci` to judge, or False where git rejects the push.
 * @param r What was read of the run's pull request.
 */
async function pushedTip(r: Standing) {
  const pr = r.pr!;
  const mine = r.named.find((it) => it.branch === pr.headRefName)!;
  const push = await pushTo(here().cwd, mine.tip, mine.branch);
  if (push.status !== 0)
    return personal(
      `\`git push origin ${short(mine.tip)}:refs/heads/${mine.branch}\` was declined, so the commits made since #${pr.number}'s head are not pushed: ${push.err}`,
      'PushRejected',
      mended(r, MENDS.pushDeclined(mine.branch)),
    );
  return {
    status: 'Unknown' as const,
    reason: 'AwaitingPush' as const,
    message: `\`${mine.branch}\` is at ${short(mine.tip)}, past #${pr.number}'s head ${short(pr.headRefOid)}: pushed, waiting for GitHub to show it and ci to judge it`,
  };
}

/** What the program does for `turn` once the pull request is read, and what it says of it. */
async function turnMade(r: Standing, { served, held }: Judging, given: Given, slot: Slot) {
  const { queue, merging, derives, lacks } = await turnFacts(r, given);
  const pushing = r.ahead && (await pushedPast(r.pr!, r.named));
  const act = (behind: boolean) =>
    turnWrite({ held: behind, pull: r.found.pull, ours: r.ours, lacksBase: lacks, queue, derives, ahead: r.ahead, pushing });
  const holder = act(false) === act(true) ? null : await slot.take(served);
  return await turnActed(r, act(holder !== null), given, held, holder, { queue, merging });
}

/** The act `turnWrite` decided done, and what it says. */
async function turnActed(
  r: Standing,
  act: ReturnType<typeof turnWrite>,
  given: Given,
  held: Judging['held'],
  holder: string | null,
  { queue, merging }: { queue: boolean; merging: boolean },
) {
  if (act === 'push') return await pushedTip(r);
  if (act === 'wait' && r.ahead)
    return {
      status: 'Unknown' as const,
      reason: 'AwaitingPush' as const,
      message: `GitHub still shows #${r.pr?.number} at ${short(r.pr?.headRefOid ?? '')}, and \`${r.pr?.headRefName}\` is pushed past it: waiting for GitHub to show the push`,
    };
  if (act === 'pass' || act === 'parallel' || act === 'wait') return turnSaid(act, r, holder, queue, merging);
  if (act === 'refuse') {
    const { why, mend } = (r.found.pull === 'other' ? r.found : r.ownNot) ?? {
      why: "the pull request is not the run's own",
      mend: MENDS.noPull(),
    };
    return personal(`${why}. Nothing is merged.`, r.found.pull === 'other' ? r.found.reason : 'NotOwn', mended(r, mend));
  }
  const pr = r.pr!;
  return await broughtUp(
    r,
    pr,
    given,
    held,
    'True',
    (head) =>
      `the landing's turn: \`${pr.headRefName}\` lacked \`${r.onto}\`, which is merged into it${given.refresh ? ` and refreshed (\`${given.refresh}\`)` : ''}; ${short(head)} is pushed, and ci judges it`,
  );
}

/** When the pull request of each run that waits behind another was last read, by its name, which no run of another factory has. */
const readAt = new Map<string, number>();

/**
 * What a run that waits behind another still says, read from the runs alone: nothing of GitHub is asked while another run lands, but every
 * `READ_MS`. Undefined where its pull request is read now.
 */
const stillBehind = async ({ served, was }: Judging, slot: Slot) => {
  const waits = was.status === 'Unknown' && was.reason === 'Behind';
  if (!waits || Date.now() - (readAt.get(served.metadata.name) ?? 0) >= READ_MS || (await slot.look(served)) === null) return undefined;
  return {
    status: 'Unknown' as const,
    reason: 'Behind' as const,
    message: was.message ?? '',
    ...(was.subject === null ? {} : { subject: was.subject }),
    ...(was.link === null ? {} : { link: was.link }),
    again: LOOK_SECONDS,
  };
};

/**
 * Answers `turn`.
 * @param call What the hook was handed.
 * @param given What the factory names.
 * @param slot The landing's slot.
 */
export const turnOf = (call: Handed, given: Given, slot: Slot) =>
  answered('turn', call, folderOf, async (judging) => {
    const { served } = judging;
    const id = served.metadata.name;
    const still = await stillBehind(judging, slot);
    if (still !== undefined) return still;
    try {
      const said = await orNotRun(async () => {
        const r = await readGithub(served);
        return { ...(await turnMade(r, judging, given, slot)), ...aboutOf(r.found) } satisfies Written<'turn'>;
      });
      if (said.status !== 'True' || said.reason === 'Parallel') slot.release(id);
      readAt.delete(id);
      if (said.reason !== 'Behind') return said;
      readAt.set(id, Date.now());
      return { ...said, again: LOOK_SECONDS };
    } catch (err) {
      slot.release(id);
      throw err;
    }
  });
