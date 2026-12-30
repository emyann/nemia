/**
 * `node land.ts --github <true|false> --check <name> [--refresh <cmd>] [--derives <paths>] [--install <cmd>] [--local-check <cmd>]
 * [--parallel <true|false>] [--once]` — sdlc's landing program, the long-lived process (`programs/land/program.yaml`) that lands
 * the factory's runs one at a time,
 * outside any session, and writes the conditions the land steps of `build` and `quick` wait on. A land step is a wait node: it runs no
 * session, and passes once `turn`, `ci`, `landed` and `base-ci` are each written True for its try (`landed` alone with no remote).
 *
 * - **`turn`**, the landing's one slot (`land-write.ts`, `turnWrite`): first, where the tip of the run's result branch is past
 *   the head of its pull request (a commit made since the last push, by a step after it or by a person), the tip is pushed,
 *   never forced, whoever holds the slot, and the turn waits, Unknown, until GitHub shows it; then only one run at a time holds
 *   it True with `landed` undecided, the oldest run first (`status.startedAt`, then name); every other waits, Unknown, naming
 *   the run it is behind. Where the pull request's head lacks the base, whether or not the factory names a refresh
 *   (`--refresh`, the command that derives the files `--derives` names), the base is merged into the head first (`refresh.ts`,
 *   the factory's `--install` and command run where it names them) and pushed, so `ci` judges the very tree that lands. Where
 *   the base has a merge queue, only a run whose branch changes a path `--derives` names takes the slot, since GitHub builds
 *   the merge group itself and nothing can derive a file inside it; every other run is given the turn at once, True with the
 *   reason `Parallel`, takes no slot and is not brought up to the base. Where the factory lands side by side (`--parallel
 *   true`, its `landingParallel`) on a base with no queue, the same holds for a run whose branch changes no derived path and
 *   whose pull request GitHub does not say conflicts: it takes no slot and is not brought up to the base.
 * - **`landed`** on GitHub (`landWrite`): where the base has a merge queue (read from GitHub each pass, `mergeQueue`), the
 *   run's own green pull request is added to it (`enqueuePullRequest`, at its head, once for the try), and `landed` waits, Unknown, with
 *   the entry's place as its reason (`Queued`, `Testing`, `Merging`) until GitHub merges it. Before that the base is read again: where
 *   it changed an accepted file too, or a derived path the branch changes, it is merged into the head first, and a run that changes a
 *   derived path and gave the slot up for its files waits, `Behind`, until it is free; an entry GitHub removes unmerged is False,
 *   `Ejected`, with GitHub's words, and is never queued again but by a retry. The merge commit and its message are the queue's own.
 *   Where the base has no queue, the run's own pull request is merged with a merge commit at its head, `gh pr merge --merge
 *   --match-head-commit`, its title and description the message, then the repository's checkout fast-forwarded where it is clean on the
 *   base and behind. Nothing is merged, queued or brought up while a gate before the land step that asks a yes for files
 *   (`gate.files`, `accepted.ts`) has not read the very head that would land or has a file there still to be accepted: `landed` waits,
 *   Unknown, `AwaitingFiles`, and holds no slot. An accepted file the base changed too counts as a derived path: the run takes the
 *   slot and the base is merged into the head first, so the gate reads what the merge made of it. Only a pull request that is
 *   the run's own, mergeable, green at its head, holding the base after a fetch and leaving no result branch out is merged; under
 *   `--parallel true`, one that changes no derived path and does not conflict is merged whether it holds the base or not, as GitHub
 *   tested it merged with the base when ci ran, and `base-ci` judges main after it. A base that moved
 *   after the turn is merged into the head again, as at the turn, and pushed; `landed`
 *   then waits, Unknown, while GitHub has not shown the push or `ci` is still to come at the head, waits, Unknown with the reason
 *   `CiRed`, on a red `ci`
 *   there, which `ci-watch.ts` judges again and sends back, and is False only on a `ci` there only cancelled, a refresh that refuses, or
 *   what a person answers. Its True is the run's result as a person reads it: the merge in a few words, then the pull request's
 *   address; the commit and what was done to the checkout go to the program's own log.
 * - **`landed`** with no remote (`localWrite`), where no `turn` is written: the repository's own checkout, clean on the base, takes every
 *   result branch of the run in one `git merge --no-ff --no-commit`; the local check (`--local-check`) judges the merged tree and the
 *   merge is committed, or taken back and False written. A gate's files are waited on as on GitHub, and an accepted file the base
 *   changed too is sent back to the work, to merge the base, before anything is staged. The message: the subject is the
 *   first line of the run's brief, the body one line per commit of the result. Its True says the merge alone, the commit and the
 *   checkout in the program's own log.
 * - **`ci`** and `base-ci` are `ci-watch.ts`'s.
 *
 * Each write gives its state as its reason, one of the words its program.yaml declares for the condition (`land-states.ts`), and what it
 * is about where there is one thing: on GitHub the run's pull request, with its own page as the link; in the checkout the commit that
 * brought the result in, with no link, since it has no address.
 *
 * The passes follow the factory's unfinished runs (`follow.ts`): one on each line of their watch, and one every 30 s at the latest
 * (`WF_LAND_SECONDS`). A woken pass reads GitHub and git only for what the store moved (`pace.ts`): a condition nothing is written for
 * yet, or a `turn` the store freed; a full pass reads every due condition.
 *
 * **Level-triggered**: each pass reads the api, GitHub and git afresh and carries nothing between passes but its clock. Who holds the
 * slot is read from
 * the conditions the api serves, a merge from GitHub or git, a landing a stopped program left staged from the checkout's `MERGE_HEAD`: a
 * pull request already merged, by this program before a restart or by a person, reads as landed, and nothing lands twice. A condition
 * written True or False for the try is never written again, so a person can write one by hand (`nemia condition`). Each False says
 * who unblocks it (`--unblock`): `recheck` for a ci at the head only cancelled, which CI runs again; `person` for every other, since a
 * land step is a wait node no try of it mends. A content conflict with the base outside the paths the factory derives (a refresh that
 * leaves a path unmerged, a pull request GitHub calls conflicting under a queue, with no remote the result's merge into the base) goes back
 * to the implementer instead (`send-back.ts`, `nemia refresh <run> --base`): the condition is Unknown with the reason `SentBack` and the
 * slot is not held, the work merges the base, review reads the merge, and the land step runs again on a new try; once the run was sent
 * back twice, conflicts and reds together, the next is False for a person. A read that fails for
 * a run is said on stderr and the pass goes on. Each False says only why, and carries its fixes (`remedies.ts`): what a person does, then
 * the recheck that makes the step's next try. `condition.ts` writes it, unless the api serves just that already.
 */
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import {
  type Branch,
  type Pr,
  MERGEABLE,
  aboutOf,
  ciAt,
  derivesOf,
  placeOf,
  standsIn,
  gh,
  leftOut,
  mergeOf,
  origin,
  pastHeadOf,
  ownWhy,
  parsed,
  pullOf,
  pushedPast,
  queueOf,
  short,
  tips,
  withCommits,
  type Queued,
} from './landing.ts';
import { conditionDue } from './ci-write.ts';
import { type Standing, write } from './condition.ts';
import { ENTERS_NONE, NotRun, Refusal, Unread, base, git, pushTo, run, seconds, walled } from './exec.ts';
import { followRuns, runsScope, UNFINISHED } from './follow.ts';
import { type PassKind, readsNow } from './pace.ts';
import { type Gate, type GatedRun, acceptedAt, acceptedHere, awaitingFiles, blendedWith, filesSaid, gatesBefore } from './accepted.ts';
import { type Checkout, landWrite, localWrite, turnWrite } from './land-write.ts';
import { FailedOnConflict, Unmerged, lacksBase, refresh } from './refresh.ts';
import { type At, type Mend, MENDS, type Remedies, mended, sendBack } from './remedies.ts';
import { SENT_BACK, forwarded, sentBack } from './send-back.ts';
import type { StateOf, Written } from './land-states.ts';

