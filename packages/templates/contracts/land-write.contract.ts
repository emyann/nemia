/**
 * What sdlc's landing program writes for one condition of one land step's try (`packages/templates/sdlc/carried/land.ts`, the program
 * `programs/land/program.yaml` the daemon keeps running per factory): `turnWrite`, the condition `turn`, the landing's one slot taken and
 * the run's head brought up to its base wherever it lacks it, so `ci` judges the tree that lands, or, where the base branch has a merge
 * queue and the run's branch changes no path the factory derives, the turn given at once with no slot; `landWrite`, the condition
 * `landed` on GitHub, the run's pull request added to the base's merge queue and waited on until GitHub merges or removes it, or, where
 * the base has no queue, merged by the program, its head brought up again where the base moved after the turn and waited on until `ci` is
 * green there; and `localWrite`, the condition `landed` with no remote, the run's result merged in the
 * repository's own checkout; and `sendBackWrite`, which `ci-watch.ts` decides by as well as `land.ts`: whether a content conflict
 * with the base goes back to the implementer or waits on a person. Pure: the program reads the api, GitHub and git, hands each what it
 * read, and acts on its word.
 *
 * Level-triggered: each pass reads the world again and carries nothing between passes. Who holds the slot is read from the conditions the
 * api serves (`held`), whether the program queued the pull request on this try from the code it wrote with `landed` (`enqueued`), a merge
 * already made from GitHub or git (`pull`, `onBase`), the queue and its entry from GitHub (`queue`, `entry`, `removed`), and a merge a
 * stopped program left staged from the checkout (`checkout`), so a program started again does what the one before it would have done,
 * and never lands a run twice.
 *
 * The words written — the pull request, the merge commit, the files that conflict, the `nemia retry` line — are the program's, never
 * these laws': only which act is due.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * Where the run's pull request stands on GitHub: `none` open nor merged; `open` and mergeable or not yet computed; `conflicting` with its
 * base; `merged`, exactly one, as a merge commit; `other`, more than one open or merged, or one merged some other way (squashed, rebased),
 * which a person sorts out.
 */
export type Pull = 'none' | 'open' | 'conflicting' | 'merged' | 'other';

/** What GitHub says of merging the open pull request now: `yes` (MERGEABLE), `no` (CONFLICTING), `unknown` (not computed yet). */
export type Mergeable = 'yes' | 'no' | 'unknown';

/**
 * The CI context the factory names (`ciCheck`) at the open pull request's head: `green`, every check of it passed there, or neither
 * the head nor its base declares a CI workflow; `pending`, none reported there yet or none over yet; `red`, one over and failed;
 * `cancelled`, one over and not passed, and every one of those only cancelled: nothing judged the head, so nothing is there to
 * mend.
 */
export type HeadCi = 'green' | 'pending' | 'red' | 'cancelled';

/**
 * The repository's own checkout as the local landing reads it: `ready`, on the base branch, clean, with no merge in progress; `ours`, a
 * merge in progress whose heads are this run's result branches, left staged by a program stopped mid-landing; `busy`, anything else (on
 * another branch, changes not committed, another merge in progress), which is a person's.
 */
export type Checkout = 'ready' | 'ours' | 'busy';

/**
 * The base branch's merge queue, as GitHub serves it on the pull request (`mergeQueue`, its `mergeMethod`):
 * `none`, the base has no queue; `merge`, a queue that merges with a merge commit (`MERGE`); `other`, a queue that squashes or rebases,
 * which leaves no merge commit holding the run's commits.
 */
export type Queue = 'none' | 'merge' | 'other';

/**
 * What the program does for the condition `turn`: `nothing`; `pass`, write `True`, the run holding the landing's slot until `landed` is
 * decided; `parallel`, write `True` with the code that says the run holds no slot (it lands through the base's merge queue and changes no
 * path the factory derives), so no other run waits behind it; `wait`, write `Unknown` with why; `refresh`, bring the head up to its base
 * (merge it in, the factory's install and refresh where it names them, and push the merge whether or not they changed anything, so `ci`
 * judges the tree that lands), then write `True`, or `False` where the merge or the refresh refuses; `push`, push the tip of the run's
 * result branch here to its pull request's branch on `origin`, never forced (a commit made after the head GitHub shows, by a step after
 * the one that pushed or by a person), then write `Unknown` with the code that says it was pushed, or `False` where git rejects the push;
 * `refuse`, write `False`.
 */
