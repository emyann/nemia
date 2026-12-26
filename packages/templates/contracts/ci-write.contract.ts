/**
 * What sdlc's CI watcher writes for one condition of one step's try (`packages/templates/sdlc/carried/ci-watch.ts`, the program
 * `programs/ci-watch/program.yaml` the daemon keeps running per factory): `conditionDue`, whether the step has reached the condition;
 * `pushedWrite`, the condition `pushed`, the run's branch on the remote and its pull request; `headWrite`, the condition `ci`, CI at the
 * head of that pull request; and `mergeWrite`, the condition `base-ci`, CI at the merge commit the run landed as on the base branch. Pure:
 * the watcher reads the api and GitHub, hands each what it read, and acts on its word.
 *
 * Level-triggered: each pass reads the world again and carries nothing between passes. Once a re-run is read from GitHub's `run_attempt`
 * (`Red`), a dispatch from the runs GitHub holds at the head (`stuck`), and a condition already decided for the try from what the api
 * serves of it (`decided`), so a watcher started again does what the one before it would have done, and never a second re-run.
 *
 * Beside them, `writeDue`: whether what a program of the landing says of a condition is written at all, over what is served of it.
 *
 * The words of what is written — the head or the merge commit judged, the jobs, the Actions address — and the fixes a False is written
 * with are the program's, never these laws': only which act is due.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * One check of the step's current try as the api serves it, in the step's order: its name, whether it passed on this try, and the
 * condition it waits on where it waits on one.
 */

/**
 * Where the run's pull request stands on GitHub: `none` open nor merged, `open` and mergeable or not yet computed, `conflicting` with its
 * base (GitHub runs no `pull_request` workflow on it), or `merged`.
 */
export type Pull = 'none' | 'open' | 'conflicting' | 'merged';

/**
 * The CI context the factory names (`ciCheck`) at the commit judged, its latest run of each check read: `passed`, `failed` (failed or
 * timed out), `pending`, `absent` (not reported), `superseded` (no verdict of its own: every run of it cancelled, as when a newer push
 * replaced it), or `undeclared` (neither that commit's tree nor its base's declares a CI workflow, so nothing will report one).
 */
export type Ci = 'passed' | 'failed' | 'pending' | 'absent' | 'superseded' | 'undeclared';

/**
 * A red context as GitHub and its logs say it, read only where `Ci` is `failed`: `change`, a red job's log names a line that failed it
 * (`rerunDue`, `contracts/second-run.contract.ts`), which a second run would fail again; `rerun`, none is the change's and the red run
 * is on its first attempt (`run_attempt` 1); `again`, it was re-run once already (`run_attempt` above 1) and is red still.
 */
export type Red = 'change' | 'rerun' | 'again';

/**
 * What the watcher does for the condition: `nothing` (no write, no call that acts); `pass`, write `True`; `refuse`, write `False`;
 * `wait`, write `Unknown` with why, where it differs from what is written; `rerun`, re-run the red run's failed jobs, then write
 * `Unknown`; `dispatch`, dispatch the workflow of the run GitHub queued at the head and never started, then write `Unknown`; `refresh`,
 * merge the base into the run's branch and derive the factory's own files again (`refresh.ts`, as the landing does), push the result
 * and write `Unknown` while CI judges it, or write `False` where the refresh refuses, as where the conflict lies outside those files.
 */
export type Act = 'nothing' | 'pass' | 'refuse' | 'wait' | 'rerun' | 'dispatch' | 'refresh';