/** A check of a step's current try as the api serves it, with the condition it waits on where it waits on one. */
type ServedCheck = {
  name: string;
  verdict: { result: string } | null;
  condition?: Standing & { name: string; try: number };
};

/** A step of a served run, as far as the program reads one. */
type ServedStep = GatedRun['status']['steps'][number] & {
  name: string;
  status: string;
  workspace: string | null;
  branch: string | null;
  current: { try: number } | null;
  check: ServedCheck | null;
  checks?: ServedCheck[];
};

/** A served run, as far as the program reads one. */
type ServedRun = {
  metadata: { name: string };
  spec: GatedRun['spec'] & { repo: string | null; branch: string | null; brief: string };
  status: { startedAt: string | null; steps: ServedStep[] };
};

/** A state of `landed` on GitHub. */
type LandedState = StateOf<'github', 'landed'>;

/** What the program writes of `turn`. */
type TurnWritten = Written<'github', 'turn'>;

/** The reasons a `landed` written Unknown carries once the program queued the pull request: the places of an entry in the queue. */
const QUEUED_REASONS: readonly string[] = ['Queued', 'Testing', 'Merging', 'Unmergeable'] satisfies LandedState[];

/**
 * The False of a refusal no step can mend: `message`, unblocked by a person.
 * @param message Why.
 * @param reason The state written with it.
 * @param remedies The person's fixes.
 */
const personal = <R extends string>(message: string, reason: R, remedies: Remedies) => ({
  status: 'False' as const,
  message,
  unblock: 'person' as const,
  reason,
  remedies,
});

/** What the program was started with. */
type Given = {
  github: boolean;
  check: string;
  refresh: string;
  derives: string;
  install: string;
  localCheck: string;
  installMemory: string;
  localCheckMemory: string;
  parallel: boolean;
  /** Writes, of the condition the program is settling, that a command of the factory's waits for the machine's room. */
  held?: (said: string) => void;
};

/** The most seconds between two full passes; `WF_LAND_SECONDS` sets it. */
const BACKSTOP_SECONDS = 30;

/** How many seconds the local check may run on a merged tree; `WF_LAND_CHECK_SECONDS` sets it. */
const CHECK_SECONDS = 1800;

/** The folder the program was started in, which every pass begins in: a run's worktree it read in may be gone by the next. */
const HOME = process.cwd();

/** The checks of `step` of the current try, with the condition each waits on. */
const checksOf = (step: ServedStep) => step.checks ?? (step.check ? [step.check] : []);

/** The condition `name` of the step, as served, where the step waits on it. */
const waitOn = (step: ServedStep, name: string) => checksOf(step).find((c) => c.condition?.name === name);

/** Whether each check listed before the first that waits on the condition `name` passed on this try, in order. */
const aheadOf = (checks: readonly ServedCheck[], name: string) => {
  const at = checks.findIndex((c) => c.condition?.name === name);
  return checks.slice(0, at < 0 ? 0 : at).map((c) => c.verdict?.result === 'passed');
};

/** Whether the api serves the condition as decided for the try: `True` or `False`, which the program leaves alone. */
const decidedIn = (served: ServedCheck) => served.condition?.status === 'True' || served.condition?.status === 'False';

/** The folder the run's pull request is read in: the workspace of its first step on one of `wf/<id>/…`, else the repository's. */
const folderOf = (r: ServedRun) =>
  r.status.steps.find((s) => s.workspace !== null && s.branch?.startsWith(`wf/${r.metadata.name}/`))?.workspace ?? r.spec.repo ?? undefined;

/** Whether the condition is served Unknown for a conflict sent back to the implementer: left alone until its try moves behind. */
const sentBackIn = (served: ServedCheck) => served.condition?.status === 'Unknown' && served.condition.reason === SENT_BACK;

/** The run's land step: the step that waits on `landed`. */
const landStepOf = (r: ServedRun) => r.status.steps.find((s) => waitOn(s, 'landed') !== undefined)?.name ?? 'land';

/**
 * The reasons a `landed` written Unknown frees the slot with: the work is on its way back, a person is asked for files, or a run that
 * gave the slot up so waits to take it again. No other run waits behind any of them.
 */
const FREES_SLOT: readonly string[] = [SENT_BACK, 'AwaitingFiles', 'Behind'] satisfies LandedState[];

/** Whether the step's turn was given with the slot, not beside it: what a run whose `landed` freed the slot takes again. */
const takesSlot = (step: ServedStep) => {
  const turn = waitOn(step, 'turn')?.condition;
  return turn?.status === 'True' && turn.reason !== 'Parallel';
};

