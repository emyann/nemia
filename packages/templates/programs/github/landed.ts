/**
 * The condition `landed` on GitHub. Where the base has a merge queue, the run's own green pull request is added to it at its head, once
 * for the try, and `landed` waits with the entry's place until GitHub merges it; before that the base is read again, and merged into the
 * head first where it changed an accepted file too, or a derived path the branch changes. An entry GitHub removes unmerged is `Ejected`,
 * and is never queued again but by a retry. Where the base has no queue, the pull request is merged with a merge commit at its head, its
 * title and description the message, then the repository's checkout is fast-forwarded where it is clean on the base.
 *
 * Nothing is merged, queued or brought up while a gate that asks a yes for files has not read the very head that would land, or has a file
 * still to be accepted: `landed` waits and holds no slot. A base that moved after the turn is merged into the head again and pushed. One
 * hook merges into a base at a time, and reads under that lock that the head still holds it, so no run brought up to the base lands on
 * one that moved since; a pull request another hand merged meanwhile reads as landed. A red `ci` at the head waits, for the program's
 * `ci` to judge it again and send it back.
 */
import { acceptedAt, awaitingFiles } from '../landing/accepted.ts';
import { run, sharedOf } from '../landing/command.ts';
import { here } from '../landing/here.ts';
import { type Handed, type Judging, answered, logged, orNotRun } from '../landing/hook.ts';
import { inTurn } from '../landing/in-turn.ts';
import { landWrite } from '../landing/land-write.ts';
import { leftOut, short, withCommits } from '../landing/landing.ts';
import { lacksBase } from '../landing/refresh.ts';
import { type Mend, MENDS, mended } from '../landing/remedies.ts';
import { forwarded } from '../landing/send-back.ts';
import { folderOf, freesSlot } from '../landing/served.ts';
import type { Slot } from '../landing/slot.ts';
import { parsed } from './gh.ts';
import type { Given } from './given.ts';
import {
  type Pr,
  type Queued,
  MERGEABLE,
  aboutOf,
  ciAt,
  derivesOf,
  ghHere,
  placeOf,
  pullOf,
  pushedPast,
  queueOf,
  standsIn,
} from './pull.ts';
import { type Standing, besideOthers, blendedOn, broughtUp, derivesNamed, personal, readGithub, sentBackOnGithub } from './standing.ts';
import type { StateOf, Written } from './states.ts';

/** A state of `landed`. */
type LandedState = StateOf<'landed'>;

/** The reasons a `landed` written Unknown carries once the program queued the pull request: the places of an entry in the queue. */
const QUEUED_REASONS: readonly string[] = ['Queued', 'Testing', 'Merging', 'Unmergeable'] satisfies LandedState[];

/** Whether the program queued the pull request on this try: `landed` is served with a code it writes only once it did. */
const queuedIn = ({ status, reason }: Judging['was']) => status === 'Unknown' && QUEUED_REASONS.includes(reason ?? '');

/** A head that is not the landing's to move: none to judge, or one already in the base's merge queue. */
const AS_IS = { current: true, holder: null };

/**
 * Whether the run's head lands as it is, never brought up to the base: a base with a merge queue tests it there, but for what the merge
 * could blend (`blendsOnQueue`), a run that lands side by side was tested merged with the base, and any other head holds the base after a
 * fetch.
 * @param r What was read of the run's pull request, its own open one.
 * @param given What the factory names.
 * @param queued The base has a merge queue.
 */
async function landsAsIs(r: Standing, given: Given, queued: boolean) {
  if (queued) return !(await blendsOnQueue(r, given));
  return (await besideOthers(r, given)) || !(await lacksBase(r.onto, r.pr!.headRefOid));
}

/**
 * Whether the head may land as it is, and whether the run first waits for the slot another holds, which on a base with a merge queue
 * only a run that changes a derived path does.
 * @param r What was read of the run's pull request, its own open one.
 * @param given What the factory names.
 * @param q What was read of the base's merge queue.
 * @param accepted Whether each gate accepted the head: the slot is taken only then, since a run that waits for files holds none.
 * @param judging What the hook judges.
 * @param slot The landing's slot.
 */
async function beforeLanding(r: Standing, given: Given, q: Queued, accepted: boolean, { served }: Judging, slot: Slot) {
  if (q.entry !== null) return AS_IS;
  const queued = q.queue !== 'none';
  const needs = queued && (await derivesNamed(r, given));
  const holder = !needs ? null : accepted ? await slot.take(served) : await slot.look(served);
  return { current: await landsAsIs(r, given, queued), holder };
}

/**
 * Whether the merge the base's queue would make of the head is one nothing judges: the base changed an accepted file too, or both changed
 * a path the factory derives. Read at each ask, since the base moves between the turn and the queue.
 * @param r What was read of the run's pull request.
 * @param given What the factory names.
 */