export type TurnAct = 'nothing' | 'pass' | 'parallel' | 'wait' | 'refresh' | 'push' | 'refuse';

/**
 * What the program does for the condition `landed` on GitHub: `nothing`; `pass`, write `True`; `wait`, write `Unknown` with why,
 * and where the pull request is in the queue the code of its entry's state and its position; `refresh`, bring the head up to the
 * base that moved past it after the turn, as `turn`'s `refresh` does, then write `Unknown` naming the head pushed for `ci` to
 * judge, or `False` where the merge or the refresh refuses; `merge`, merge the pull request with a merge commit at its head, its
 * title and description the message, then write `True`, or `False` where GitHub declines; `enqueue`, add the pull request at its
 * head to the base's merge queue (`enqueuePullRequest`, `expectedHeadOid`), then write `Unknown` with a code that says it is
 * queued, or `False` where GitHub declines; `rejudge`, write `Unknown` with the code that says ci is red at the head that would
 * land, so the watch on ci, which judged an earlier head or an earlier run of it, judges it again and sends it back where it stays
 * red; `refuse`, write `False`.
 */
export type LandAct = 'nothing' | 'pass' | 'wait' | 'refresh' | 'merge' | 'enqueue' | 'rejudge' | 'refuse';

/**
 * What the program does for the condition `landed` with no remote: `nothing`; `pass`, write `True`; `wait`, write `Unknown` with why;
 * `sendBack`, merge nothing and hand the files both sides changed to `sendBackWrite` as a conflict with the base, so the work merges the
 * base and the gate that accepted them reads what the merge made of them;
 * `abort`, take back the merge of this run's left staged (`git merge --abort`), writing nothing, so the next pass stages it again;
 * `merge`, stage every result branch in one `git merge --no-ff --no-commit`, run the local check on the merged tree and commit it, then
 * write `True`, or take it back and write `False` where it conflicts or the check refuses.
 */
export type LocalAct = 'nothing' | 'pass' | 'wait' | 'abort' | 'sendBack' | 'merge';

/** What the program read for the condition `turn` of a land step's try. */
export type TurnRead = {
  /** The step has reached the condition (`conditionDue`): it is checking, and every condition before `turn` passed on this try. */
  readonly due: boolean;
  /** `True` or `False` is written for the try the step is on. */
  readonly decided: boolean;
  /**
   * Another run of the factory holds the landing's one slot: its land step is checking, `turn` is `True` for its try and `landed` is not
   * decided; or the program gave the slot to another run earlier in this pass.
   */
  readonly held: boolean;
  readonly pull: Pull;
  /** The open pull request's head is the tip of the run's result branch, not a draft, and based on the base branch. */
  readonly ours: boolean;
  /**
   * The open pull request would be the run's own but for its head: not a draft, based on the base branch, and its head an ancestor of
   * the tip of its result branch here, the tip being past it: a commit made on the branch after its last push. Never with `ours`.
   */
  readonly ahead: boolean;
  /**
   * With `ahead`, `origin` already holds the tip here: the push is made, and GitHub has not shown it on the pull request yet. Never
   * without `ahead`.
   */
  readonly pushing: boolean;
  /**
   * The head does not hold the base branch's tip, after a fetch: CI judged a tree that is not the one GitHub's merge commit would hold.
   * Read where the open pull request is the run's own, whether or not the factory names a refresh.
   */
  readonly lacksBase: boolean;
  /** The base branch has a merge queue, whatever its merge method: GitHub builds and tests what each entry lands with. */
  readonly queue: boolean;
  /**
   * The run's branch changes a path the factory derives (`--derives`) since it forked from the base: two such runs in one merge group
   * could merge as text and still disagree on the derived files, so they land one at a time, each refreshed on the base first. Or a file
   * accepted at a gate of the run is `blended` with the base's (as in `LocalRead`): the base is merged into the head first, so the gate
   * reads what the merge made of it.
   */
  readonly derives: boolean;
};