/** What the watcher read for the condition `ci` of a step's try. */
export type HeadRead = {
  /** The step has reached the condition (`conditionDue`). */
  readonly due: boolean;
  /** `True` or `False` is written for the try the step is on. */
  readonly decided: boolean;
  readonly pull: Pull;
  /**
   * The factory names a refresh (`landingRefresh`, handed to the watcher as `--refresh`): a command of its own that derives files from
   * the tree (`landingDerives`), which a merge of the base brings up to date with no session; and the step works in a workspace of its
   * own, where the merge is made. A land step, a wait node with none, is the landing program's to refresh, at its `turn`.
   */
  readonly refreshes: boolean;
  /**
   * The open pull request's head is the tip of the run's result branch in the run's repository: the commit the step's checks judged.
   * Read only where `pull` is `open` or `conflicting`.
   */
  readonly ours: boolean;
  /** The context at that head; read only where the head is ours and the pull request open. */
  readonly ci: Ci;
  /** Whose the red is; read only where `ci` is `failed`. */
  readonly red: Red;
  /**
   * The context is absent, a run GitHub queued at the head has waited past the stuck bound and never started, and no run at that head
   * was dispatched already.
   */
  readonly stuck: boolean;
};

/** What the watcher read for the condition `base-ci` of a step's try. */
export type MergeRead = {
  readonly due: boolean;
  readonly decided: boolean;
  /** The factory waits on CI at the merge commit (`landingWaitsOnCi`, handed to the program as a flag). */
  readonly waits: boolean;
  /** The run has exactly one pull request merged, with a merge commit of two parents. */
  readonly merged: boolean;
  /** The merge commit's tree is its pull request's head's: CI judged that tree at the head, before the merge, under `ci`. */
  readonly sameTree: boolean;
  /** The context at the merge commit. */
  readonly ci: Ci;
  /** Whose the red at the merge is; read only where `ci` is `failed`. */
  readonly red: Red;
  /** The context at the base's tip where that tip holds the merge commit and is not it (GitHub's compare); `none` where it is not read. */
  readonly tip: 'passed' | 'failed' | 'none';
};

/** The watcher may act: the step has reached the condition, and nothing decided is written for its try. */
const live = (r: { due: boolean; decided: boolean }) => r.due && !r.decided;

/** The run's open pull request, at the step's head, mergeable or not yet computed. */
const openOurs = (r: HeadRead) => r.pull === 'open' && r.ours;

const conditionDueSpec = spec<(checking: boolean, waits: boolean, ahead: readonly boolean[]) => boolean>({
  ensures: {
    dueExactlyWhereItIsWaitedOnAndTheChecksAheadPassed: {
      description:
        "A condition is due exactly where the step is checking its try (its session does not run), a check of it waits on the condition, and every check listed before the first such check passed on this try: `pushed`, which is True once the pull request's head is the step's commit, comes before `ci`",
      condition: ({ input: [checking, waits, ahead], output }) => output === (checking && waits && ahead.every((passed) => passed)),
    },
  },
});
export type ConditionDue = Implementation<typeof conditionDueSpec>;

/**
 * The open pull requests whose head is the run's branch: `none`; `open`, one, ready and based on the remote's default branch; `draft`, one
 * marked a draft; `otherBase`, one based on another branch; or `several`, more than one. A closed or merged one is none of them.
 */
export type Opened = 'none' | 'open' | 'draft' | 'otherBase' | 'several';

/**
 * Where the push of the step's commit to the run's own branch stands in this pass: `due`, not made yet; `made`, the remote's branch is at
 * the commit; `rejected`, the remote refused the ref; `failed`, no answer of the remote's about the ref (the network, a sign-in git could
 * not use), which says nothing of the work.
 */
export type Push = 'due' | 'made' | 'rejected' | 'failed';

/**
 * Where GitHub's answer to the last write of the pull request stands in this pass (its opening, or its title, description and labels):
 * `none`, nothing was refused; `refused`, GitHub refused what the closeout gives (HTTP 422: a title too long, no commit between the
 * base and the branch); `failed`, any other failure, which says nothing of the work, a pull request GitHub says exists already among them.
 */
export type Asked = 'none' | 'refused' | 'failed';