/** Whether the run holds the landing's slot: a land step checking, `turn` True for its try and `landed` neither decided nor freeing it. */
const holds = (r: ServedRun) =>
  r.status.steps.some((s) => {
    const landed = waitOn(s, 'landed');
    return (
      s.status === 'checking' &&
      takesSlot(s) &&
      landed !== undefined &&
      !decidedIn(landed) &&
      !(landed.condition?.status === 'Unknown' && FREES_SLOT.includes(landed.condition.reason ?? ''))
    );
  });

/** Works in `dir` from now on: every read of git and `gh` below is made there. */
function at(dir: string | undefined) {
  if (!dir || !fs.existsSync(dir)) throw new Unread(`the folder ${dir ?? '(none)'} to read the repository in does not exist`);
  process.chdir(dir);
}

/** `commits` of the run's result branches the base lacks, one line each, as the merge's body: its subjects as git holds them. */
const subjectsOf = (named: readonly Branch[], onto: string) =>
  named
    .map((it) => git(`the commits of ${it.branch}`, 'log', '--no-merges', '--reverse', '--format=- %s', `${onto}..${it.branch}`))
    .filter(Boolean)
    .join('\n');

/** What the program learns of a run's pull request for a pass over its land step, on GitHub. */
function readGithub(served: ServedRun, given: Given, holder: string | undefined) {
  const id = served.metadata.name;
  at(folderOf(served));
  origin();
  const onto = base('the landing', gh);
  const named = tips(id);
  const found = pullOf(id, onto);
  const pr: Pr | undefined = 'pr' in found ? found.pr : undefined;
  const ownNot = pr && found.pull !== 'merged' ? ownWhy(pr, onto, named) : undefined;
  const ours = pr !== undefined && found.pull !== 'merged' && ownNot === undefined;
  const ahead = pr !== undefined && !ours && (found.pull === 'open' || found.pull === 'conflicting') && pastHeadOf(pr, onto, named);
  return {
    ahead,
    id,
    onto,
    named,
    found,
    pr,
    ownNot,
    ours,
    held: holder !== undefined,
    holder,
    given,
    repo: served.spec.repo,
    step: landStepOf(served),
    gates: gatesBefore(served, landStepOf(served)),
  };
}

/**
 * What the program reads of the run's pull request for `turn` beyond `readGithub`: whether the base has a merge queue, whether the
 * run lands alone (`landsAlone`, asked only where it has one), and whether a head that takes the slot lacks the base.
 * Under `landingParallel` a run that derives nothing takes no slot, as under a merge queue, but a conflicting head still takes it, so its
 * refresh refuses the conflict to a person rather than leave it waiting on a merge GitHub cannot make.
 * @param r What the pass read of the run's pull request.
 * @param given What the program was started with.
 */
function turnFacts(r: ReturnType<typeof readGithub>, given: Given) {
  const open = r.pr !== undefined && (r.found.pull === 'open' || r.found.pull === 'conflicting');
  const merging = open ? queueOf(r.pr!.number).queue !== 'none' : false;
  const queue = merging || (given.parallel && open && r.found.pull !== 'conflicting');
  const derives = queue && landsAlone(r, given);
  const lacks = (!queue || derives) && r.ours && r.pr !== undefined && lacksBase(r.onto, r.pr.headRefOid);
  return { queue, merging, derives, lacks };
}

/**
 * Whether the run's head lands as it is, never brought up to the base: a base with a merge queue tests it there, but for what the merge
 * could blend (`blendsOnQueue`), a run that lands side by side was tested merged with the base, and any other head holds the base after a
 * fetch.
 * @param r What the pass read of the run's pull request, its own open one.
 * @param given What the program was started with.
 * @param queued The base has a merge queue.
 */
function landsAsIs(r: ReturnType<typeof readGithub>, given: Given, queued: boolean) {
  if (queued) return !blendsOnQueue(r, given);
  return besideOthers(r, given) || !lacksBase(r.onto, r.pr!.headRefOid);
}

/** A head that is not the landing's to move: none to judge, or one already in the base's merge queue. */
const AS_IS = { current: true, behind: false };

/**
 * Whether the head may land as it is, and whether the run first waits for the slot another holds, which on a base with a merge queue
 * only a run that changes a derived path does.
 * @param r What the pass read of the run's pull request, its own open one.
 * @param given What the program was started with.
 * @param q What was read of the base's merge queue.
 */
function beforeLanding(r: ReturnType<typeof readGithub>, given: Given, q: Queued) {
  if (q.entry !== null) return AS_IS;
  const queued = q.queue !== 'none';
  return { current: landsAsIs(r, given, queued), behind: queued && r.held && derivesNamed(r, given) };
}

/** Whether the program queued the pull request on this try: `landed` is served with a code it writes only once it did. */
const queuedIn = (landed: ServedCheck) => landed.condition?.status === 'Unknown' && QUEUED_REASONS.includes(landed.condition.reason ?? '');

/**
 * Whether the merge the base's queue would make of the head is one nothing judges: the base changed an accepted file too, or both changed
 * a path the factory derives. Read on each pass, since the base moves between the turn and the queue.
 * @param r What the pass read of the run's pull request.
 * @param given What the program was started with.
 */
const blendsOnQueue = (r: ReturnType<typeof readGithub>, given: Given) =>
  blendedOn(r).length > 0 || (derivesNamed(r, given) && derivesOf(r.onto, r.pr!.headRefOid, given.derives, 'base'));

/**
 * Whether the run lands side by side (`landingParallel`): its pull request open, not conflicting, and its branch changing no derived
 * path nor an accepted file the base changed too, so it is merged as GitHub tested it merged with the base, behind the base or not.
 * @param r What the pass read of the run's pull request.
 * @param given What the program was started with.
 */
function besideOthers(r: ReturnType<typeof readGithub>, given: Given) {
  return given.parallel && r.found.pull === 'open' && !landsAlone(r, given);
}

/**
 * Whether the run lands alone, brought up to the base first: its branch changes a path the factory derives, or a file accepted at one of
 * its gates that the base changed too, whose merge the gate then reads.
 * @param r What the pass read of the run's pull request.
 * @param given What the program was started with.
 */
const landsAlone = (r: ReturnType<typeof readGithub>, given: Given) => derivesNamed(r, given) || blendedOn(r).length > 0;

/**
 * The accepted files the base changed too, as the remote has the base now, after a fetch; none where no gate of the run asks about files.
 * @param r What the pass read of the run's pull request.
 */