/** What the program read for the condition `landed` of a land step's try, on GitHub. */
export type LandRead = {
  readonly due: boolean;
  readonly decided: boolean;
  readonly pull: Pull;
  /** As in `TurnRead`: the open pull request is the run's own, at its result branch's tip. */
  readonly ours: boolean;
  /**
   * The open pull request is not at the result branch's tip only because GitHub has not shown a push yet: the tip here is on `origin` and
   * descends from the head GitHub still shows, as after the landing's own push.
   */
  readonly pushing: boolean;
  readonly mergeable: Mergeable;
  readonly ci: HeadCi;
  /**
   * The head lands as ci judged it: it holds the base branch's tip after a fetch, so GitHub's merge commit holds the head's own tree,
   * whether or not the factory names a refresh. False where the base moved past the head after its turn. On a base with a merge queue,
   * which tests the head on the base itself, false only where that merge is one nothing can judge: the base changed a file accepted at a
   * gate too, or both changed a path the factory derives, since the two forked.
   */
  readonly current: boolean;
  /**
   * A commit of one of the run's result branches has no equivalent patch (`git cherry`) on the open head, or on the merge commit where
   * the pull request is merged.
   */
  readonly leftOut: boolean;
  /** The base branch's merge queue and how it merges. */
  readonly queue: Queue;
  /**
   * On a base with a merge queue, another run holds the landing's slot and this run's branch changes a path the factory derives: it gave
   * the slot up while a person was asked for its files, and takes it again before it is brought up or queued.
   */
  readonly behind: boolean;
  /** The pull request is in the base's merge queue now (`mergeQueueEntry` is not null), whoever added it. */
  readonly entry: boolean;
  /**
   * The program added the pull request to the queue on this try: `landed` is served `Unknown` for the try with a code the program writes
   * only once it enqueued. A new try reads false, so a retry queues the pull request again.
   */
  readonly enqueued: boolean;
  /** The latest merge-queue event on the pull request's timeline is its removal (`RemovedFromMergeQueueEvent`), not its addition. */
  readonly removed: boolean;
  /**
   * Each gate before the land step that asks a yes for files (`gate.files`, as the api serves it) read the very head that would land, and
   * every file it lists there is accepted; true where the run has no such gate. False from the moment the head moves until a pass of
   * Nemia reads the gate at it, and then until a person accepts what it lists.
   */
  readonly accepted: boolean;
};

/** What the program read for the condition `landed` of a land step's try, with no remote. */
export type LocalRead = {
  readonly due: boolean;
  readonly decided: boolean;
  /** Every commit of every result branch of the run has an equivalent patch on the base branch's tip: landed already, or by hand. */
  readonly onBase: boolean;
  readonly checkout: Checkout;
  /** As in `LandRead`, the head being the tips of the run's result branches: each is the commit the gate read, or held by it. */
  readonly accepted: boolean;
  /**
   * A file accepted at a gate of the run was changed on the base too since the two forked, and the base holds other content than the
   * branch: git may merge the two into a third that nobody accepted.
   */
  readonly blended: boolean;
};

/** The program may act: the step has reached the condition, and nothing decided is written for its try. */
const live = (r: { due: boolean; decided: boolean }) => r.due && !r.decided;

/** The run's open pull request, mergeable or conflicting, at its result branch's tip. */
const openOurs = (r: { pull: Pull; ours: boolean }) => (r.pull === 'open' || r.pull === 'conflicting') && r.ours;

/** The run's open pull request, whole, at its result branch's tip: a head the landing may bring up, wait on or merge. */
const wholeOurs = (r: LandRead) => openOurs(r) && !r.leftOut;

/** CI is over at the head and did not pass it: a job failed, or was only cancelled. */
const notPassed = (r: { ci: HeadCi }) => r.ci === 'red' || r.ci === 'cancelled';

/** The run's pull request is open, mergeable or conflicting, whoever's head it has. */
const isOpen = (r: { pull: Pull }) => r.pull === 'open' || r.pull === 'conflicting';

/** The run lands through the base's merge queue and changes no derived path: it takes no slot, and nothing waits behind it. */
const unserialized = (r: TurnRead) => r.queue && !r.derives;

/** The pull request stands in the base's queue: GitHub holds its entry, or the program queued it on this try and GitHub removed nothing. */
const queued = (r: LandRead) => r.entry || (r.enqueued && !r.removed);