/** What the watcher read for the condition `pushed` of a step's try; read again after each act of the same pass. */
export type PushedRead = {
  /** The step has reached the condition (`conditionDue`). */
  readonly due: boolean;
  /** `True` or `False` is written for the try the step is on. */
  readonly decided: boolean;
  /** `gh` is on the PATH and signed in, and the step's repository has a remote `origin`. */
  readonly reachable: boolean;
  /**
   * The label rules can be followed: each is well formed, each label one gives is the repository's, and one of them at least matches the
   * run's labels; or the factory names no rule. False where the repository could not be reached is not read: `reachable` says it.
   */
  readonly labelled: boolean;
  /** The step's workspace is on the run's own result branch, which is not the remote's default branch. */
  readonly own: boolean;
  /** The step's closeout gives a title and a description, neither blank. */
  readonly told: boolean;
  readonly opened: Opened;
  readonly push: Push;
  readonly asked: Asked;
  /** The open pull request has the closeout's title and description and the labels the rules give, and no other a rule could give. */
  readonly matches: boolean;
  /** The open pull request's head is the step's commit, read again for a bounded few seconds after the push. */
  readonly shown: boolean;
};

/**
 * What the watcher does for the condition `pushed`: `nothing`; `push`, push the step's commit to the run's own branch, never forced;
 * `open`, open the pull request; `update`, set its title, description and labels; `wait`, write `Unknown` with why; `pass`, write `True`
 * with the pull request's address; `retry`, write `False` the step's own session answers; `person`, write `False` a person answers.
 * After `push`, `open` and `update` the pass reads again and asks again; every other act ends it.
 */
export type PushedAct = 'nothing' | 'push' | 'open' | 'update' | 'wait' | 'pass' | 'retry' | 'person';

/** Only a person can answer: no sign-in or no remote, label rules that cannot be followed, or a pull request that is not one to judge. */
const personsOwn = (r: PushedRead) =>
  !r.reachable || !r.labelled || r.opened === 'draft' || r.opened === 'otherBase' || r.opened === 'several';

/** The step's session can answer: it is off the run's branch, gave no title or description, or the remote or GitHub refused its work. */
const sessionsOwn = (r: PushedRead) => !r.own || !r.told || r.push === 'rejected' || r.asked === 'refused';

/** The watcher may act on the world: the condition is live, and nobody has anything to answer. */
const clear = (r: PushedRead) => live(r) && !personsOwn(r) && !sessionsOwn(r);

/** The step's commit is on the remote's branch, and the last write of the pull request did not fail. */
const landed = (r: PushedRead) => clear(r) && r.push === 'made' && r.asked === 'none';

const pushedWriteSpec = spec<(read: PushedRead) => PushedAct>({
  ensures: {
    nothingBeforeItIsDueOrOnceDecided: {
      description:
        'Nothing is written, pushed or opened before the step reaches the condition, or once True or False is written for its try',
      condition: ({ input: [r], output }) => (output === 'nothing') === !live(r),
    },
    aPersonAnswersWhatNoTryMends: {
      description:
        'False for a person is written exactly where gh is not signed in, there is no origin, the label rules cannot be followed, or the pull request is a draft, on another base or one of several, whatever the session could answer besides',
      condition: ({ input: [r], output }) => (output === 'person') === (live(r) && personsOwn(r)),
    },
    theSessionAnswersItsOwn: {
      description:
        'False for a retry is written exactly where nothing waits on a person and the workspace is off the run branch, the closeout gives no title or description, the push was rejected, or GitHub refused the pull request as told',
      condition: ({ input: [r], output }) => (output === 'retry') === (live(r) && !personsOwn(r) && sessionsOwn(r)),
    },
    pushesOnceNothingRefusesIt: {
      description: 'The branch is pushed exactly where nothing is anyone’s to answer and the push of this pass is not made yet',
      condition: ({ input: [r], output }) => (output === 'push') === (clear(r) && r.push === 'due'),
    },
    opensOnlyWhereNoneIsOpen: {
      description: 'A pull request is opened exactly where the commit is on the remote and none is open for the branch: never a second one',
      condition: ({ input: [r], output }) => (output === 'open') === (landed(r) && r.opened === 'none'),
    },
    updatesOnlyWhatDiffers: {
      description:
        'The open pull request is written to exactly where the commit is on the remote and its title, description or labels are not what they should be: what is right already is left alone',
      condition: ({ input: [r], output }) => (output === 'update') === (landed(r) && r.opened === 'open' && !r.matches),
    },
    passesAPullRequestAtTheCommit: {
      description:
        "True is written exactly where the commit is on the remote and the one open pull request is as told, labelled, and at the step's commit",
      condition: ({ input: [r], output }) => (output === 'pass') === (landed(r) && r.opened === 'open' && r.matches && r.shown),
    },
  },
});
export type PushedWrite = Implementation<typeof pushedWriteSpec>;