const blendsOnQueue = async (r: Standing, given: Given) =>
  (await blendedOn(r)).length > 0 || ((await derivesNamed(r, given)) && (await derivesOf(r.onto, r.pr!.headRefOid, given.derives, 'base')));

/**
 * The True of a merged pull request, in the few words a person reads as the run's result; the checkout is fast-forwarded, and that and
 * the commit go to the program's own log.
 * @param r What was read of the run's pull request.
 * @param pr The merged pull request.
 * @param how The commit it merged at or as, in words.
 */
async function mergedAs(r: Standing, pr: Pr, how: string) {
  const { onto } = r;
  logged(r.id, `#${pr.number} is merged ${how}; ${await forwarded(r.repo, onto)}`);
  return { status: 'True' as const, reason: 'Merged' as const, message: `Merged as #${pr.number} into ${onto}: ${pr.url}` };
}

/** What `mergedInTurn` answers where the base moved since the head was read to hold it: all is read again. */
const MOVED = 'moved';

/**
 * The run's own green pull request merged at its head, one merge into a base at a time: `MOVED` where the base moved past a head that
 * was brought up to it, else the condition's word, the checkout fast-forwarded after.
 */
async function mergedInTurn(r: Standing, pr: Pr, given: Given) {
  const { cwd } = here();
  const made = await inTurn({ kind: 'base', of: `${sharedOf(cwd) ?? cwd} ${r.onto}` }, async () =>
    !(await besideOthers(r, given)) && (await lacksBase(r.onto, pr.headRefOid)) ? MOVED : await mergedOn(r, pr),
  );
  return made === MOVED || 'status' in made ? made : await mergedAs(r, made.merged, made.how);
}

/** The pull request merged with its title and description as the message, by this program or by another hand meanwhile, or declined. */
async function mergedOn(r: Standing, pr: Pr) {
  const said = parsed<{ title: string; body: string }>(
    `#${pr.number}`,
    await ghHere('pr', 'view', String(pr.number), '--json', 'title,body'),
  );
  const merged = await run('gh', [
    'pr',
    'merge',
    String(pr.number),
    '--merge',
    '--match-head-commit',
    pr.headRefOid,
    '--subject',
    said.title,
    '--body',
    said.body,
  ]);
  if (merged.status === 0) return { merged: pr, how: `with a merge commit, its head at ${short(pr.headRefOid)}` };
  const now = await pullOf(r.id, r.onto);
  if (now.pull === 'merged') return { merged: now.pr, how: `as ${short(now.oid)}, by another hand` };
  return personal(
    `GitHub declined to merge #${pr.number} at ${short(pr.headRefOid)}: ${merged.err}\nNothing landed.`,
    'MergeDeclined',
    mended(r, MENDS.declined(pr)),
  );
}

/**
 * Why `landed` is refused, the code that goes with it, who unblocks it and what mends it: a person, but for a ci only cancelled, which a
 * recheck reads again once CI ran it again. A conflict is sent back to the work instead, which gives its own fixes.
 */
function whyNot(r: Standing, ci: { words: string }, left: Awaited<ReturnType<typeof leftOut>>, q: Queued, enqueued: boolean) {
  const person = <S extends LandedState>(why: string, reason: S, mend: Mend) => ({ why, reason, unblock: 'person' as const, mend });
  if (r.found.pull === 'other') return person(r.found.why, r.found.reason, r.found.mend);
  if (r.found.pull === 'merged')
    return person(
      `the merge of #${r.found.pr.number} leaves out ${withCommits(left)}, commits whose patch it does not hold`,
      'LeftOut',
      MENDS.leftOutMerged(r.found.pr, withCommits(left)),
    );
  if (!r.pr) return person('no pull request of the run is open', 'NoPullRequest', MENDS.noPull());
  if (r.ownNot) return person(r.ownNot.why, 'NotOwn', r.ownNot.mend);
  if (left.length)
    return person(
      `merging #${r.pr.number} would leave out ${withCommits(left)}, commits whose patch ${short(r.pr.headRefOid)} does not hold`,
      'LeftOut',
      MENDS.leftOut(r.pr, withCommits(left), r.pr.headRefName),
    );
  if (q.queue !== 'none' && enqueued && q.removed)
    return person(
      `GitHub removed #${r.pr.number} from the merge queue of ${r.onto}${q.removed.reason ? `, saying: "${q.removed.reason}"` : ''}`,
      'Ejected',
      MENDS.ejected(r.pr, r.pr.headRefName),
    );
  if (q.queue === 'other')
    return person(
      `the merge queue of \`${r.onto}\` merges by squash or rebase, which leaves no merge commit holding the run's commits`,
      'QueueMergeMethod',
      MENDS.queueMethod(r.pr, r.onto),
    );
  if (q.queue !== 'none' && r.pr.mergeable?.toUpperCase() === 'CONFLICTING')
    return { why: `#${r.pr.number} conflicts with \`${r.onto}\``, reason: 'Conflicting' as const };
  return {
    why: `${ci.words}, and only a green pull request lands`,
    reason: 'CiCancelled' as const,
    unblock: 'recheck' as const,
    mend: MENDS.rerun(`${r.pr.url}/checks`),
  };
}