/**
 * The run's own whole pull request on a base with a queue, out of it, and removed after the program queued it, or behind a queue that
 * does not merge, or, at a head the queue may take, its ci only cancelled or conflicting.
 */
const refusedByTheQueue = (r: LandRead) =>
  r.queue !== 'none' &&
  wholeOurs(r) &&
  !queued(r) &&
  (r.enqueued || r.queue === 'other' || (r.current && !r.behind && (r.pull === 'conflicting' || r.ci === 'cancelled')));

/** The run's own whole open pull request on a base with no queue is waited on: for its files, or, holding the base, for ci or GitHub. */
const waitsDirect = (r: LandRead) =>
  r.queue === 'none' &&
  wholeOurs(r) &&
  (r.current ? !notPassed(r) && (r.ci === 'pending' || r.pull !== 'open' || r.mergeable !== 'yes' || !r.accepted) : !r.accepted);

/** The run's own whole pull request may still be queued on this try: its base's queue merges, and it neither stands nor stood in it. */
const queueable = (r: LandRead) => r.queue === 'merge' && wholeOurs(r) && !r.entry && !r.enqueued;

/**
 * The run's own whole open pull request on a base with a queue is waited on: in the queue, or before it, for the slot, ci, its files or
 * GitHub.
 */
const waitsQueued = (r: LandRead) =>
  r.queue !== 'none' &&
  wholeOurs(r) &&
  (queued(r) ||
    (queueable(r) &&
      (r.behind ||
        (r.current
          ? r.pull === 'open' && (r.ci === 'pending' || (r.ci === 'green' && (r.mergeable !== 'yes' || !r.accepted)))
          : !r.accepted))));

/** The run's open pull request is behind the tip of its result branch here, which `origin` does not hold yet. */
const unpushed = (r: TurnRead) => isOpen(r) && r.ahead && !r.pushing;

const turnWriteSpec = spec<(read: TurnRead) => TurnAct>({
  requires: ({ input: [r] }) => !(r.ahead && r.ours) && (!r.pushing || r.ahead),
  ensures: {
    nothingBeforeItIsDueOrOnceDecided: {
      description: 'Nothing is written or done before the step reaches the condition, or once True or False is written for its try',
      condition: ({ input: [r], output }) => (output === 'nothing') === !live(r),
    },
    passesAMergedRunOrTheSlotFreeAtAHeadThatHoldsTheBase: {
      description:
        "The turn is given with the slot exactly where the run's pull request is merged already, or the run is serialized, the slot is free and the run's own open head holds the base: a serialized head that lacks the base is never given the turn as it is, whatever the factory names",
      condition: ({ input: [r], output }) =>
        (output === 'pass') === (live(r) && (r.pull === 'merged' || (!unserialized(r) && !r.held && openOurs(r) && !r.lacksBase))),
    },
    givesTheTurnAtOnceToARunTheQueueLandsWithNoDerivedPath: {
      description:
        "The turn is given at once, with no slot taken and no refresh, exactly where the base has a merge queue, the run's branch changes no derived path and its open pull request is its own: such a run never waits behind another, nor another behind it, whatever its head lacks",
      condition: ({ input: [r], output }) => (output === 'parallel') === (live(r) && unserialized(r) && openOurs(r)),
    },
    bringsUpEverySerializedHeadThatLacksTheBaseWithTheSlotFree: {
      description:
        "The head is brought up to its base exactly where the run is serialized (no queue, or a branch that changes a derived path), the slot is free, the open pull request is the run's own and the head lacks the base, whether or not the factory names a refresh: two such heads never wait on CI at once",
      condition: ({ input: [r], output }) =>
        (output === 'refresh') === (live(r) && !unserialized(r) && !r.held && openOurs(r) && r.lacksBase),
    },
    pushesATipPastTheHeadGitHubShowsBeforeAnythingElse: {
      description:
        "The tip of the run's result branch is pushed exactly where its open pull request is otherwise its own, its head is behind that tip, and origin does not hold the tip yet, whoever holds the slot and whatever the queue: a commit made after the last push is judged by ci and landed, never refused for a person",
      condition: ({ input: [r], output }) => (output === 'push') === (live(r) && unpushed(r)),
    },
    waitsBehindTheHolderForAPullRequestOrForGitHubToShowThePush: {
      description:
        "The step waits exactly where no pull request of the run is open nor merged; or the run's pull request is open, its tip is pushed, and GitHub still shows the head before it; or the run is serialized, its pull request is open, its tip is not ahead of its head, and another run holds the slot",
      condition: ({ input: [r], output }) =>
        (output === 'wait') ===
        (live(r) && (r.pull === 'none' || (isOpen(r) && r.ahead && r.pushing) || (!unserialized(r) && r.held && isOpen(r) && !r.ahead))),
    },
    refusesAPullRequestThatIsNotTheRunsOwn: {
      description:
        "False is written exactly where the open pull request is not the run's own at its tip, nor behind a tip of its branch, and the run may act on it (it takes no slot, or the slot is free), or the run has several pull requests or one merged other than by a merge commit",
      condition: ({ input: [r], output }) =>
        (output === 'refuse') === (live(r) && (r.pull === 'other' || (isOpen(r) && !r.ours && !r.ahead && (unserialized(r) || !r.held)))),
    },
  },
});
export type TurnWrite = Implementation<typeof turnWriteSpec>;