const headWriteSpec = spec<(read: HeadRead) => Act>({
  ensures: {
    nothingBeforeItIsDueOrOnceDecidedOrOnAnotherHead: {
      description:
        "Nothing is written or done before the step reaches the condition, once True or False is written for its try, or where the open pull request's head is not the step's",
      condition: ({ input: [r], output }) =>
        (output === 'nothing') === (!live(r) || ((r.pull === 'open' || r.pull === 'conflicting') && !r.ours)),
    },
    passesAMergedPullOrAGreenHeadOrOneNoCiJudges: {
      description:
        "True is written exactly where the run's pull request is merged, or open at the step's head with the context passed there or no CI workflow declared",
      condition: ({ input: [r], output }) =>
        (output === 'pass') === (live(r) && (r.pull === 'merged' || (openOurs(r) && (r.ci === 'passed' || r.ci === 'undeclared')))),
    },
    refusesAConflictOrARedNoSecondRunWouldChange: {
      description:
        "False is written exactly where the step's pull request conflicts with its base and the factory names no refresh, or its head is red and the red is the change's or already re-run once",
      condition: ({ input: [r], output }) =>
        (output === 'refuse') ===
        (live(r) &&
          r.ours &&
          ((r.pull === 'conflicting' && !r.refreshes) || (r.pull === 'open' && r.ci === 'failed' && r.red !== 'rerun'))),
    },
    refreshesAConflictWhereTheFactoryDerivesFiles: {
      description:
        "The base is merged into the run's branch and the factory's files derived again exactly where the step's pull request conflicts with its base and the factory names a refresh: a conflict only in files the factory derives costs no try",
      condition: ({ input: [r], output }) => (output === 'refresh') === (live(r) && r.ours && r.pull === 'conflicting' && r.refreshes),
    },
    rerunsARedOnceOnItsFirstAttempt: {
      description:
        "The failed jobs are re-run exactly where the head is red, none of its red jobs is the change's, and its run is on its first attempt",
      condition: ({ input: [r], output }) => (output === 'rerun') === (live(r) && openOurs(r) && r.ci === 'failed' && r.red === 'rerun'),
    },
    dispatchesARunGitHubNeverStarted: {
      description:
        'A queued run is dispatched exactly where the context is absent at the head and GitHub queued a run there it never started',
      condition: ({ input: [r], output }) => (output === 'dispatch') === (live(r) && openOurs(r) && r.ci === 'absent' && r.stuck),
    },
  },
});
export type HeadWrite = Implementation<typeof headWriteSpec>;

/** What the watcher read of a land step's condition `ci` that is already written, to know whether its verdict still speaks of the head. */
export type RejudgeRead = {
  /** The step is a land step on its checks: still checking, or refused by one, and neither passed nor moved behind. */
  readonly stands: boolean;
  /** What `ci` is written for the try the step is on; `none` where nothing is. */
  readonly status: 'True' | 'False' | 'Unknown' | 'none';
  /**
   * The head the verdict names against the tip of the run's result branch: `same`, `other`, or `unsaid` where its words name none, as one a
   * person wrote by hand.
   */
  readonly judged: 'same' | 'other' | 'unsaid';
  readonly pull: Pull;
  /**
   * The tip of the run's result branch against the open pull request's head: `head`, it is that head; `ahead`, it descends from it and is
   * not pushed; `apart`, neither. Read only where `pull` is `open` or `conflicting`.
   */
  readonly tip: 'head' | 'ahead' | 'apart';
  /** `landed` is written Unknown for the try with the code that says ci is red at the head that would land (`landWrite`'s `rejudge`). */
  readonly redAtLanding: boolean;
};