function blendedOn(r: ReturnType<typeof readGithub>) {
  if (r.gates.length === 0 || !r.pr) return [];
  const fetched = run('git', ['fetch', 'origin']);
  if (fetched.status !== 0)
    throw new Unread(`\`git fetch origin\` failed, so the base the files are read against is unknown: ${fetched.err}`);
  return blendedWith(r.gates, `origin/${r.onto}`, r.pr.headRefOid);
}

/**
 * Whether the run's branch changes a path the factory derives, since it forked from the base.
 * @param r What the pass read of the run's pull request.
 * @param given What the program was started with.
 */
function derivesNamed(r: ReturnType<typeof readGithub>, given: Given) {
  const mine = r.pr && r.named.find((it) => it.branch === r.pr!.headRefName);
  return mine !== undefined && derivesOf(r.onto, mine.tip, given.derives);
}

/**
 * The condition written for the turn where the run passes, takes no slot, or waits.
 * @param act What `turnWrite` decided.
 * @param r What the pass read of the run's pull request.
 * @param queue The base has a merge queue.
 */
function turnSaid(act: 'pass' | 'parallel' | 'wait', r: ReturnType<typeof readGithub>, queue: boolean, merging = queue) {
  if (act === 'parallel')
    return {
      status: 'True' as const,
      reason: 'Parallel' as const,
      message: merging
        ? `the landing's turn, with no slot: \`${r.onto}\` has a merge queue, which tests #${r.pr?.number} on \`${r.onto}\` and the pull requests ahead of it, and its branch changes no path the factory derives`
        : `the landing's turn, with no slot: the factory lands side by side (\`landingParallel\`), #${r.pr?.number} is merged once it is mergeable and green, and its branch changes no path the factory derives`,
    };
  if (act === 'wait')
    return {
      status: 'Unknown' as const,
      reason: r.held ? ('Behind' as const) : ('NoPullRequest' as const),
      message: r.held
        ? `waiting behind ${r.holder}, which is landing: ${queue ? 'one run that changes a derived file lands at a time' : 'one run lands at a time'}`
        : `no open pull request has a branch of \`wf/${r.id}/\` as its head: the implement step opens it`,
    };
  const merged = r.found.pull === 'merged';
  return {
    status: 'True' as const,
    reason: merged ? ('Merged' as const) : ('Slot' as const),
    message: merged
      ? `#${r.pr?.number} is merged already`
      : `the landing's turn: ${short(r.pr?.headRefOid ?? '')} holds \`${r.onto}\`, and ci judges it`,
  };
}

/** The turn: what the program does for `turn`, and the condition it writes for it, about the run's pull request. */
function turnOf(served: ServedRun, waiting: ServedCheck, given: Given, holder: string | undefined, due: boolean) {
  const r = readGithub(served, given, holder);
  const said = turnMade(r, waiting, given, due);
  return said && ({ ...said, ...aboutOf(r.found) } satisfies TurnWritten);
}