const landWriteSpec = spec<(read: LandRead) => LandAct>({
  ensures: {
    nothingBeforeItIsDueOrOnceDecided: {
      description: 'Nothing is written or done before the step reaches the condition, or once True or False is written for its try',
      condition: ({ input: [r], output }) => (output === 'nothing') === !live(r),
    },
    aMergedPullRequestReadsAsLanded: {
      description:
        "True is written, and nothing merged, exactly where the run's pull request is merged as a merge commit that holds every result branch: by this program before a restart, or by a person",
      condition: ({ input: [r], output }) => (output === 'pass') === (live(r) && r.pull === 'merged' && !r.leftOut),
    },
    mergesOnlyTheRunsOwnGreenWholeCurrentHeadOnABaseWithNoQueue: {
      description:
        "The pull request is merged by the program exactly where the base has no merge queue and the pull request is open, the run's own, mergeable, green at its head, holding the base so that ci judged the tree that lands, leaving no result branch out, and each file a gate asks about accepted at that head: a base with a queue is never merged past it",
      condition: ({ input: [r], output }) =>
        (output === 'merge') ===
        (live(r) &&
          r.queue === 'none' &&
          r.pull === 'open' &&
          r.ours &&
          r.mergeable === 'yes' &&
          r.ci === 'green' &&
          r.current &&
          r.accepted &&
          !r.leftOut),
    },
    queuesOnlyTheRunsOwnGreenWholeHeadOnce: {
      description:
        "The pull request is added to the base's merge queue exactly where the queue merges with a merge commit, the pull request is open, the run's own, mergeable, green at its head, leaving no result branch out and with each file a gate asks about accepted at that head, and it is not in the queue and was not queued on this try, nor waits for the slot, nor holds an accepted file or a derived path the base changed too: every other head the queue tests on the base and the entries ahead, so it is never brought up to the base first",
      condition: ({ input: [r], output }) =>
        (output === 'enqueue') ===
        (live(r) &&
          r.queue === 'merge' &&
          r.pull === 'open' &&
          r.ours &&
          r.mergeable === 'yes' &&
          r.ci === 'green' &&
          r.accepted &&
          r.current &&
          !r.behind &&
          !r.leftOut &&
          !r.entry &&
          !r.enqueued),
    },
    neverLandsAFileNobodyAccepted: {
      description:
        'While a gate asks a yes for a file at the head that would land, or has not read that head, nothing is merged, queued or brought up to the base, whatever ci and GitHub say: what a person accepted is what lands',
      condition: ({ input: [r], output }) => r.accepted || (output !== 'merge' && output !== 'enqueue' && output !== 'refresh'),
    },
    bringsUpAHeadTheBaseMovedPast: {
      description:
        "The head is brought up to its base again exactly where the run's own whole pull request is open, its files are accepted where a gate asks and either the base has no merge queue and moved past it after the turn, or the base has one, the pull request was not queued on this try, waits for no slot, and the base changed an accepted file or a derived path of its too: a base that moves while the landing waits costs a CI run, never a person's retry, and under a queue only where its merge could make what nobody accepted or derived",
      condition: ({ input: [r], output }) =>
        (output === 'refresh') ===
        (live(r) && wholeOurs(r) && !r.current && r.accepted && (r.queue === 'none' || (queueable(r) && !r.behind))),
    },
    waitsForGitHubTheQueueOrTheGate: {
      description:
        "The step waits exactly where GitHub has not yet shown the branch's pushed tip on the run's pull request; or, with no queue, the run's own whole head holds the base and its ci is neither red nor cancelled but is still to come or GitHub has not computed it mergeable or a gate has yet to accept its files; or, with no queue, the base moved past that head and a gate has yet to accept its files; or, with a queue, the run's own whole pull request stands in it, or is not yet queued on this try and waits for the slot another run holds, or must be brought up to the base and a gate has yet to accept its files, or need not and its ci is still to come, or is green and GitHub has not computed it mergeable or a gate has yet to accept its files: a head just pushed or queued, or one a person is judging, is waited on, never refused",
      condition: ({ input: [r], output }) =>
        (output === 'wait') === (live(r) && ((isOpen(r) && !r.ours && r.pushing) || waitsDirect(r) || waitsQueued(r))),
    },
    refusesAnEjectedEntryRatherThanQueueingItAgain: {
      description:
        'False is written, and nothing queued, where the program queued the pull request on this try and GitHub removed it from the queue unmerged: only a retry, a new try, queues it again',
      condition: ({ input: [r], output }) =>
        !(live(r) && r.queue !== 'none' && wholeOurs(r) && r.enqueued && r.removed && !r.entry) || output === 'refuse',
    },
    judgesARedHeadAgainRatherThanCallAPerson: {
      description:
        "A red ci at the run's own whole head that would land is handed back to be judged again exactly where the program would otherwise merge or queue it on a green one: with no queue at a head that holds the base, with a queue at a head it may take, before it was queued; it is never written False here, since a red goes back to the work",
      condition: ({ input: [r], output }) =>
        (output === 'rejudge') ===
        (live(r) &&
          wholeOurs(r) &&
          r.ci === 'red' &&
          ((r.queue === 'none' && r.current) || (queueable(r) && r.pull === 'open' && r.current && !r.behind))),
    },
    refusesOnlyWhatAPersonAnswers: {
      description:
        "False is written exactly where the run has no pull request open nor merged, several or one merged other than by a merge commit, a pull request that is not its own and is no push GitHub has yet to show, or a result branch left out; or, with no queue, a ci only cancelled at a head that holds the base; or, with a queue, the run's own pull request out of the queue and either removed by GitHub after the program queued it on this try, or behind a queue that does not merge with a merge commit, or not yet queued, waiting for no slot nor for the base, and its ci only cancelled or conflicting",
      condition: ({ input: [r], output }) =>
        (output === 'refuse') ===
        (live(r) &&
          (r.pull === 'none' ||
            r.pull === 'other' ||
            (r.pull === 'merged' && r.leftOut) ||
            (isOpen(r) && !r.ours && !r.pushing) ||
            (openOurs(r) && r.leftOut) ||
            (r.queue === 'none' && wholeOurs(r) && r.current && r.ci === 'cancelled') ||
            refusedByTheQueue(r))),
    },
    neverMergesOrQueuesTwice: {
      description: 'Nothing is merged or queued where a pull request of the run is merged already, whatever way',
      condition: ({ input: [r], output }) => !((output === 'merge' || output === 'enqueue') && (r.pull === 'merged' || r.pull === 'other')),
    },
  },
});
export type LandWrite = Implementation<typeof landWriteSpec>;