/**
 * What the watcher does with a verdict already written: `nothing`; `push`, push the tip of the run's result branch, never forced, and
 * write nothing, so the next pass reads the head GitHub then shows; `rejudge`, write `ci` back to `Unknown` with the code that says it is
 * judged again, on which the step moves to a new try and ci is read afresh.
 */
export type RejudgeAct = 'nothing' | 'push' | 'rejudge';

/** The run's pull request is open, mergeable or not. */
const isOpened = (r: RejudgeRead) => r.pull === 'open' || r.pull === 'conflicting';

/** A red that names a head the run's branch has moved from. */
const outrun = (r: RejudgeRead) => r.stands && r.status === 'False' && r.judged === 'other';

const rejudgeWriteSpec = spec<(read: RejudgeRead) => RejudgeAct>({
  ensures: {
    aRedStandsWhileItsHeadDoes: {
      description:
        "A False is left alone while the run's branch is at the head it names, or where it names none: a red is never judged twice at one head, and a person's own word is never taken back",
      condition: ({ input: [r], output }) => !(r.status === 'False' && r.judged !== 'other') || output === 'nothing',
    },
    pushesTheWorkTheRedNeverSaw: {
      description:
        "The branch's tip is pushed exactly where a red names an older head and the tip descends from the head GitHub shows: ci cannot judge a commit it was not given",
      condition: ({ input: [r], output }) => (output === 'push') === (outrun(r) && isOpened(r) && r.tip === 'ahead'),
    },
    judgesAgainAnOutrunRedOrAHeadTheLandingFoundRed: {
      description:
        'ci is judged again exactly where a red names a head the branch has moved from and the pull request is merged or shows the tip, or where ci passed and the landing then found the head that would land red',
      condition: ({ input: [r], output }) =>
        (output === 'rejudge') ===
        ((outrun(r) && (r.pull === 'merged' || (isOpened(r) && r.tip === 'head'))) ||
          (r.stands && r.status === 'True' && r.redAtLanding && isOpened(r) && r.tip === 'head')),
    },
  },
});
export type RejudgeWrite = Implementation<typeof rejudgeWriteSpec>;

const mergeWriteSpec = spec<(read: MergeRead) => Act>({
  ensures: {
    nothingBeforeItIsDueOrOnceDecided: {
      description: 'Nothing is written or done before the step reaches the condition, or once True or False is written for its try',
      condition: ({ input: [r], output }) => (output === 'nothing') === !live(r),
    },
    passesWhatCiAlreadyJudgedOrIsNotAskedToJudge: {
      description:
        "True is written exactly where the factory does not wait on CI at the merge, or the run's merge holds a tree CI judged at its head, no CI is declared, the context passed at the merge, or the merge has a red or no verdict of its own and the base's tip that holds it passed",
      condition: ({ input: [r], output }) =>
        (output === 'pass') ===
        (live(r) &&
          (!r.waits ||
            (r.merged &&
              (r.sameTree ||
                r.ci === 'undeclared' ||
                r.ci === 'passed' ||
                ((r.ci === 'failed' || r.ci === 'superseded') && r.tip === 'passed'))))),
    },
    refusesAMergeThatTurnedTheBaseRed: {
      description:
        "False is written exactly where the merge is red, re-run once already, and the base's tip that holds it did not pass, or the merge has no verdict of its own and that tip is red",
      condition: ({ input: [r], output }) =>
        (output === 'refuse') ===
        (live(r) &&
          r.waits &&
          r.merged &&
          !r.sameTree &&
          ((r.ci === 'failed' && r.red !== 'rerun' && r.tip !== 'passed') || (r.ci === 'superseded' && r.tip === 'failed'))),
    },
    rerunsARedAtTheMergeOnce: {
      description:
        "The merge's failed jobs are re-run exactly where it is red on its run's first attempt and the base's tip that holds it did not pass",
      condition: ({ input: [r], output }) =>
        (output === 'rerun') ===
        (live(r) && r.waits && r.merged && !r.sameTree && r.ci === 'failed' && r.red === 'rerun' && r.tip !== 'passed'),
    },
    neverDispatchesOnTheBase: {
      description: 'Nothing is dispatched at the merge: a push to the base starts its own runs',
      condition: ({ output }) => output !== 'dispatch',
    },
    neverRefreshesAtTheMerge: {
      description: 'Nothing is refreshed at the merge: the run has landed, and its branch is no longer brought up to the base',
      condition: ({ output }) => output !== 'refresh',
    },
  },
});
export type MergeWrite = Implementation<typeof mergeWriteSpec>;