/**
 * What `landed` waits on, in words and with its code, at the run's own head: a push, the queue, a person's yes for a file, the slot, ci, a
 * gate that has not read the head yet, then GitHub.
 */
async function whyWait({ r, pushing, ci, mergeable, q, enqueued, accepted, current, holder }: Awaited<ReturnType<typeof readLanded>>) {
  const pr = r.pr!;
  if (pushing)
    return {
      reason: 'AwaitingPush' as const,
      message: `GitHub still shows #${pr.number} at ${short(pr.headRefOid)}, and \`${pr.headRefName}\` is pushed past it: waiting for GitHub to show the push`,
    };
  if (q.entry !== null || (enqueued && !q.removed)) return { reason: placeOf(q.entry), message: standsIn(pr, r.onto, q.entry) };
  const { owed, ...files } = await awaitingFiles(
    r.id,
    r.gates,
    r.named.filter((it) => it.branch === pr.headRefName),
  );
  if (!accepted && owed) return files;
  if (holder !== null)
    return {
      reason: 'Behind' as const,
      message: `waiting behind ${holder}, which is landing: #${pr.number} changes a derived file, gave the slot up while it waited for files, and takes it again before it is queued`,
    };
  if (!accepted && !current) return files;
  if (ci.ci === 'pending') return { reason: 'AwaitingCi' as const, message: `${ci.words}: waiting for ci on the head that lands` };
  if (!accepted) return files;
  return {
    reason: 'AwaitingMergeable' as const,
    message: `GitHub has not yet said whether #${pr.number} can be merged (\`${mergeable || 'unknown'}\`): waiting for it to compute the merge`,
  };
}

/** The base's merge queue and the pull request's place in it, where the run's pull request is open; the base has none to a merged one. */
async function queueOfOpen(r: Standing) {
  const open = r.pr !== undefined && (r.found.pull === 'open' || r.found.pull === 'conflicting');
  return open ? await queueOf(r.pr!.number) : ({ id: '', queue: 'none', entry: null, removed: null } satisfies Queued);
}

/**
 * What the program reads of the run's pull request for `landed`: what `landWrite` asks, and the words that say why it waits or refused.
 * Whether the head holds the base is read after a fetch, and ci at the head only where it does: a head the base moved past is brought up
 * before ci is asked of it, unless the base has a merge queue, which tests the head on the base itself. What that merge could blend, and
 * whether another run holds the slot a derived path needs, are read until the pull request is queued.
 * @param judging What the hook judges: its run, and what is served of `landed`, whose code says whether the pull request was queued on
 *   this try.
 * @param given What the factory names.
 * @param slot The landing's slot.
 */
async function readLanded(judging: Judging, given: Given, slot: Slot) {
  const r = await readGithub(judging.served);
  const pr = r.pr;
  const merged = r.found.pull === 'merged';
  const head = ('oid' in r.found ? r.found.oid : pr?.headRefOid) ?? '';
  const left = head ? await leftOut(r.named, head) : [];
  const accepted = acceptedAt(r.gates, head);
  const mergeable = (pr?.mergeable ?? '').toUpperCase();
  const pushing = pr !== undefined && !merged && !r.ours && (await pushedPast(pr, r.named));
  const judge = pr !== undefined && !merged && r.ours && left.length === 0;
  const q = await queueOfOpen(r);
  const enqueued = queuedIn(judging.was);
  const { current, holder } = judge && !enqueued ? await beforeLanding(r, given, q, accepted, judging, slot) : AS_IS;
  const ci = judge && current ? await ciAt(pr, given.check) : { ci: 'pending' as const, words: 'there is no head to judge' };
  return { r, head, left, mergeable, pushing, ci, current, holder, q, enqueued, accepted };
}

/**
 * The pull request added to the base's merge queue at its head (`enqueuePullRequest` with `expectedHeadOid`, which GitHub refuses where
 * the head moved): Unknown with its place, or False where GitHub declines. The mutation, not `gh pr merge`, which enables auto-merge
 * with exit 0 where checks have not passed and so says nothing of whether the pull request is queued.
 * @param r What was read of the run's pull request.
 * @param pr The run's own open pull request.
 * @param q What was read of the queue, with the pull request's GraphQL id.
 */