const localWriteSpec = spec<(read: LocalRead) => LocalAct>({
  ensures: {
    nothingBeforeItIsDueOrOnceDecided: {
      description: 'Nothing is written or done before the step reaches the condition, or once True or False is written for its try',
      condition: ({ input: [r], output }) => (output === 'nothing') === !live(r),
    },
    takesBackAMergeOfItsOwnLeftStaged: {
      description:
        'A merge of this run left staged in the checkout by a program stopped mid-landing is taken back before anything else, so it is staged and judged again, never committed unjudged',
      condition: ({ input: [r], output }) => (output === 'abort') === (live(r) && r.checkout === 'ours'),
    },
    aResultOnTheBaseReadsAsLanded: {
      description:
        'True is written, and nothing merged, exactly where every result branch is on the base branch by patch, and no merge of the run is left staged',
      condition: ({ input: [r], output }) => (output === 'pass') === (live(r) && r.onBase && r.checkout !== 'ours'),
    },
    mergesOnlyInAReadyCheckout: {
      description:
        "The result is staged exactly where it is not on the base yet and the checkout is on the base branch, clean, with no merge in progress, each file a gate asks about is accepted at the tips merged, and none of them is blended with the base's: a person's work is never merged into, and what a person accepted is what lands",
      condition: ({ input: [r], output }) =>
        (output === 'merge') === (live(r) && !r.onBase && r.checkout === 'ready' && r.accepted && !r.blended),
    },
    sendsBackAnAcceptedFileTheBaseChangedToo: {
      description:
        'The work is sent back to merge its base, nothing staged, exactly where the result could be staged but for an accepted file the base changed too: the gate then reads the merged file',
      condition: ({ input: [r], output }) =>
        (output === 'sendBack') === (live(r) && !r.onBase && r.checkout === 'ready' && r.accepted && r.blended),
    },
    waitsOnABusyCheckoutOrAFileNotAccepted: {
      description:
        "The step waits, saying what is in the way, exactly where the result is not on the base, no merge of the run is left staged, and the checkout is a person's or a gate has yet to accept the run's files at the tips to merge",
      condition: ({ input: [r], output }) =>
        (output === 'wait') === (live(r) && !r.onBase && r.checkout !== 'ours' && (r.checkout === 'busy' || !r.accepted)),
    },
  },
});
export type LocalWrite = Implementation<typeof localWriteSpec>;