/** What the program does for `turn` once the pull request is read, and what it says of it. */
function turnMade(r: ReturnType<typeof readGithub>, waiting: ServedCheck, given: Given, due: boolean) {
  const { queue, merging, derives, lacks } = turnFacts(r, given);
  const act = turnWrite({
    due,
    decided: decidedIn(waiting),
    held: r.held,
    pull: r.found.pull,
    ours: r.ours,
    lacksBase: lacks,
    queue,
    derives,
    ahead: r.ahead,
    pushing: r.ahead && pushedPast(r.pr!, r.named),
  });
  if (act === 'nothing') return undefined;
  if (act === 'push') return pushedTip(r);
  if (act === 'wait' && r.ahead)
    return {
      status: 'Unknown' as const,
      reason: 'AwaitingPush' as const,
      message: `GitHub still shows #${r.pr?.number} at ${short(r.pr?.headRefOid ?? '')}, and \`${r.pr?.headRefName}\` is pushed past it: waiting for GitHub to show the push`,
    };
  if (act === 'pass' || act === 'parallel' || act === 'wait') return turnSaid(act, r, queue, merging);
  if (act === 'refuse') {
    const { why, mend } = (r.found.pull === 'other' ? r.found : r.ownNot) ?? {
      why: "the pull request is not the run's own",
      mend: MENDS.noPull(),
    };
    return personal(`${why}. Nothing is merged.`, r.found.pull === 'other' ? r.found.reason : 'NotOwn', mended(r, mend));
  }
  const pr = r.pr!;
  return broughtUp(
    r,
    pr,
    given,
    'True',
    (head) =>
      `the landing's turn: \`${pr.headRefName}\` lacked \`${r.onto}\`, which is merged into it${given.refresh ? ` and refreshed (\`${given.refresh}\`)` : ''}; ${short(head)} is pushed, and ci judges it`,
  );
}

/**
 * The tip of the run's result branch pushed to its pull request's branch, never forced, a commit made since the head GitHub shows:
 * Unknown with the tip pushed, for GitHub to show and `ci` to judge, or False where git rejects the push.
 * @param r What the pass read of the run's pull request.
 */
function pushedTip(r: ReturnType<typeof readGithub>) {
  const pr = r.pr!;
  const mine = r.named.find((it) => it.branch === pr.headRefName)!;
  const push = pushTo(process.cwd(), mine.tip, mine.branch);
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

/**
 * The base merged into the run's head that lacks it, the factory's install and refresh run where it names them, and pushed (`refresh.ts`):
 * `status` with the words `said` gives of the head pushed, or False with the refusal's words, nothing pushed. Where a command could not
 * be run, an unread: nothing is written, and the next pass asks again.
 * @param r What the pass read of the run's pull request.
 * @param pr The run's own open pull request.
 * @param given What the program was started with.
 * @param status What is written once the head is pushed: True for the turn, Unknown for `landed`, which waits for ci on it.
 * @param said The words written with `status`, of the head pushed.
 */
function broughtUp<S extends 'True' | 'Unknown'>(
  r: ReturnType<typeof readGithub>,
  pr: Pr,
  given: Given,
  status: S,
  said: (head: string) => string,
) {
  try {
    const head = refresh({
      run: r.id,
      pr: pr.number,
      branch: pr.headRefName,
      tip: pr.headRefOid,
      onto: r.onto,
      command: given.refresh,
      derives: given.derives,
      install: given.install,
      installMemory: given.installMemory,
      held: given.held,
    });
    return { status, message: said(head), reason: 'Refreshed' as const };
  } catch (err) {
    if (!(err instanceof Refusal) || err instanceof Unread) throw err;
    if (err instanceof Unmerged) return sentBackOnGithub(r, err.files, { message: err.message, reason: 'RefreshRefused' });
    const fixes = mended(r, err.mend ?? MENDS.git(process.cwd()));
    return personal(err.message, 'RefreshRefused', err instanceof FailedOnConflict ? [sendBack(r, true)[0], ...fixes] : fixes);
  }
}

/**
 * A conflict with the base on GitHub sent back to the implementer: the repository's checkout is brought up to `origin/<base>` first, since
 * the merge's trial reads the local base branch, and a stale one would read it clean.
 * @param r What the pass read of the run's pull request.
 * @param conflicts The files that conflict, where the pass read them.
 * @param refused The words and code of the refusal a person would be given where the run is not sent back.
 */
function sentBackOnGithub<R extends string>(
  r: ReturnType<typeof readGithub>,
  conflicts: readonly string[],
  refused: { message: string; reason: R },
) {
  forwarded(r.repo, r.onto);
  return sentBack(r.id, r.step, { cause: 'conflict', conflicts }, refused);
}

/** Says `what` of the run `id` on the program's own log, for what a condition's sentence leaves out. */
const logged = (id: string, what: string) => process.stdout.write(`nemia land: ${id}: ${what}\n`);

/**
 * The True of a merged pull request, in the few words a person reads as the run's result; the checkout is fast-forwarded, and that and
 * the commit go to the program's own log.
 * @param served The served run.
 * @param pr The merged pull request.
 * @param onto The base branch.
 * @param how The commit it merged at or as, in words.
 */
function mergedAs(served: ServedRun, pr: Pr, onto: string, how: string) {
  logged(served.metadata.name, `#${pr.number} is merged ${how}; ${forwarded(served.spec.repo, onto)}`);
  return { status: 'True' as const, reason: 'Merged' as const, message: `Merged as #${pr.number} into ${onto}: ${pr.url}` };
}

/** The pull request merged with its title and description as the message, and the checkout fast-forwarded: the condition's word. */
function mergedOn(served: ServedRun, at: At, pr: Pr, onto: string) {
  const said = parsed<{ title: string; body: string }>(`#${pr.number}`, gh('pr', 'view', String(pr.number), '--json', 'title,body'));
  const merged = run('gh', [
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
  if (merged.status !== 0)
    return personal(
      `GitHub declined to merge #${pr.number} at ${short(pr.headRefOid)}: ${merged.err}\nNothing landed.`,
      'MergeDeclined',
      mended(at, MENDS.declined(pr)),
    );
  return mergedAs(served, pr, onto, `with a merge commit, its head at ${short(pr.headRefOid)}`);
}

/**
 * Why `landed` is refused, the code that goes with it, who unblocks it and what mends it: a person, but for a ci only cancelled, which a
 * recheck reads again once CI ran it again. A conflict is sent back to the work instead, which gives its own fixes.
 */
function whyNot(r: ReturnType<typeof readGithub>, ci: { words: string }, left: ReturnType<typeof leftOut>, q: Queued, enqueued: boolean) {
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
function whyWait({ r, pushing, ci, mergeable, q, enqueued, accepted, current, behind }: ReturnType<typeof readLanded>) {
  const pr = r.pr!;
  if (pushing)
    return {
      reason: 'AwaitingPush' as const,
      message: `GitHub still shows #${pr.number} at ${short(pr.headRefOid)}, and \`${pr.headRefName}\` is pushed past it: waiting for GitHub to show the push`,
    };
  if (q.entry !== null || (enqueued && !q.removed)) return { reason: placeOf(q.entry), message: standsIn(pr, r.onto, q.entry) };
  const { owed, ...files } = awaitingFiles(
    r.id,
    r.gates,
    r.named.filter((it) => it.branch === pr.headRefName),
  );
  if (!accepted && owed) return files;
  if (behind)
    return {
      reason: 'Behind' as const,
      message: `waiting behind ${r.holder}, which is landing: #${pr.number} changes a derived file, gave the slot up while it waited for files, and takes it again before it is queued`,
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
function queueOfOpen(r: ReturnType<typeof readGithub>) {
  const open = r.pr !== undefined && (r.found.pull === 'open' || r.found.pull === 'conflicting');
  return open ? queueOf(r.pr!.number) : ({ id: '', queue: 'none', entry: null, removed: null } satisfies Queued);
}

/**
 * What the program reads of the run's pull request for `landed`: what `landWrite` asks, and the words that say why it waits or refused.
 * Whether the head holds the base is read after a fetch, and ci at the head only where it does: a head the base moved past is brought up
 * before ci is asked of it, unless the base has a merge queue, which tests the head on the base itself. What that merge could blend, and
 * whether another run holds the slot a derived path needs, are read until the pull request is queued.
 * @param served The served run.
 * @param given What the program was started with.
 * @param waiting The `landed` check as served, whose reason says whether the program queued the pull request on this try.
 * @param holder Another run that holds the landing's slot, where one does.
 */
function readLanded(served: ServedRun, given: Given, waiting: ServedCheck, holder: string | undefined) {
  const r = readGithub(served, given, holder);
  const pr = r.pr;
  const merged = r.found.pull === 'merged';
  const head = ('oid' in r.found ? r.found.oid : pr?.headRefOid) ?? '';
  const left = head ? leftOut(r.named, head) : [];
  const mergeable = (pr?.mergeable ?? '').toUpperCase();
  const pushing = pr !== undefined && !merged && !r.ours && pushedPast(pr, r.named);
  const judge = pr !== undefined && !merged && r.ours && left.length === 0;
  const q = queueOfOpen(r);
  const enqueued = queuedIn(waiting);
  const { current, behind } = judge && !enqueued ? beforeLanding(r, given, q) : AS_IS;
  const ci = judge && current ? ciAt(pr, given.check) : { ci: 'pending' as const, words: 'there is no head to judge' };
  return { r, head, left, mergeable, pushing, ci, current, behind, q, enqueued, accepted: acceptedAt(r.gates, head) };
}

/**
 * The pull request added to the base's merge queue at its head (`enqueuePullRequest` with `expectedHeadOid`, which GitHub refuses where
 * the head moved): Unknown with its place, or False where GitHub declines. The mutation, not `gh pr merge`, which enables auto-merge
 * with exit 0 where checks have not passed and so says nothing of whether the pull request is queued.
 * @param pr The run's own open pull request.
 * @param q What was read of the queue, with the pull request's GraphQL id.
 * @param onto The base branch.
 * @param at The land step.
 */
function queuedOn(pr: Pr, q: Queued, onto: string, at: At) {
  const ran = run('gh', [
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
      mended(at, MENDS.declined(pr)),
    );
  const taken = parsed<{ data?: { enqueuePullRequest?: { mergeQueueEntry?: Queued['entry'] } } }>(
    `the queue entry of #${pr.number}`,
    ran.out,
  ).data?.enqueuePullRequest?.mergeQueueEntry;
  logged(at.id, `#${pr.number} is added to the merge queue of ${onto} at ${short(pr.headRefOid)}`);
  return { status: 'Unknown' as const, reason: placeOf(taken ?? null), message: standsIn(pr, onto, taken ?? null) };
}

/** What the program does for `landed` on GitHub, and the condition it writes, about the run's pull request. */
function landedOn(served: ServedRun, waiting: ServedCheck, given: Given, holder: string | undefined, due: boolean) {
  const read = readLanded(served, given, waiting, holder);
  const said = landedMade(served, waiting, given, due, read);
  return said && ({ ...said, ...aboutOf(read.r.found) } satisfies Written<'github', 'landed'>);
}

/** What the program does for `landed` on GitHub once the pull request is read, and what it says of it. */
function landedMade(served: ServedRun, waiting: ServedCheck, given: Given, due: boolean, read: ReturnType<typeof readLanded>) {
  const { r, head, left, mergeable, pushing, ci, current, behind, q, enqueued, accepted } = read;
  const act = landWrite({
    due,
    decided: decidedIn(waiting),
    pull: r.found.pull,
    ours: r.ours,
    pushing,
    mergeable: mergeable === MERGEABLE ? 'yes' : mergeable === 'CONFLICTING' ? 'no' : 'unknown',
    ci: ci.ci,
    current,
    leftOut: left.length > 0,
    queue: q.queue,
    behind,
    entry: q.entry !== null,
    enqueued,
    removed: q.removed !== null,
    accepted,
  });
  if (act === 'nothing') return undefined;
  if (act === 'pass') return mergedAs(served, r.pr!, r.onto, `as ${short(head)}, a merge commit holding every result branch`);
  if (act === 'wait') return { status: 'Unknown' as const, ...whyWait(read) };
  if (act === 'refresh') {
    const pr = r.pr!;
    return broughtUp(
      r,
      pr,
      given,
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
  if (act === 'merge') return mergedOn(served, r, r.pr!, r.onto);
  if (act === 'enqueue') return queuedOn(r.pr!, q, r.onto, r);
  const not = whyNot(r, ci, left, q, enqueued);
  const refused = { message: `${not.why}. Nothing is merged.`, reason: not.reason };
  if (not.reason === 'Conflicting') return sentBackOnGithub(r, [], refused);
  return {
    status: 'False' as const,
    message: refused.message,
    unblock: not.unblock,
    reason: refused.reason,
    remedies: mended(r, not.mend),
  };
}

/** The repository's checkout read as the local landing needs it: ready, holding a merge of this run's, or a person's. */
function checkoutOf(repo: string, onto: string, named: readonly Branch[]) {
  const here = (...args: string[]) => run('git', args, repo);
  const heads = here('rev-parse', '-q', '--verify', 'MERGE_HEAD').status === 0 ? readHeads(repo) : [];
  if (heads.length) {
    const ours = heads.every((head) => named.some((it) => it.tip === head));
    return { checkout: (ours ? 'ours' : 'busy') as Checkout, why: ours ? '' : 'a merge of something else is in progress in it' };
  }
  const on = here('symbolic-ref', '--short', 'HEAD').out.trim();
  if (on !== onto) return { checkout: 'busy' as Checkout, why: `it is on \`${on || 'no branch'}\`, not on the base branch \`${onto}\`` };
  const dirty = here('status', '--porcelain', '--untracked-files=no', ENTERS_NONE).out.trim();
  if (dirty) return { checkout: 'busy' as Checkout, why: `it has uncommitted changes:\n${dirty}` };
  return { checkout: 'ready' as Checkout, why: '' };
}

/** The commits a merge in progress in `repo` merges: the lines of its `MERGE_HEAD`. */
function readHeads(repo: string) {
  const file = run('git', ['rev-parse', '--git-path', 'MERGE_HEAD'], repo).out.trim();
  const path = file.startsWith('/') ? file : `${repo}/${file}`;
  return fs.existsSync(path) ? fs.readFileSync(path, 'utf8').split('\n').filter(Boolean) : [];
}

/** The merge in progress in `repo` taken back, and what the check wrote of the tree. */
const taken = (repo: string) => {
  run('git', ['merge', '--abort'], repo);
  run('git', ['reset', '-q', '--hard'], repo);
};

/**
 * The local check run on the tree staged in `repo` for the run `id`, behind the wall, since the tree is the branch's: its exit and the
 * end of what it printed. Where it could not be run the merge is taken back, and the unread is the pass's.
 */
function judged(id: string, repo: string, command: string, given: Given) {
  try {
    const ran = walled(id, repo, command, seconds('WF_LAND_CHECK_SECONDS', CHECK_SECONDS), {
      memory: given.localCheckMemory,
      setting: 'landingCheckMemoryRequest',
      held: (words) => given.held?.(`the local check (\`${command}\`) ${words}`),
    });
    const said = `${ran.out}${ran.err}`.trim().split('\n').slice(-30).join('\n');
    return { ok: ran.status === 0, status: ran.status, said };
  } catch (err) {
    taken(repo);
    throw err;
  }
}

/** Every result branch staged in one merge in `repo`, judged by the local check and committed; or taken back and False. */
function mergedHere(served: ServedRun, repo: string, onto: string, named: readonly Branch[], given: Given) {
  const id = served.metadata.name;
  const at = { id, step: landStepOf(served) };
  const subject = served.spec.brief.split('\n')[0].trim() || `Land ${id}`;
  const body = subjectsOf(named, onto);
  const staged = run('git', ['merge', '-q', '--no-ff', '--no-commit', ...named.map((it) => it.tip)], repo);
  if (run('git', ['rev-parse', '-q', '--verify', 'MERGE_HEAD'], repo).status !== 0)
    return personal(
      `Not merged into ${onto}: \`git merge\` of ${named.map((it) => it.branch).join(', ')} did not start in ${repo}: ${staged.err}`,
      'Unstarted',
      mended(at, MENDS.git(repo)),
    );
  const conflicts = run('git', ['diff', '--name-only', '--diff-filter=U', ENTERS_NONE], repo).out.trim();
  if (conflicts || staged.status !== 0) {
    taken(repo);
    if (conflicts)
      return sentBack(
        id,
        at.step,
        { cause: 'conflict', conflicts: conflicts.split('\n') },
        {
          message: `Not merged into ${onto}: the work conflicts with it in ${conflicts.split('\n').join(', ')}. The merge is taken back.`,
          reason: 'Conflicting',
        },
      );
    return personal(
      `Not merged into ${onto}: \`git merge\` failed in ${repo}: ${staged.err}\nThe merge is taken back.`,
      'Conflicting',
      mended(at, MENDS.git(repo)),
    );
  }
  if (given.localCheck) {
    const checked = judged(id, repo, given.localCheck, given);
    if (!checked.ok) {
      taken(repo);
      return personal(
        `Not merged into ${onto}: the local check (\`${given.localCheck}\`) ${checked.status === null ? 'did not finish' : `exited ${checked.status}`} on the merged tree. The merge is taken back. It said:\n${checked.said}`,
        'Failed',
        sendBack(at, true),
      );
    }
    run('git', ['checkout', '-q', '--', '.'], repo);
  }
  const made = run('git', ['commit', '-q', '--no-verify', '-m', subject, ...(body ? ['-m', body] : [])], repo);
  if (made.status !== 0) {
    taken(repo);
    return personal(
      `Not merged into ${onto}: \`git commit\` failed in ${repo}: ${made.err}\nThe merge is taken back.`,
      'Uncommitted',
      mended(at, MENDS.git(repo)),
    );
  }
  const landed = short(run('git', ['rev-parse', 'HEAD'], repo).out.trim());
  logged(id, `the result is merged into ${onto} in ${repo} as ${landed}`);
  return { status: 'True' as const, reason: 'Merged' as const, subject: landed, message: `Merged into ${onto}` };
}

/** The wait of a landing in the checkout on a gate that has yet to accept what it would merge. */
function awaitingHere(id: string, gates: readonly Gate[], named: readonly Branch[]) {
  const { owed: _, ...files } = awaitingFiles(id, gates, named);
  return { status: 'Unknown' as const, ...files };
}

/**
 * The work sent back to merge its base, nothing staged, for accepted files the base changed too: git would merge each into a content the
 * gate never read.
 * @param served The served run.
 * @param onto The base branch.
 * @param blended The files.
 */
function blendedBack(served: ServedRun, onto: string, blended: readonly string[]) {
  const id = served.metadata.name;
  const what = `\`${onto}\` changed ${blended.length === 1 ? 'an accepted file' : 'accepted files'} too: ${filesSaid(blended)}`;
  return sentBack(
    id,
    landStepOf(served),
    {
      cause: 'conflict',
      conflicts: blended,
      said: `${what}.\nMerge \`${onto}\`, keep both meanings in each file named, and change nothing else: a person accepts what the merge makes of it.`,
    },
    {
      message: `${what}. Merged as they stand, they would land with a content nobody accepted, so nothing is merged.`,
      reason: 'Conflicting',
    },
  );
}

/** What the program does for `landed` with no remote, and the condition it writes. */
function landedHere(served: ServedRun, waiting: ServedCheck, given: Given, due: boolean) {
  const id = served.metadata.name;
  const [repo, onto] = [served.spec.repo, served.spec.branch];
  if (!repo || !onto) throw new Unread(`${id} names no repository or base branch to land in`);
  at(repo);
  const named = tips(id);
  if (named.length === 0)
    throw new Unread(
      `${repo} has no branch under \`wf/${id}/\`: fetch the run's result branches into it, \`git fetch origin "+refs/heads/wf/${id}/*:refs/heads/wf/${id}/"\``,
    );
  const on = leftOut(named, onto).length === 0;
  const { checkout, why } = checkoutOf(repo, onto, named);
  const gates = gatesBefore(served, landStepOf(served));
  const accepted = acceptedHere(gates, named);
  const blended = on ? [] : [...new Set(named.flatMap((it) => blendedWith(gates, onto, it.tip)))];
  const act = localWrite({ due, decided: decidedIn(waiting), onBase: on, checkout, accepted, blended: blended.length > 0 });
  if (act === 'nothing') return undefined;
  if (act === 'abort') {
    run('git', ['merge', '--abort'], repo);
    run('git', ['reset', '-q', '--hard'], repo);
    logged(id, `took back a merge a stopped landing left staged in ${repo}`);
    return undefined;
  }
  if (act === 'pass') {
    const merge = mergeOf(named, onto);
    logged(id, `every commit of \`wf/${id}/\` is on ${onto} in ${repo}, by its patch${merge ? `, merged as ${short(merge)}` : ''}`);
    return {
      status: 'True' as const,
      reason: 'Merged' as const,
      ...(merge ? { subject: short(merge) } : {}),
      message: `Merged into ${onto}`,
    };
  }
  if (act === 'wait' && checkout === 'ready') return awaitingHere(id, gates, named);
  if (act === 'sendBack') return blendedBack(served, onto, blended);
  if (act === 'wait')
    return {
      status: 'Unknown' as const,
      reason: 'Busy' as const,
      message: `Waiting to merge into ${onto}: the checkout ${repo} is in use. Commit or stash what is there and run \`git switch ${onto}\`, and the landing goes on. What holds it: ${why}`,
    };
  return mergedHere(served, repo, onto, named, given);
}

/**
 * What the program does for the condition `name` of the step, which is due and not decided: the word it writes, where it writes one; and
 * where a command of the factory's was not run, that it was not and why, the condition Unknown and the next pass asking again.
 */
function actOn(served: ServedRun, step: ServedStep, name: 'turn' | 'landed', given: Given, holder: string | undefined) {
  try {
    return acted(served, step, name, given, holder);
  } catch (err) {
    if (err instanceof NotRun) return { status: 'Unknown' as const, reason: 'NotRun' as const, message: err.message };
    throw err;
  }
}

/** The act itself of `actOn`. */
function acted(served: ServedRun, step: ServedStep, name: 'turn' | 'landed', given: Given, holder: string | undefined) {
  const waiting = waitOn(step, name);
  if (!waiting) return undefined;
  if (name === 'turn') return turnOf(served, waiting, given, holder, true);
  if (given.github) return landedOn(served, waiting, given, holder, true);
  return landedHere(served, waiting, given, true) satisfies Written<'local', 'landed'> | undefined;
}

/** Whether the step has reached the condition `name`, which waits and is not yet decided for its try. */
const undecided = (step: ServedStep, name: string) => {
  const waiting = waitOn(step, name);
  return (
    waiting !== undefined &&
    !decidedIn(waiting) &&
    !sentBackIn(waiting) &&
    conditionDue(step.status === 'checking', true, aheadOf(checksOf(step), name))
  );
};

/**
 * One due condition of one step, read and written, with the slot's holders kept; a read that fails is said, and the pass goes on. Where a
 * command of the factory's has to wait for the machine's room on the way, that is written of the condition first.
 */
function settle(served: ServedRun, step: ServedStep, name: 'turn' | 'landed', given: Given, holders: Set<string>) {
  const id = served.metadata.name;
  let was = waitOn(step, name)?.condition;
  const at = { id, step: step.name, tried: step.current?.try ?? was?.try ?? 1 };
  const held = (message: string) => {
    const said = { status: 'Unknown', reason: 'AwaitingRoom', message } satisfies Written<'github', 'turn'>;
    write('land', at, name, was, said);
    was = { ...said, name, try: at.tried };
  };
  try {
    const written = actOn(
      served,
      step,
      name,
      { ...given, held },
      [...holders].find((it) => it !== id),
    );
    if (!written) return;
    write('land', at, name, was, written);
    if (name === 'turn' && written.status === 'True' && written.reason !== 'Parallel') holders.add(id);
    if (name === 'landed' && (written.status !== 'Unknown' || FREES_SLOT.includes(written.reason))) holders.delete(id);
    else if (name === 'landed' && takesSlot(step)) holders.add(id);
  } catch (err) {
    if (!(err instanceof Refusal)) throw err;
    process.stderr.write(`nemia land: ${id} ${step.name} ${name}: ${err.message}\n`);
  }
}

/** One run's land step: each due condition read and written. */
function passOver(served: ServedRun, given: Given, holders: Set<string>, kind: PassKind) {
  for (const step of served.status.steps)
    for (const name of given.github ? (['turn', 'landed'] as const) : (['landed'] as const)) {
      if (!undecided(step, name)) continue;
      const asked = {
        woken: kind === 'woken',
        written: waitOn(step, name)?.condition?.status === 'Unknown',
        freed: name === 'turn' && [...holders].every((it) => it === served.metadata.name),
      };
      if (readsNow(asked)) settle(served, step, name, given, holders);
    }
}

/** The runs of the factory that are not finished, as the api serves them, the oldest first. */
function unfinished() {
  const args = ['get', 'runs', ...runsScope(), ...UNFINISHED, '-o', 'json'];
  const ran = run('nemia', args);
  if (ran.status !== 0) throw new Unread(`\`nemia ${args.join(' ')}\` failed: ${ran.err}`);
  const items = parsed<{ items?: ServedRun[] }>("the factory's runs", ran.out).items ?? [];
  const when = (r: ServedRun) => r.status.startedAt ?? '￿';
  return items.sort((a, b) => when(a).localeCompare(when(b)) || a.metadata.name.localeCompare(b.metadata.name));
}

/** What the program was started with, read from its flags; refuses, saying which flag, where one is missing or wrong. */
function givenOf(argv: readonly string[]) {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      github: { type: 'string' },
      check: { type: 'string' },
      refresh: { type: 'string' },
      derives: { type: 'string' },
      install: { type: 'string' },
      'install-memory': { type: 'string' },
      'local-check': { type: 'string' },
      'local-check-memory': { type: 'string' },
      parallel: { type: 'string' },
      once: { type: 'boolean' },
    },
    strict: true,
  });
  if (values.github !== 'true' && values.github !== 'false')
    throw new Refusal("give `--github true` or `--github false` (the factory's `github`)");
  if (values.github === 'true' && !values.check)
    throw new Refusal("give the CI context branch protection requires, `--check <name>` (the factory's `ciCheck`)");
  if (values.parallel !== undefined && values.parallel !== 'true' && values.parallel !== 'false')
    throw new Refusal("give `--parallel true` or `--parallel false` (the factory's `landingParallel`), or leave it out for false");
  return {
    given: {
      github: values.github === 'true',
      check: values.check ?? '',
      refresh: (values.refresh ?? '').trim(),
      derives: (values.derives ?? '').trim(),
      install: (values.install ?? '').trim(),
      localCheck: (values['local-check'] ?? '').trim(),
      installMemory: (values['install-memory'] ?? '').trim(),
      localCheckMemory: (values['local-check-memory'] ?? '').trim(),
      parallel: values.parallel === 'true',
    } satisfies Given,
    once: values.once === true,
  };
}

/** One pass over every unfinished run, the oldest first; the pass's folder is the program's own, which no run's worktree outlives. */
function passes(given: Given, kind: PassKind) {
  process.chdir(HOME);
  const runs = unfinished();
  const holders = new Set(runs.filter(holds).map((r) => r.metadata.name));
  for (const served of runs) {
    process.chdir(HOME);
    passOver(served, given, holders, kind);
  }
}

/** The whole run: the passes, until stopped, or one where `--once` says so. */
async function main() {
  let started: ReturnType<typeof givenOf>;
  try {
    started = givenOf(process.argv.slice(2));
  } catch (err) {
    if (!(err instanceof Refusal)) throw err;
    process.stderr.write(`nemia land: ${err.message}\n`);
    return 1;
  }
  const pass = (kind: PassKind) => {
    try {
      passes(started.given, kind);
    } catch (err) {
      if (!(err instanceof Refusal)) throw err;
      process.stderr.write(`nemia land: ${err.message}\n`);
    }
  };
  if (started.once) {
    pass('full');
    return 0;
  }
  await followRuns('nemia land', seconds('WF_LAND_SECONDS', BACKSTOP_SECONDS), pass);
  return 0;
}

process.exitCode = await main();