async function queuedOn(r: Standing, pr: Pr, q: Queued) {
  const { onto } = r;
  const ran = await run('gh', [
    'api',
    'graphql',
    '-f',
    'query=mutation($pull: ID!, $head: GitObjectID) { enqueuePullRequest(input: { pullRequestId: $pull, expectedHeadOid: $head }) { mergeQueueEntry { position state } } }',
    '-f',
    `pull=${q.id}`,
    '-f',
    `head=${pr.headRefOid}`,
  ]);
  if (ran.status !== 0)
    return personal(
      `GitHub declined to add #${pr.number} at ${short(pr.headRefOid)} to the merge queue of \`${onto}\`: ${ran.err}\nNothing is queued.`,
      'EnqueueDeclined',
      mended(r, MENDS.declined(pr)),
    );
  const taken = parsed<{ data?: { enqueuePullRequest?: { mergeQueueEntry?: Queued['entry'] } } }>(
    `the queue entry of #${pr.number}`,
    ran.out,
  ).data?.enqueuePullRequest?.mergeQueueEntry;
  logged(r.id, `#${pr.number} is added to the merge queue of ${onto} at ${short(pr.headRefOid)}`);
  return { status: 'Unknown' as const, reason: placeOf(taken ?? null), message: standsIn(pr, onto, taken ?? null) };
}

/** What is done for `landed`, all read again where the base moved meanwhile, and what is written, about the run's pull request. */
async function landedOn(judging: Judging, given: Given, slot: Slot) {
  for (;;) {
    const read = await readLanded(judging, given, slot);
    const said = await landedMade(judging, given, read);
    if (said !== MOVED) return { ...said, ...aboutOf(read.r.found) } satisfies Written<'landed'>;
  }
}

/** What the program does for `landed` on GitHub once the pull request is read, and what it says of it. */
async function landedMade({ held }: Judging, given: Given, read: Awaited<ReturnType<typeof readLanded>>) {
  const { r, head, left, mergeable, pushing, ci, current, holder, q, enqueued, accepted } = read;
  const act = landWrite({
    pull: r.found.pull,
    ours: r.ours,
    pushing,
    mergeable: mergeable === MERGEABLE ? 'yes' : mergeable === 'CONFLICTING' ? 'no' : 'unknown',
    ci: ci.ci,
    current,
    leftOut: left.length > 0,
    queue: q.queue,
    behind: holder !== null,
    entry: q.entry !== null,
    enqueued,
    removed: q.removed !== null,
    accepted,
  });
  if (act === 'pass') return await mergedAs(r, r.pr!, `as ${short(head)}, a merge commit holding every result branch`);
  if (act === 'wait') return { status: 'Unknown' as const, ...(await whyWait(read)) };
  if (act === 'refresh') {
    const pr = r.pr!;
    return await broughtUp(
      r,
      pr,
      given,
      held,
      'Unknown',
      (pushed) =>
        `\`${r.onto}\` moved past ${short(pr.headRefOid)} after the turn: it is merged into \`${pr.headRefName}\`${given.refresh ? ` and refreshed (\`${given.refresh}\`)` : ''}, ${short(pushed)} is pushed, and the landing waits for ci on it`,
    );
  }
  if (act === 'rejudge')
    return {
      status: 'Unknown' as const,
      reason: 'CiRed' as const,
      message: `${ci.words}: nothing is merged, and ci is judged again there, which sends a red that stands back to the work`,
    };
  if (act === 'merge') return await mergedInTurn(r, r.pr!, given);
  if (act === 'enqueue') return await queuedOn(r, r.pr!, q);
  const not = whyNot(r, ci, left, q, enqueued);
  const refused = { message: `${not.why}. Nothing is merged.`, reason: not.reason };
  if (not.reason === 'Conflicting') return await sentBackOnGithub(r, [], refused);
  return {
    status: 'False' as const,
    message: refused.message,
    unblock: not.unblock,
    reason: refused.reason,
    remedies: mended(r, not.mend),
  };
}

/**
 * Answers `landed`.
 * @param call What the hook was handed.
 * @param given What the factory names.
 * @param slot The landing's slot, given back once `landed` is decided or waits on what is not the landing's.
 */
export const landedOf = (call: Handed, given: Given, slot: Slot) =>
  answered('landed', call, folderOf, async (judging) => {
    const { name } = judging.served.metadata;
    try {
      const said = await orNotRun(() => landedOn(judging, given, slot));
      if (freesSlot(said)) slot.release(name);
      return said;
    } catch (err) {
      slot.release(name);
      throw err;
    }
  });