/**
 * What the landing read of a refusal it met on a land step's try, as `sendBackWrite` judges it: the program's own `land.ts` (`turn`,
 * `landed`, on GitHub and with no remote) and `ci-watch.ts` (`ci` of a step with no workspace, the land step) both ask it.
 */
export type SendBackRead = {
  /**
   * What the landing met. `conflict`: a content conflict with the base outside the paths the factory derives, a path the refresh
   * left unmerged (`Unmerged`), a pull request GitHub calls CONFLICTING, or the local merge of the result into the base that
   * conflicts. `red`: CI at the head that would land is red, a line of the change's failed it or its failed jobs were re-run once
   * and it stayed red. `other`: every other refusal.
   */
  readonly cause: 'conflict' | 'red' | 'other';
  /**
   * How many times the landing sent the run back already, conflicts and reds together: the land step's tries moved behind by a merge of
   * the base (`cause: 'merge'`) no person asked for (`sentBack.by`), as `nemia step <run> <land step>` serves them.
   */
  readonly sent: number;
};

/**
 * What the landing does with the refusal: `send`, send the loop's work back (`nemia refresh <run> --base`, with `--message` for a
 * red), which files the implementer again told the conflicting paths or the failing jobs, and write the condition `Unknown` with
 * the code that says it was sent back; `refuse`, write `False` for a person, as before, its words saying how many times it was sent
 * back where it is the bound that stops it.
 */
export type SendBackAct = 'send' | 'refuse';

/** The most times the landing sends one run back, conflicts and reds together, before the next waits on a person. */
const SEND_BACKS = 2;

const sendBackWriteSpec = spec<(read: SendBackRead) => SendBackAct>({
  requires: ({ input: [r] }) => Number.isInteger(r.sent) && r.sent >= 0,
  ensures: {
    sendsBackOnlyWhatTheWorkCanMend: {
      description:
        "Only a content conflict with the base or a red ci goes back to the implementer: a pull request that is not the run's own, an entry the merge queue removed and every other refusal stay a person's",
      condition: ({ input: [r], output }) => (r.cause === 'other' ? output === 'refuse' : true),
    },
    sendsBackTwiceAtMostConflictsAndRedsTogether: {
      description:
        'A conflict or a red is sent back exactly while the run was sent back fewer than twice, whichever each was for: the third waits on a person, however its landing is tried',
      condition: ({ input: [r], output }) => (output === 'send') === (r.cause !== 'other' && r.sent < SEND_BACKS),
    },
  },
});
export type SendBackWrite = Implementation<typeof sendBackWriteSpec>;