/**
 * Where a CI context with no verdict stands, as the word written with `ci` and `base-ci` Unknown: `Expected`, nothing reported it yet;
 * `Queued`, reported and none of its runs started; `Running`, one of them started; `Cancelled`, its runs ended with no verdict.
 */
export type CiWait = 'Expected' | 'Queued' | 'Running' | 'Cancelled';

const waitStateSpec = spec<(ci: Ci, started: readonly boolean[]) => CiWait>({
  ensures: {
    runsOnceOneOfItsRunsStarted: {
      description: 'A context still to be judged is Running exactly where one of its runs has started',
      condition: ({ input: [ci, started], output }) => (output === 'Running') === (ci === 'pending' && started.some((one) => one)),
    },
    isQueuedUntilOneStarts: {
      description: 'A context still to be judged is Queued exactly where none of its runs has started',
      condition: ({ input: [ci, started], output }) => (output === 'Queued') === (ci === 'pending' && !started.some((one) => one)),
    },
    isCancelledWhereItsRunsEndedWithNoVerdict: {
      description: 'A context whose every run ended with no verdict is Cancelled, and no other is',
      condition: ({ input: [ci], output }) => (output === 'Cancelled') === (ci === 'superseded'),
    },
  },
});
export type WaitState = Implementation<typeof waitStateSpec>;

/** One condition of a step's try as a program compares it: what the api serves of it, or what the program is about to write. */
export type Said = {
  /** The status; null where the api serves none. */
  readonly status: 'True' | 'False' | 'Unknown' | null;
  /** The code beside the status; absent or null where none is given. */
  readonly reason?: string | null;
  /** Why, in words; absent, null and empty are one: nothing is said. */
  readonly message?: string | null;
  /** What the condition is about, as a pull request's number; absent, null and empty are one. */
  readonly subject?: string | null;
  /** The subject's page; absent, null and empty are one. */
  readonly link?: string | null;
};

/** The two say the same words of one thing, an absent word, a null one and an empty one being one. */
const sameWord = (a: string | null | undefined, b: string | null | undefined) => (a ?? '') === (b ?? '');

/** The two say the same of the condition, its fixes left out. */
const sameSaid = (was: Said, said: Said) =>
  was.status === said.status &&
  sameWord(was.reason, said.reason) &&
  sameWord(was.message, said.message) &&
  sameWord(was.subject, said.subject) &&
  sameWord(was.link, said.link);

const writeDueSpec = spec<(was: Said | undefined, said: Said, sameRemedies: boolean) => boolean>({
  ensures: {
    writesWhatNothingServes: {
      description: 'What is said of a condition the api serves nothing of is written',
      condition: ({ input: [was], output }) => was !== undefined || output,
    },
    writesFixesThatChanged: {
      description:
        'A condition whose fixes are not the ones served is written, though every word of it is the same: a person is never left with a fix that no longer holds',
      condition: ({ input: [, , sameRemedies], output }) => sameRemedies || output,
    },
    writesWordsThatChanged: {
      description: 'A condition whose status, code, message, subject or page is not the one served is written',
      condition: ({ input: [was, said], output }) => was === undefined || sameSaid(was, said) || output,
    },
    leavesWhatIsServedAlready: {
      description: 'A condition served with the same words and the same fixes is left alone: a pass that finds nothing new writes nothing',
      condition: ({ input: [was, said, sameRemedies], output }) => !(was !== undefined && sameSaid(was, said) && sameRemedies) || !output,
    },
  },
});
export type WriteDue = Implementation<typeof writeDueSpec>;
